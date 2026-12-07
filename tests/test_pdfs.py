"""PDF helpers: arXiv ids, section headings, chunking and quote search, on a PDF made here."""
import pymupdf
import pytest

import pdfs


@pytest.mark.parametrize("pid", ["1706.03762", "2301.12345", "1412.6980"])
def test_good_arxiv_ids(pid):
    assert pdfs.ARXIV_ID.match(pid)


@pytest.mark.parametrize("pid", ["hep-th/9901001", "1706.03762v2", "../../etc/passwd", "1706.037", "abcd.12345", ""])
def test_bad_arxiv_ids(pid):
    assert not pdfs.ARXIV_ID.match(pid)


def test_norm_ignores_case_spaces_and_punctuation():
    assert pdfs.norm("Self-Attention, at Scale!") == pdfs.norm("self attention at scale") == "selfattentionatscale"


@pytest.mark.parametrize("line", ["1 Introduction", "3.2 Model Architecture", "IV. Experimental Results", "Abstract",
                                  "Related Work", "Conclusions", "References", "Appendix A: Proofs"])
def test_headings(line):
    assert pdfs.HEAD.match(line)


@pytest.mark.parametrize("line", ["We train the model for 10 epochs.", "Table 2: Results on the test set. Higher is better.",
                                  "2017. Attention is all you need. In NeurIPS."])
def test_not_headings(line):
    assert not pdfs.HEAD.match(line)


BODY = ("the transformer replaces recurrence with attention so every token can look at every other token "
        "in a single step which makes training faster and lets the model learn long range structure ")


def make_pdf(path):
    """Two pages: a bold heading and body text on each. Body lines are about 10 words."""
    words = (BODY * 6).split()
    lines = [" ".join(words[i:i + 10]) for i in range(0, len(words), 10)]
    doc = pymupdf.open()
    half = len(lines) // 2
    for title, body in [("1 Introduction", lines[:half]), ("2 Method", lines[half:])]:
        page = doc.new_page()
        page.insert_text((72, 72), title, fontname="hebo", fontsize=14)
        page.insert_text((72, 100), "\n".join(body), fontname="helv", fontsize=10)
    page.insert_text((72, 700), "Our unique quote sits right here on page two.", fontname="helv", fontsize=10)
    doc.save(path)
    return len(words)


def test_parse_keeps_pages_and_sections(tmp_path):
    path = tmp_path / "paper.pdf"
    n = make_pdf(path)
    chunks = pdfs.parse(path)
    assert [s for _, s, _ in chunks][0] == "1 Introduction"
    assert {(p, s) for p, s, _ in chunks} >= {(1, "1 Introduction"), (2, "2 Method")}
    assert all(len(t.split()) <= 180 + 10 for _, _, t in chunks)         # about 180 words a chunk
    text = " ".join(t for _, _, t in chunks)
    assert len(text.split()) == n + 2 + 2 + 9                               # body + 2 headings + the quote line


def test_find_quote(tmp_path):
    path = tmp_path / "paper.pdf"
    make_pdf(path)
    assert pdfs.find_quote(path, "our UNIQUE quote sits right here") == 2
    assert pdfs.find_quote(path, "1 Introduction") == 1
    assert pdfs.find_quote(path, "a sentence that is not in the paper") is None
