# Paper Compass

Recommends arXiv papers, answers research questions with citations, and lets you chat with a paper next to its PDF.

## Setup (first time)
Needs Docker, Node 22, [uv](https://docs.astral.sh/uv/), the Supabase CLI, and an NVIDIA GPU for step 4.

1. `cp .env.example .env`, then add your OpenRouter key.
2. `cd web && npm install && cd ..`
   Make `web/.env.local` with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, `NEXT_PUBLIC_SUPABASE_KEY=<publishable key from "supabase status">`, `NEXT_PUBLIC_API_URL=http://localhost:8000`.
3. `supabase start`, then download the Kaggle dataset `Cornell-University/arxiv` (zip, do not unpack) to `data/kaggle/arxiv.zip`.
4. `uv run python pipeline/1_openalex.py` (paper choice and citations), `uv run --group pipeline python pipeline/2_ingest.py` (embeddings, load), `uv run --group pipeline python pipeline/3_train.py` (ranker).

## Run
`./run.sh`, then open http://localhost:3001. Use `localhost`, not `127.0.0.1`.

## Layout
- `pipeline/` data and training. Results: `data/hpc.json`, `data/train_report.json`
- `api/` FastAPI. Docs: http://localhost:8000/docs
- `web/` Next.js
- `supabase/migrations/` database tables
