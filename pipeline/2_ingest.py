"""Read metadata for the chosen papers from the Kaggle zip (streamed, never unpacked), embed on GPU, load into Postgres."""
import io, json, time, zipfile
from pathlib import Path
import numpy as np, psycopg, torch
from pgvector.psycopg import register_vector
from sentence_transformers import SentenceTransformer

DATA = Path(__file__).parent.parent / "data"
DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
PHYS = {"astro-ph", "cond-mat", "gr-qc", "hep-ex", "hep-lat", "hep-ph", "hep-th", "math-ph", "nlin", "nucl-ex", "nucl-th", "physics", "quant-ph"}

def field_of(cat):
    a = cat.split(".")[0]
    return {"cs": "Computer Science", "math": "Mathematics", "stat": "Statistics",
            "eess": "Electrical Engineering"}.get(a, "Physics" if a in PHYS else None)

oa = {r["arxiv"]: r for r in map(json.loads, (DATA / "openalex.jsonl").read_text().splitlines())}
papers = []
with zipfile.ZipFile(DATA / "kaggle/arxiv.zip") as z, z.open("arxiv-metadata-oai-snapshot.json") as f:
    for line in io.TextIOWrapper(f, "utf-8"):
        p = json.loads(line)
        if p["id"] not in oa: continue
        cat = p["categories"].split()[0]
        if not (field := field_of(cat)): continue
        clean = lambda s: " ".join(s.split())
        authors = ", ".join(clean(f"{a[1]} {a[0]}") for a in p["authors_parsed"][:8])
        w = oa[p["id"]]
        papers.append((p["id"], clean(p["title"]), clean(p["abstract"]), authors, cat, field, w["year"], w["cited_by"]))
print("papers", len(papers), "of", len(oa), flush=True)

texts = [f"{p[1]}. {p[2]}" for p in papers]
model = SentenceTransformer("BAAI/bge-small-en-v1.5", device="cuda")
t = time.time(); emb = model.encode(texts, batch_size=128, normalize_embeddings=True); gpu = time.time() - t
cpu_m = SentenceTransformer("BAAI/bge-small-en-v1.5", device="cpu")
t = time.time(); cpu_m.encode(texts[:500], batch_size=32, normalize_embeddings=True); cpu = time.time() - t
hpc = {"device": torch.cuda.get_device_name(), "gpu_s": gpu, "gpu_per_s": len(texts) / gpu, "cpu_per_s": 500 / cpu}
(DATA / "hpc.json").write_text(json.dumps(hpc, indent=1)); print(hpc, flush=True)

ids = [p[0] for p in papers]; by_oa = {oa[i]["oa"]: i for i in ids}
cites = {(i, by_oa[r]) for i in ids for r in oa[i]["refs"] if r in by_oa and by_oa[r] != i}
with psycopg.connect(DB, autocommit=False) as c:
    c.execute("set search_path=public,extensions"); register_vector(c)
    c.execute("truncate papers, citations cascade")   # cascade: saved papers point to papers
    with c.cursor().copy("copy papers from stdin") as cp:
        for p, e in zip(papers, emb): cp.write_row((*p, "[" + ",".join(f"{x:.6f}" for x in e) + "]"))
    with c.cursor().copy("copy citations from stdin") as cp:
        for x in cites: cp.write_row(x)
np.savez(DATA / "emb.npz", ids=np.array(ids), emb=emb.astype(np.float32))
print("citations", len(cites))
