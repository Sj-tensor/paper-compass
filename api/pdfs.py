"""Download an arXiv PDF once, split it into chunks that keep page and section, and store the embeddings."""
import re
from collections import Counter
from pathlib import Path
import httpx, pymupdf

DIR = Path(__file__).parent.parent / "data" / "pdfs"
ARXIV_ID = re.compile(r"^\d{4}\.\d{4,5}$")
HEAD = re.compile(r"^(?:(?:\d{1,2}(?:\.\d{1,2}){0,2}|[IVX]{1,4})\.?\s+[A-Z][^.]{2,70}|Abstract|Introduction|Related Work|Background|Methods?|Experiments?|Results|Discussion|Conclusions?|References|Acknowledge?ments?|Appendix.{0,40})$", re.I)


def fetch(pid: str) -> Path:
    path = DIR / f"{pid}.pdf"
    if not path.exists():
        DIR.mkdir(parents=True, exist_ok=True)
        r = httpx.get(f"https://arxiv.org/pdf/{pid}", follow_redirects=True, timeout=60, headers={"User-Agent": "paper-compass-class-project"})
        r.raise_for_status()
        if not r.content.startswith(b"%PDF"):
            raise ValueError("arXiv did not return a PDF")
        tmp = path.with_suffix(".tmp"); tmp.write_bytes(r.content); tmp.rename(path)
    return path


def parse(path: Path):
    """-> list of (page, section, text), each about 180 words."""
    out, section, words, page0 = [], "Start", [], 1

    def flush():
        nonlocal words
        if words:
            out.append((page0, section, " ".join(words)))
        words = []

    with pymupdf.open(path) as doc:
        sizes = Counter()
        for page in doc:
            for b in page.get_text("dict")["blocks"]:
                for l in b.get("lines", []):
                    for s in l["spans"]: sizes[round(s["size"], 1)] += len(s["text"])
        body = sizes.most_common(1)[0][0] if sizes else 10
        for pno, page in enumerate(doc, 1):
            for block in page.get_text("dict")["blocks"]:
                rows = []                                   # join pieces on one visual line ("3" + "Model Architecture")
                for line in block.get("lines", []):
                    if rows and abs(line["bbox"][1] - rows[-1]["y"]) < 2 and line["bbox"][0] >= rows[-1]["x"]:
                        rows[-1]["spans"] += [{**line["spans"][0], "text": " "}, *line["spans"]]
                    else:
                        rows.append({"y": line["bbox"][1], "x": line["bbox"][0], "spans": list(line["spans"])})
                for line in rows:
                    text = re.sub(r"\s+", " ", "".join(s["text"] for s in line["spans"])).strip().replace("\x00", "")
                    if not text: continue
                    bold = all(s["flags"] & 16 or "bold" in s["font"].lower() or "medi" in s["font"].lower() for s in line["spans"] if s["text"].strip())
                    big = max(s["size"] for s in line["spans"]) > body * 1.1
                    head = re.sub(r"\b([A-Z]) ([A-Z]{2,})", r"\1\2", text)    # small caps: "I NTRODUCTION"
                    if (bold or big) and HEAD.match(head):
                        flush(); section = head; page0 = pno; words = head.split()
                        continue
                    if not words: page0 = pno
                    words += text.split()
                    if len(words) >= 180: flush()
        flush()
    return out


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def find_quote(path: Path, quote: str):
    """Page number (1-based) that contains the quote, or None."""
    q = norm(quote)
    with pymupdf.open(path) as doc:
        for i, page in enumerate(doc, 1):
            if q and q in norm(page.get_text()): return i
    return None
