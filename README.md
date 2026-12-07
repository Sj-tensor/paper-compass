# Paper Compass

A research assistant that recommends arXiv papers, answers research questions with citations, and supports chat alongside a paper's PDF.

## Features

- **Recommendations:** papers in your field and related work from other fields, each with model-derived reasons.
- **Ask:** cited summaries of existing work, plus clearly labeled AI-suggested research gaps.
- **Paper chat:** retrieval-augmented Q&A with text selection, navigation, and highlighting in the PDF.
- **Paper map:** a live graph of recommended papers. Colors show fields and lines show citations.

![Paper map](docs/paper-map.jpg)

## Architecture

![Architecture diagram](docs/architecture.jpg)

| Layer | Technology |
|---|---|
| Web | Next.js, PDF.js |
| API | FastAPI |
| Data and auth | Supabase (Postgres, pgvector) |
| Recommender | BGE-small embeddings, citation-based retrieval, LightGBM |
| LLM | OpenRouter |

The library holds 19,905 papers and 305,627 citations from the [Kaggle arXiv dataset](https://www.kaggle.com/datasets/Cornell-University/arxiv) and [OpenAlex](https://openalex.org).

## Results

Citation prediction on 400 held-out papers:

| Method | NDCG@10 | Recall@10 |
|---|---|---|
| Popularity | 0.092 | 0.036 |
| Embedding similarity | 0.335 | 0.146 |
| **LightGBM ranker** | **0.521** | **0.221** |

## Setup

Requires Docker, Node.js 22, [uv](https://docs.astral.sh/uv/), the [Supabase CLI](https://supabase.com/docs/guides/cli), and an NVIDIA GPU.

1. Run `cp .env.example .env` and set `OPENROUTER_API_KEY`.
2. Run `supabase start`.
3. Create `web/.env.local`, using the publishable key from `supabase status`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_KEY=<publishable key>
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```

4. Download the Kaggle dataset as a zip to `data/kaggle/arxiv.zip`. Do not extract it.
5. Install the web dependencies and build the data and model:

   ```bash
   npm install --prefix web
   uv run python pipeline/1_openalex.py
   uv run --group pipeline python pipeline/2_ingest.py
   uv run --group pipeline python pipeline/3_train.py
   ```

## Usage

```bash
./run.sh
```

Open http://localhost:3001. API documentation is at http://localhost:8000/docs.

## Tests

```bash
uv run pytest
```

GitHub Actions runs these tests and builds the web app on every push and pull request.

## Structure

```
api/        REST API, recommender, PDF processing
pipeline/   Data ingestion and model training
supabase/   Database schema
tests/      Unit tests for the recommender and PDF processing
web/        Web application
```
