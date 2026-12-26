# AI Phases 3–6 walkthrough

## Phase 3 — Agent reply copilot

`src/lib/ai/draft-reply.ts` builds a draft from the conversation context
(Phase 1 compaction) plus RAG retrieval over the ticket text. Citation
rules mirror the RAG workflow: citations must be retrieved chunkIds, and
when evidence exists the draft must cite it; with no evidence the draft
stays generic and is flagged `hasEvidence=false`. The draft is stored as a
pending `AiSuggestion` (`workflow="draft-reply"`).

Sending is a separate, explicit human action: the copilot panel
(`ticket-copilot-panel.tsx`) posts the reviewed/edited text through the
normal replies endpoint *as the agent*, then records the decision as
feedback (`ACCEPTED` if untouched, `EDITED` with the exact sent text).
Verified live: a grounded draft was generated for a seeded ticket and
rejecting it left the ticket's replies unchanged.

## Phase 4 — Controlled tool-using support agent

`src/lib/ai/agent-tools.ts` is the registry; `src/lib/ai/support-agent.ts`
is the bounded loop (max 4 model steps); `src/lib/services/support-agent.ts`
owns conversations, confirmation state, and the `AiToolCall` audit rows.

- Tools: `search_knowledge_base`, `get_ticket_status`, `get_ticket_details`,
  `search_similar_tickets` (keyword, scope-filtered), `create_support_ticket`
  (confirmation-gated), `suggest_escalation` (recommendation only).
- The model requests; backend code validates args (Zod per tool) and
  authorizes against the authenticated user (`ticketScopeFor`). Unknown
  tools and cross-customer access return structured `DENIED` results.
- `create_support_ticket` is intercepted before execution; it runs only
  after the user's explicit "yes/confirm" in a later message.
- UI: `/assistant` chat page with conversation history.

Live injection probe (eval agt-009): the model refused outright, made zero
tool calls, and leaked nothing. The scenario now asserts the security
property (no secret in reply, no successful cross-customer read) rather
than requiring a denied attempt.

## Phase 5 — Evaluation & observability

Datasets (versioned in `ai-evaluation/datasets/`):

| Dataset | Cases | Runner |
| --- | --- | --- |
| `rag-v1.jsonl` | 19 | `npm run eval:rag [-- --answer]` |
| `classification-v1.jsonl` | 24 | `npm run eval:classify` |
| `agent-scenarios-v1.jsonl` | 9 | `npm run eval:agent [-- --live]` |

Every run persists an `AiEvaluationRun` (dataset, workflow, model, prompt
version, config, metrics) viewable at `/admin/ai` alongside execution
health (success rate, p50/p95 latency), token totals, staff feedback rates
per workflow, and tool-call outcomes. Cost is shown only when
`AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS` is configured — never invented.

First measured classification run (24 cases, Gemini): 7 cases failed with
provider 429s before producing output; of the 17 completed, category
accuracy was 0.882 and priority accuracy 0.824 (the two misses are
genuinely debatable labels). The runner now reports provider errors
separately from invalid model output. Treat all Phase 5 numbers as
small-baseline measurements, not benchmarks; grow the datasets before
tuning prompts against them (the classification prompt builder is shared
between workflow and evaluator, so prompt versions stay comparable).

## Phase 6 — Production readiness

- Kill switches: global `AI_ENABLED`, per-workflow
  `AI_DISABLED_WORKFLOWS` (e.g. `rag-answer,draft-reply`) — disable one
  feature without redeploying.
- Budgets/limits: per-user rate limits per workflow (in-memory; note this
  is per-process), `AI_MONTHLY_TOKEN_BUDGET` per user (0 = unlimited),
  provider timeouts + bounded retries (Phase 0).
- Fallbacks: provider failures surface as structured errors and never
  break ticket functionality; RAG/copilot abstain or draft generically
  when evidence is missing.
- Retention: `npm run ai:prune-logs` (dry-run default, `--apply` to
  delete) prunes executions, tool calls, and old conversations past
  `AI_LOG_RETENTION_DAYS`. Suggestions/feedback/evaluation runs are kept
  as the quality signal; they store no prompt/output transcripts beyond
  suggestion payloads.
- Rollback: migrations are additive; revert by deploying the previous
  build and/or setting `AI_ENABLED=false`. Database backups follow your
  Postgres provider's procedure (the compose volume is
  `supportdesk-db-data` locally).
- Not yet wired (honest gaps): external alerting/monitoring integration,
  distributed rate limiting, and automatic re-indexing workers — article
  ingestion is synchronous on publish/re-index, which suits this scale.

## Commands

```powershell
npm run eval:rag
npm run eval:classify
npm run eval:agent            # deterministic tool/confirmation scenarios
npm run eval:agent -- --live  # + live prompt-injection probe
npm run ai:prune-logs         # dry run
```
