# AI evaluation

Versioned datasets and runnable evaluation suites for SupportDesk AI
features. Results are written to `results/` and persisted as
`AiEvaluationRun` rows (visible at `/admin/ai`).

| Dataset | File | Runner | Metrics |
| --- | --- | --- | --- |
| RAG retrieval/answers | `datasets/rag-v1.jsonl` (19) | `npm run eval:rag [-- --answer]` | Recall@k, MRR, abstention |
| Ticket classification | `datasets/classification-v1.jsonl` (24) | `npm run eval:classify` | Accuracy, macro-F1, invalid-output & provider-error rates |
| Agent tools/safety | `datasets/agent-scenarios-v1.jsonl` (9) | `npm run eval:agent [-- --live]` | Pass rate, unauthorized-access blocking |

Rules: never publish numbers without the dataset version, model, prompt
version, and config that produced them (all recorded per run). These are
small smoke-scale baselines, not benchmarks — grow the datasets before
drawing accuracy conclusions. See `docs/ai/PHASE_3_TO_6_LEARNING_GUIDE.md`
for the first measured results and their caveats (including Gemini
free-tier rate limits during runs).
