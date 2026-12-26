# AI Phase 1: Ticket intelligence walkthrough

This guide explains the second AI implementation: ticket classification and
conversation summarization as **staff-reviewed suggestions**. The model never
changes ticket data on its own. Phase 0 (provider abstraction, mock, Gemini
adapter, kill switch, rate limiting, `AiExecution` records) is unchanged in
spirit; the smoke workflow now shares the execution-recording helper with the
new workflows.

## What is in place

| Step | Concept | Where to look |
| --- | --- | --- |
| 1 | Classification workflow: subject + customer message in, strict Zod schema out (category, priority, tags, reason, confidence) | `src/lib/ai/classify-ticket.ts` |
| 2 | Post-generation grounding: the suggested category must exist, tags are canonicalized to existing rows (unknown tags are dropped, never invented) | `validateClassification` in the same file |
| 3 | Summarization workflow: issue, summary, attempted steps, unresolved questions — facts only, lists stay empty instead of guessing | `src/lib/ai/summarize-ticket.ts` |
| 4 | Bounded context compaction for long threads (original message always kept; oldest replies dropped first; truncation reported on the suggestion) | `buildConversationContext` |
| 5 | Suggestions persisted as pending `AiSuggestion` rows linked to their `AiExecution`; staff decision stored as `AiFeedback` (accepted / edited / rejected + final values) | `src/lib/services/ai-suggestions.ts`, Prisma models |
| 6 | Applying a classification reuses the manual `updateTicket` path, so permissions, ticket scope, and audit events are identical to the human-driven flow | `decideAiSuggestion` |
| 7 | Staff-only routes with kill switch + per-user/per-workflow rate limit for generation; review/feedback stays available while AI is disabled | `src/app/api/tickets/[id]/ai/**` |
| 8 | Ticket page panel: generate, edit, apply/reject classification; edit and mark-reviewed summary; decision history | `src/components/ticket-ai-panel.tsx` |

Prompt-injection note: ticket text is sent as data and both system prompts
instruct the model to ignore instructions inside it. Authorization never
depends on the model: routes require staff, and every ticket read is scoped
with the existing `ticketScopeFor` rules.

## Try it

Requires `AI_ENABLED=true` and a provider configured (Phase 0 `.env`):
sign in as staff, open a ticket, and use **AI assistance** at the top of the
ticket page. With `AI_PROVIDER=mock` the deterministic mock returns its fixed
stub value, which intentionally fails classification validation — use the
Gemini provider (or the unit tests) for realistic suggestions.

## Evaluation so far

Phase 1's feedback rows are the raw material for the Phase 5 evaluation
suite: staff correction rate = edited + rejected decisions over all decisions,
per workflow. A labeled dataset (100–200 tickets) is still TODO before any
accuracy claims; nothing in this phase publishes benchmark numbers.

## Tests

```powershell
npx vitest run tests/unit/ai-classify-workflow.test.ts tests/unit/ai-summarize-workflow.test.ts tests/unit/ai-suggestions-service.test.ts tests/routes/ai-ticket-routes.test.ts
```
