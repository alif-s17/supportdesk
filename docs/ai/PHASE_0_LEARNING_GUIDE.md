# AI Phase 0: Foundation walkthrough

This guide explains the first AI implementation in SupportDesk. It is an
admin-only provider connectivity check, not a ticket assistant. It sends a
fixed prompt, validates a small structured response, and records operational
metadata. It never reads tickets and does not save prompts or generated text.

## What is in place

| Step | Concept | Where to look |
| --- | --- | --- |
| 1 | Provider interface: workflows depend on `LLMProvider`, not a vendor SDK | `src/lib/ai/provider.ts` |
| 2 | Gemini adapter: `generateContent`, server-side API key, JSON-schema output | `src/lib/ai/gemini-provider.ts` |
| 3 | Deterministic mock: same contract, no API key or network | `src/lib/ai/mock-provider.ts` |
| 4 | Central configuration, kill switch, timeout and bounded transient retries | `src/lib/ai/config.ts`, `src/lib/ai/retry.ts` |
| 5 | Structured response validation: provider JSON is parsed and checked with Zod | `src/lib/ai/smoke-workflow.ts` |
| 6 | Traceability without content retention: status, provider/model, version, times, tokens and error category | Prisma `AiExecution` model |
| 7 | Server access boundary: only an authenticated administrator can run the test | `src/app/api/admin/ai/smoke/route.ts` |

An embedding-provider interface is intentionally deferred until the RAG phase,
when embeddings are actually needed.

## Step 1: Apply the additive database migration

The execution table is an additive change. It does not rewrite or delete ticket
data:

```powershell
npm run db:generate
npm run db:deploy
```

For the separate integration-test database, also run:

```powershell
npm run db:test:migrate
```

## Step 2: Run the mock workflow first

Copy the AI settings from `.env.example` into `.env` and set:

```dotenv
AI_ENABLED="true"
AI_PROVIDER="mock"
```

Restart `npm run dev` after changing environment variables. Sign in with an
administrator account and run this in the browser developer console on
`http://localhost:3000`:

```js
fetch("/api/admin/ai/smoke", { method: "POST" }).then(async (response) => ({
  status: response.status,
  body: await response.json(),
}))
```

The expected result is HTTP 200 with a deterministic mock message and an
`executionId`. This proves that the route, feature flag, provider interface,
structured-output validation, and database trace are connected. Customer and
agent sessions should receive HTTP 403.

## Step 3: Inspect the execution record

Prisma Studio can show the `AiExecution` row:

```powershell
npm run db:studio
```

Successful mock runs have `status = SUCCEEDED`, `provider = mock`, a model
identifier, and a duration. The mock has no token data, so token fields remain
null. Failed provider calls use `status = FAILED` and a category such as
`TIMEOUT`, `RATE_LIMIT`, `INVALID_OUTPUT`, or `PROVIDER`.

The database deliberately does **not** contain the prompt, response body,
customer message, or ticket content. This keeps Phase 0 logs useful for
debugging provider behavior without creating a second store of sensitive text.

## Step 4: Configure the Gemini provider

Create a Gemini API key in
[Google AI Studio](https://aistudio.google.com/app/apikey). Keep the key only in
your ignored local `.env` or your deployment's secret manager:

```dotenv
AI_ENABLED="true"
AI_PROVIDER="gemini"
AI_MODEL="gemini-3.5-flash-lite"
AI_API_KEY="your-gemini-api-key"
AI_BASE_URL="https://generativelanguage.googleapis.com/v1beta"
```

Restart the app, then repeat the same browser-console request. The workflow
sends only its fixed connectivity-check prompt; it does not send ticket data.
This makes a provider request; free-tier availability and usage limits depend
on Google AI Studio account terms. No live provider call is made automatically
by tests, builds, or the default configuration.
Check the current terms and billing limits in Google AI Studio before using
the provider.

## Step 5: Learn the safety and reliability behavior

- `AI_ENABLED=false` is the global kill switch; AI requests are rejected while
  ticket routes remain independent.
- Each provider request has a bounded timeout. At most two retries are allowed,
  and only transient network, timeout, rate-limit, and server failures retry.
- Remote provider URLs must use HTTPS. HTTP is allowed only for a local
  development endpoint.
- The admin smoke endpoint has a per-user request limit. This in-memory limit is
  per running application process; a distributed deployment should replace it
  with shared rate-limit storage before scaling horizontally.
- Model output is parsed as JSON and checked by Zod. Invalid JSON or a response
  with extra/missing fields is treated as an error, never silently accepted.
- The endpoint accepts no user-supplied prompt or ticket identifier and cannot
  modify tickets.
- API keys are never returned to the browser or written to execution records.

## Step 6: Run the checks

```powershell
npm test
npm run lint
npm run typecheck
```

The tests use the mock provider or mocked network/Prisma calls. They do not need
a real API key, paid requests, or access to a model service.

## What Phase 0 does not implement

There is no classification, ticket summarization, article retrieval, embeddings,
customer-facing assistant, or automatic ticket action yet. Those belong to
later phases. This foundation is meant to let you learn provider integration
and operational boundaries before adding those product behaviors.
