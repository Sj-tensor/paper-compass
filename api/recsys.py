"""Two-step recommender: (1) pick ~200 candidates, (2) rank them with LightGBM. Shared by training and serving."""
import numpy as np
import scipy.sparse as sp

FEATURES = ["sim", "nbr_score", "nbr_count", "nbr_best", "pop", "age"]
N_NBR, N_CAND = 50, 100


class Index:
    def __init__(self, emb, years, edges):
        """emb: (n,384) normalized. edges: (citing_idx, cited_idx) arrays."""
        n = len(emb)
        self.emb, self.years = emb, years
        self.C = sp.csr_matrix((np.ones(len(edges[0]), np.float32), edges), shape=(n, n))
        self.pop = np.asarray(self.C.sum(0)).ravel()

    def candidates(self, queries, year, mask, own=None):
        """queries: (q,384) interest vectors. mask: allowed papers. own: index of the query paper itself (training only).
        Returns candidate indices, feature matrix, and which query matched each candidate best."""
        sims = queries @ self.emb.T                                   # (q, n)
        if own is not None:
            sims[:, own] = -1
        ok = mask & (self.years <= year)
        score = cnt = best = np.zeros(len(self.emb), np.float32)
        for s in sims:                                                # "people who cite this also cite that"
            s = np.where(self.years <= year, s, -1)
            nb = np.argpartition(-s, N_NBR)[:N_NBR]
            rows = self.C[nb]
            w = sp.diags(np.maximum(s[nb], 0)) @ rows
            score = np.maximum(score, np.asarray(w.sum(0)).ravel())
            cnt = np.maximum(cnt, np.asarray(rows.sum(0)).ravel())
            best = np.maximum(best, w.max(0).toarray().ravel())
        sim = sims.max(0)
        pop = self.pop.copy()
        if own is not None:                                           # hide the query paper's own citations
            pop[self.C[own].indices] -= 1
        top = lambda v: np.argsort(-np.where(ok, v, -np.inf))[:N_CAND]
        c = np.union1d(top(sim), top(score))
        c = c[ok[c]]
        X = np.column_stack([sim[c], score[c], cnt[c], best[c], np.log1p(pop[c]), year - self.years[c]])
        return c, X, sims.argmax(0)[c]
