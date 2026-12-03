"""Pick a citation-dense set of arXiv papers and get their reference lists from OpenAlex (free, no key).
Cached to data/openalex.jsonl, so it runs only once. ~230 list calls of 100 papers."""
import json, re, sys, time
from pathlib import Path
import httpx

OUT = Path(__file__).parent.parent / "data" / "openalex.jsonl"
PAGES = {"17": 10, "31": 4, "26": 3, "22": 2}  # OpenAlex field -> pages per year (CS, physics, math, engineering)
ARXIV = re.compile(r"arxiv\.org/(?:abs|pdf)/([^\s?#]+?)(?:v\d+)?(?:\.pdf)?$")
if OUT.exists():
    sys.exit("already cached")

seen, rows = set(), []
with httpx.Client(timeout=60) as c:
    for field, pages in PAGES.items():
        for year in range(2014, 2026):
            for page in range(1, pages + 1):
                r = c.get("https://api.openalex.org/works", params={
                    "filter": f"locations.source.id:S4306400194,topics.field.id:{field},publication_year:{year},referenced_works_count:>4",
                    "sort": "cited_by_count:desc", "per-page": 100, "page": page,
                    "select": "id,locations,referenced_works,cited_by_count,publication_year"})
                r.raise_for_status()
                for w in r.json()["results"]:
                    ids = [m.group(1) for l in w["locations"] if (m := ARXIV.search(l.get("landing_page_url") or ""))]
                    if ids and w["id"] not in seen and ids[0] not in seen:
                        seen |= {w["id"], ids[0]}
                        rows.append({"arxiv": ids[0], "oa": w["id"], "refs": w["referenced_works"],
                                     "cited_by": w["cited_by_count"], "year": w["publication_year"]})
                time.sleep(0.12)
        print(field, len(rows), "left", r.headers.get("x-ratelimit-remaining"), flush=True)
tmp = OUT.with_suffix(".tmp")
tmp.write_text("\n".join(map(json.dumps, rows)))
tmp.rename(OUT)
oa = {r["oa"] for r in rows}
print("papers", len(rows), "internal citations", sum(len(oa & set(r["refs"])) for r in rows))
