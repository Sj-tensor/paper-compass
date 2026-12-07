"""The candidate step of the recommender, on a small made-up library."""
import numpy as np
import pytest

from recsys import FEATURES, N_NBR, Index

N, D = 400, 16


def unit(x):
    return (x / np.linalg.norm(x, axis=-1, keepdims=True)).astype(np.float32)


@pytest.fixture
def lib():
    rng = np.random.default_rng(0)
    emb = unit(rng.normal(size=(N, D)))
    years = rng.integers(2014, 2026, N)
    citing, cited = rng.integers(0, N, 3000), rng.integers(0, N, 3000)
    keep = citing != cited
    edges = np.unique(np.column_stack([citing[keep], cited[keep]]), axis=0)
    return emb, years, edges


def index(emb, years, edges):
    return Index(emb, years, (edges[:, 0], edges[:, 1]))


def test_features_line_up(lib):
    emb, years, edges = lib
    q = unit(np.random.default_rng(1).normal(size=(3, D)))
    c, X, qi = index(*lib).candidates(q, 2025, np.ones(N, bool))
    assert X.shape == (len(c), len(FEATURES))
    assert len(c) == len(set(c.tolist())) > 0
    np.testing.assert_allclose(X[:, 0], (q @ emb.T).max(0)[c], rtol=1e-5)    # sim: best match over the interests
    np.testing.assert_array_equal(qi, (q @ emb.T).argmax(0)[c])              # which interest matched best
    np.testing.assert_array_equal(X[:, 5], 2025 - years[c])                  # age


def test_mask_and_year_are_respected(lib):
    emb, years, edges = lib
    mask = np.random.default_rng(2).random(N) < 0.5
    c, _, _ = index(*lib).candidates(emb[:2], 2020, mask)
    assert mask[c].all()
    assert (years[c] <= 2020).all()


def test_popularity_counts_citations_in_the_library(lib):
    emb, years, edges = lib
    c, X, _ = index(*lib).candidates(emb[:1], 2025, np.ones(N, bool))
    cites = np.bincount(edges[:, 1], minlength=N)
    np.testing.assert_allclose(X[:, 4], np.log1p(cites[c]), rtol=1e-6)


def test_own_paper_is_hidden(lib):
    """In training a paper plays the user: it must not match itself, and its own citations must not count."""
    emb, years, edges = lib
    own = int(edges[0, 0])
    c, X, _ = index(*lib).candidates(emb[own][None], 2025, np.ones(N, bool), own=own)
    cites = np.bincount(edges[:, 1], minlength=N)
    cites[edges[edges[:, 0] == own, 1]] -= 1
    np.testing.assert_allclose(X[:, 4], np.log1p(cites[c]), rtol=1e-6)
    if own in c: assert X[list(c).index(own), 0] == -1


def test_paper_cited_by_neighbours_is_found():
    """A paper far from the question in meaning still comes up when the papers near the question cite it."""
    rng = np.random.default_rng(3)
    q = unit(rng.normal(size=D))
    near = unit(q + 0.05 * rng.normal(size=(N_NBR, D)))                     # the nearest papers to q
    other = unit(rng.normal(size=(N - N_NBR - 1, D)))
    far = unit(-q)[None]                                                     # opposite meaning
    emb = np.vstack([near, other, far]).astype(np.float32)
    target = N - 1
    edges = np.array([(i, target) for i in range(10)])                      # 10 of the near papers cite it
    years = np.full(N, 2020)
    c, X, _ = Index(emb, years, (edges[:, 0], edges[:, 1])).candidates(q[None], 2025, np.ones(N, bool))
    assert target in c
    row = X[list(c).index(target)]
    assert row[0] < 0          # far in meaning
    assert row[2] == 10        # nbr_count: cited by 10 of the nearest papers
    assert row[1] > 0 and row[3] > 0


def test_future_papers_are_not_neighbours():
    """Papers newer than the cut-off year cannot vote, even when they are the closest ones."""
    rng = np.random.default_rng(4)
    q = unit(rng.normal(size=D))
    emb = unit(np.vstack([q + 0.01 * rng.normal(size=(N_NBR, D)), rng.normal(size=(N - N_NBR, D))]))
    years = np.full(N, 2015); years[:N_NBR] = 2024                           # the closest papers are from the future
    edges = np.array([(i, N - 1) for i in range(N_NBR)])
    c, X, _ = Index(emb, years, (edges[:, 0], edges[:, 1])).candidates(q[None], 2020, np.ones(N, bool))
    assert not set(range(N_NBR)) & set(c.tolist())
    if N - 1 in c: assert X[list(c).index(N - 1), 2] == 0
