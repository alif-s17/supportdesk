# AI Phase 2: Knowledge base + RAG walkthrough

Grounded answers over approved articles, on top of the Phase 0/1 foundation.
The compose database image is now `pgvector/pgvector:pg16` (same Postgres 16,
existing volume preserved) so the `vector` extension exists; the Phase 2
migration enables it idempotently and adds an HNSW cosine index.

## Pipeline

```
KnowledgeArticle (DRAFT/PUBLISHED/ARCHIVED)
  published ──► chunkArticleText (headings kept, ~900 chars, overlap)
                    ──► embed (title + heading + chunk text)
                    ──► ArticleChunk.embedding vector(768)   [pgvector]
question ──► embed ──► cosine search, PUBLISHED only, top-k, threshold
          ──► LLM answer with chunk citations (validated ⊆ retrieved)
          ──► abstain when evidence is insufficient (retrieval or model)
```

| Step | Concept | Where to look |
| --- | --- | --- |
| 1 | Article CRUD + publication lifecycle; version bumps on content/status change; unpublishing deletes chunks | `src/lib/services/knowledge.ts` |
| 2 | Ingestion: embeds first, swaps chunks in one transaction, so a provider failure never leaves a half-built index | `src/lib/services/knowledge-ingestion.ts` |
| 3 | Chunking with section metadata | `src/lib/ai/chunking.ts` |
| 4 | `EmbeddingProvider` interface + Gemini adapter (`batchEmbedContents`, task types, dimension validation) + deterministic hashing mock for tests | `src/lib/ai/embedding-provider.ts`, `gemini-embedding-provider.ts`, `mock-embedding-provider.ts` |
| 5 | pgvector cosine retrieval; the PUBLISHED filter is in SQL, so drafts cannot leak regardless of stored chunks | `src/lib/ai/retrieval.ts` |
| 6 | Answer workflow: no chunks above threshold → abstain without an LLM call; citations must be retrieved chunkIds; a non-abstaining answer needs ≥1 citation or it is rejected | `src/lib/ai/rag-answer.ts` |
| 7 | UI: `/knowledge` list + Ask box with source links, article pages, staff editor (publish/unpublish/re-index/delete) | `src/app/knowledge/**`, `src/components/knowledge-*.tsx` |

Embeddings from different providers/models are different vector spaces: the
seed and the re-index action always use the currently configured provider,
and switching providers requires re-indexing every article.

## Evaluation (measured, small dataset)

Dataset: `ai-evaluation/datasets/rag-v1.jsonl` — 19 cases (14 answerable
against the 6 seeded articles, 5 unanswerable). Runner: `npm run eval:rag`
(retrieval only) or `npm run eval:rag -- --answer` (adds answer-level
abstention; paced, per-case errors recorded). Results land in
`ai-evaluation/results/`.

First measured run (Gemini, top-k 5):

| Metric | Result |
| --- | --- |
| Recall@5 (answerable) | 1.000 |
| MRR | 1.000 |
| Retrieval abstention on unanswerable (threshold 0.3) | 0.000 |
| Answer abstention correctness (threshold 0.3) | 1.000 |
| False abstention on answerable | 0.000 |

Similarity spread explained the threshold choice: answerable top matches
scored 0.685–0.830, off-topic questions 0.572–0.683 against an 18-chunk
single-domain corpus. The default `AI_RAG_MIN_SIMILARITY` was raised
0.3 → 0.5 for headroom; final abstention currently relies on the LLM layer,
which correctly abstained on all completed unanswerable cases. Treat these
numbers as a smoke-scale baseline, not a benchmark: the dataset is small,
single-domain, and written against the seed articles. Grow it (100–150
questions, ambiguous/conflicting cases) before trusting threshold tuning.

Also observed: Gemini free-tier rate limits (429) aborted rapid answer-mode
runs; the runner now paces calls and records per-case errors, and failed
executions are recorded as `FAILED` like any other workflow.

## Try it

```powershell
docker compose up -d db   # pgvector image; existing data volume is kept
npm run db:deploy         # includes CREATE EXTENSION vector
npm run db:seed           # articles + indexing (needs an embedding provider key)
npm run eval:rag
```

Then sign in, open **Knowledge**, ask a question, and try an off-topic one
to see the abstention. Staff can publish a draft and watch it become
retrievable after indexing.

## Tests

```powershell
npx vitest run tests/unit/ai-rag.test.ts tests/unit/knowledge-service.test.ts tests/routes/knowledge-ask-route.test.ts
```
