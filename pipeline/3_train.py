"""Train the LightGBM ranker. Each paper acts as a user (its title = the interest); papers it cites = likes.
Validation/test papers' citations are removed from the graph. AutoML: Optuna. Interpretability: SHAP."""
import json, sys
from pathlib import Path
import lightgbm as lgb, numpy as np, optuna, psycopg, shap
from sentence_transformers import SentenceTransformer

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "api"))
from recsys import FEATURES, Index

rng = np.random.default_rng(0)
z = np.load(ROOT / "data/emb.npz"); ids, emb = z["ids"], z["emb"]
pos = {i: k for k, i in enumerate(ids)}
with psycopg.connect("postgresql://postgres:postgres@127.0.0.1:54322/postgres") as c:
    meta = {r[0]: r[1:] for r in c.execute("select id,title,year from papers")}
    E = np.array([(pos[a], pos[b]) for a, b in c.execute("select citing,cited from citations")])
titles = [meta[i][0] for i in ids]; years = np.array([meta[i][1] for i in ids])

# users: papers with >=10 citations to papers not newer than themselves
E = E[years[E[:, 1]] <= years[E[:, 0]]]
likes = {}
for a, b in E: likes.setdefault(a, set()).add(b)
users = rng.permutation([u for u, l in likes.items() if len(l) >= 10])[:3000]
val, test, train = users[:400], users[400:800], users[800:]
held = np.zeros(len(ids), bool); held[val] = held[test] = True
Eg = E[~held[E[:, 0]]]
ix = Index(emb, years, (Eg[:, 0], Eg[:, 1]))
q = SentenceTransformer("BAAI/bge-small-en-v1.5", device="cuda").encode([titles[u] for u in users], batch_size=128, normalize_embeddings=True)
qv = dict(zip(users, q))
everything = np.ones(len(ids), bool)

def build(us):
    out = []
    for u in us:
        m = everything.copy(); m[u] = False
        c, X, _ = ix.candidates(qv[u][None], years[u], m, own=u)
        out.append((X, np.array([int(i in likes[u]) for i in c]), len(likes[u])))
    return out

def metrics(data, score):
    nd, rc = [], []
    for X, y, n in data:
        hit = y[np.argsort(-score(X), kind="stable")[:10]]
        disc = 1 / np.log2(np.arange(2, 12))
        nd.append((hit * disc[:len(hit)]).sum() / disc[:min(10, n)].sum()); rc.append(hit.sum() / n)
    return {"ndcg@10": round(float(np.mean(nd)), 4), "recall@10": round(float(np.mean(rc)), 4)}

D = {k: build(v) for k, v in [("train", train), ("val", val), ("test", test)]}
ds = lgb.Dataset(np.vstack([d[0] for d in D["train"]]), np.concatenate([d[1] for d in D["train"]]),
                 group=[len(d[1]) for d in D["train"]], feature_name=FEATURES, free_raw_data=False)

def fit(p, rounds):
    return lgb.train({"objective": "lambdarank", "verbosity": -1, "seed": 0, "feature_pre_filter": False, **p}, ds, rounds)

def objective(t):
    p = {"learning_rate": t.suggest_float("learning_rate", 0.02, 0.2, log=True),
         "num_leaves": t.suggest_int("num_leaves", 7, 63),
         "min_data_in_leaf": t.suggest_int("min_data_in_leaf", 20, 300, log=True),
         "lambda_l2": t.suggest_float("lambda_l2", 1e-3, 10, log=True)}
    return metrics(D["val"], fit(p, t.suggest_int("rounds", 50, 300)).predict)["ndcg@10"]

optuna.logging.set_verbosity(optuna.logging.WARNING)
st = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=0)); st.optimize(objective, n_trials=25)
best = dict(st.best_params); m = fit({k: v for k, v in best.items() if k != "rounds"}, best["rounds"])

# "popular" ranks ALL papers (not just our candidates), so it is a fair baseline
def popular():
    nd, rc = [], []
    for u in test:
        s = np.where(years <= years[u], ix.pop, -1.0); s[u] = -1
        hit = np.array([int(i in likes[u]) for i in np.argsort(-s)[:10]]); n = len(likes[u]); disc = 1 / np.log2(np.arange(2, 12))
        nd.append((hit * disc).sum() / disc[:min(10, n)].sum()); rc.append(hit.sum() / n)
    return {"ndcg@10": round(float(np.mean(nd)), 4), "recall@10": round(float(np.mean(rc)), 4)}

sv = shap.TreeExplainer(m).shap_values(np.vstack([d[0] for d in D["test"]]))
report = {"users": {k: len(v) for k, v in D.items()}, "best_params": best,
          "test": {"popular": popular(), "meaning only": metrics(D["test"], lambda X: X[:, 0]), "LightGBM": metrics(D["test"], m.predict)},
          "shap_mean_abs": dict(zip(FEATURES, np.abs(sv).mean(0).round(3).tolist()))}
m.save_model(str(ROOT / "data/ranker.txt"))
(ROOT / "data/train_report.json").write_text(json.dumps(report, indent=1)); print(json.dumps(report, indent=1))
