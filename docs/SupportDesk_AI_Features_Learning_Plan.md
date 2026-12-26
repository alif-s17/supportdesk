# SupportDesk AI — AI Features & AI Engineering Learning Plan

## 1. Goal

Build a practical AI layer for SupportDesk that demonstrates real AI engineering skills—not just a chatbot connected to an LLM.

By the end, the project should show that you can:
- Integrate and manage LLM providers through a clean abstraction.
- Design reliable prompts and structured model outputs.
- Build a retrieval-augmented generation (RAG) pipeline.
- Create tool-using AI workflows with permission and validation boundaries.
- Evaluate AI quality with repeatable datasets and metrics.
- Monitor latency, token usage, cost, errors and user feedback.
- Deploy AI features safely with limits, fallbacks and a kill switch.

**Guiding rule:** build one reliable feature at a time. Keep the existing ticket platform working. Do not start with a large autonomous agent or microservices.

## 2. Recommended AI feature set

| Feature | User value | Main AI engineering skills | Portfolio value |
|---|---|---|---|
| AI ticket classification | Suggest category, priority and tags | Prompting, structured outputs, classification, evaluation | Strong |
| Ticket summarization | Give agents a concise conversation summary | Context construction, summarization, output validation | Good |
| Knowledge-base RAG assistant | Answer questions using approved support articles | Embeddings, chunking, vector search, retrieval, citations, grounding | Very strong |
| Agent reply copilot | Draft evidence-based replies for staff to review | RAG + generation, context management, human-in-the-loop | Very strong |
| Similar-ticket search | Find previously solved, relevant tickets | Embeddings, semantic search, ranking, privacy filters | Strong |
| Tool-using support agent | Check ticket information and guide customers through approved workflows | Tool/function calling, orchestration, authorization, state management | Very strong |
| AI evaluation dashboard | Show quality, latency, cost and failure trends | Evaluation pipelines, observability, analytics | Very strong |

Build the first six features, but treat the evaluation system as a core engineering requirement from the beginning—not a final optional feature.

## 3. Architecture principles

Keep SupportDesk as a **modular monolith**. Add an AI module inside the existing application.

Suggested logical structure (adapt names to the current repository):

```text
src/
  modules/
    ai/
      providers/
        llm-provider.ts
        embedding-provider.ts
        mock-provider.ts
        <provider-adapter>.ts
      prompts/
      schemas/
      workflows/
        classify-ticket.ts
        summarize-ticket.ts
        draft-reply.ts
        customer-support-agent.ts
      retrieval/
        chunking.ts
        embeddings.ts
        search.ts
        reranking.ts
      tools/
        registry.ts
        search-knowledge.ts
        get-ticket-status.ts
        create-ticket.ts
      safety/
        permissions.ts
        output-validation.ts
        injection-defenses.ts
      evaluation/
        datasets/
        metrics/
        runners/
      observability/
        tracing.ts
        usage.ts
```

This is a conceptual layout, not a requirement to create every folder immediately.

### Core design rules

1. **Provider abstraction:** application code should call your own interface, not be coupled to one model vendor.
2. **Mock provider:** tests must run without paid API calls or network access.
3. **Structured outputs:** validate model output with Zod (or the validation library already used in the project).
4. **No direct model-to-database access:** the model can request an approved tool; trusted backend code authenticates, authorizes, validates and executes it.
5. **Human approval:** AI suggestions and reply drafts are not automatically published or applied at first.
6. **Grounding:** customer-facing factual answers should use retrieved support content and provide source references.
7. **Privacy:** retrieval must enforce the current user's access rights. Never retrieve another customer's private ticket content for an answer.
8. **Operational limits:** set timeouts, rate limits, token/cost budgets, retry rules and a feature kill switch.
9. **Traceability:** record which workflow, prompt version, model, tools and sources were used, while minimizing sensitive data retention.
10. **No unnecessary infrastructure:** start with the existing database and a simple background-job mechanism only when needed.

## 4. Build phases

### AI Phase 0 — Audit and AI foundation

**Purpose:** prepare the existing application to call models safely and consistently.

Build:
- A common `LLMProvider` interface for text generation and structured generation.
- An embedding interface, introduced when starting RAG.
- One real provider adapter and one deterministic mock provider.
- Environment-based provider configuration; never commit API keys.
- Central timeout, retry, error and rate-limit handling.
- Zod schemas for model outputs.
- Feature flags and an AI enable/disable switch.
- An AI execution record with workflow name, status, model, prompt version, timestamps, token usage and error category where available.

Learn:
- LLM API request/response patterns.
- System/user messages and prompt design.
- Temperature and output-token controls.
- Structured output and schema validation.
- Provider abstraction, error handling and secret management.

Done when:
- [x] A small test workflow can call the real provider (live calls require a configured API key).
- [x] The same workflow can run against the mock provider.
- [x] Invalid model output is rejected safely.
- [x] Provider failures do not crash ticket functionality.
- [x] Tests do not require a real API key.

### AI Phase 1 — Ticket intelligence

**Purpose:** add useful AI assistance without retrieval or autonomous actions.

Build:

1. **Ticket classification**
   - Input: subject and customer message.
   - Output: suggested category, priority, tags and short reason.
   - Use a strict schema and allowed category/priority values.
   - Staff member reviews and applies the suggestion.

2. **Ticket summarization**
   - Summarize the conversation, issue, troubleshooting already attempted and unresolved questions.
   - Handle long conversations by selecting or compacting relevant context.
   - Label the summary as AI-generated and allow regeneration.

3. **Similar-ticket search (basic version can wait until embeddings)**
   - Initially, use database filters or keyword search if useful.
   - Add semantic matching in the RAG phase.

Learn:
- Classification vs. free-form generation.
- Prompt iteration and examples.
- Structured outputs and validation.
- Context-window limits and summarization.
- Human review and feedback collection.

Evaluation:
- Create a manually checked set of at least 100–200 representative tickets.
- Measure classification accuracy, macro-F1 and per-class precision/recall.
- Track invalid-output rate and staff correction rate.
- Review summaries for factual correctness, missing key facts and unsupported claims.
- Compare prompt versions on the same fixed dataset.

Done when:
- AI suggestions never silently change ticket data.
- Staff can accept, edit or reject suggestions.
- Results and feedback can be measured.

### AI Phase 2 — Knowledge base and RAG

**Purpose:** build the most important AI engineering capability in the project: grounded retrieval and answering.

Build the pipeline:

```text
Approved knowledge articles
        |
        v
Text extraction and cleaning
        |
        v
Chunking with source metadata
        |
        v
Embedding generation
        |
        v
Vector storage (PostgreSQL + pgvector)
        |
        v
User question
        |
        v
Access-aware retrieval
        |
        v
Optional reranking
        |
        v
LLM answer using retrieved context
        |
        v
Citation/source validation + abstention
        |
        v
Answer with source links
```

Implement:
- Knowledge article CRUD and publication status.
- Ingestion process for published articles only.
- Chunking with article ID, title, URL, section and version metadata.
- Embedding provider adapter.
- Vector similarity search using pgvector.
- Retrieval filters for published/authorized content.
- Configurable top-k and similarity threshold.
- Optional reranking only after a baseline is measured.
- Answer generation constrained to retrieved evidence.
- Citations linking to the actual source articles.
- Abstention or clarification when evidence is insufficient.
- Re-indexing when an article changes or is unpublished.

Learn:
- Embeddings and vector representations.
- Chunk size, overlap and metadata.
- Vector databases and similarity search.
- Retrieval vs. generation.
- Hybrid search and reranking.
- Grounded generation, citations and abstention.
- RAG failure analysis.

Evaluation:
- Build 100–150 questions from your knowledge articles.
- Include answerable, ambiguous, unanswerable and conflicting-information questions.
- Measure Recall@k, MRR, citation precision, citation coverage and answer correctness/groundedness.
- Track correct abstention on unanswerable questions.
- Compare keyword search vs. vector search, different chunk sizes and top-k values.
- Keep a fixed test set so improvements are comparable.

Done when:
- Each factual answer links to supporting articles.
- The system can say it does not know.
- Unpublished articles are not retrieved.
- Retrieval respects access rules.
- You can run a repeatable RAG evaluation.

### AI Phase 3 — Agent reply copilot

**Purpose:** help human agents resolve tickets faster while keeping people in control.

Build:
- Conversation summary.
- Relevant knowledge retrieval.
- Suggested troubleshooting steps.
- Draft reply grounded in retrieved sources.
- Source references visible to the agent.
- Accept, edit, regenerate and reject actions.
- Feedback capture and audit trail.

Workflow:

```text
Agent opens ticket
      |
      v
Build authorized ticket context
      |
      v
Summarize conversation
      |
      v
Retrieve relevant knowledge
      |
      v
Generate structured reply draft
      |
      v
Validate output and citations
      |
      v
Agent reviews / edits / rejects
      |
      v
Agent explicitly sends reply
```

Learn:
- Multi-step AI workflows.
- Context engineering.
- Combining retrieval and generation.
- Human-in-the-loop design.
- Prompt versioning and feedback loops.

Evaluation:
- Draft groundedness and factual correctness.
- Citation support.
- Agent acceptance, edit and rejection rates.
- Time saved per ticket (measure rather than assume).
- Unsafe or unsupported statement rate.

Done when:
- AI cannot send a reply itself.
- Drafts show their sources.
- Every send action is performed by an authorized human.
- Agent feedback is stored for analysis.

### AI Phase 4 — Controlled tool-using support agent

**Purpose:** learn tool/function calling and agent workflow design without giving an LLM unrestricted control.

Start with a bounded workflow, not an open-ended autonomous agent.

Initial read-only tools:
- `search_knowledge_base`
- `get_ticket_status`
- `get_ticket_details` (only when the authenticated user is authorized)
- `search_similar_tickets`

Later, add carefully controlled actions:
- `create_support_ticket` after validating required fields and confirming intent.
- `suggest_ticket_escalation` as a recommendation, not an automatic escalation.
- Other low-risk actions only when there is a clear product need.

Workflow controller:
1. Identify the user's intent.
2. Build context from the authenticated session.
3. Ask the model to respond or request an allowed tool.
4. Validate tool name and arguments.
5. Check authorization in backend code.
6. Execute the tool with a narrow input/output contract.
7. Return only necessary results to the model.
8. Validate the final response.
9. Escalate to a human when uncertain, unauthorized or unsuccessful.

Learn:
- Tool/function calling.
- Agent state machines and orchestration.
- Tool schemas and argument validation.
- Authorization boundaries.
- Multi-step workflows and failure recovery.
- Prompt-injection risks and defensive design.

Safety requirements:
- The model never chooses the user identity or permission level.
- Every tool independently checks authorization.
- Never expose private ticket data across customers.
- Do not let retrieved article text override system policy or tool permissions.
- Limit tool-call count, execution time and output size.
- Require confirmation for consequential actions.
- Log tool requests and outcomes without unnecessarily storing sensitive content.
- Escalate instead of guessing.

Evaluation:
- Create 50–100 test scenarios with expected tools and outcomes.
- Measure tool-selection accuracy, argument validity, task completion and escalation correctness.
- Test unauthorized access attempts and prompt-injection examples.
- Verify that denied actions remain denied even when the prompt asks otherwise.

Done when:
- The agent can complete a small, clearly defined support workflow.
- Backend permissions—not model instructions—enforce access.
- Failures and uncertain cases escalate safely.
- Tests cover both allowed and denied tool calls.

### AI Phase 5 — Evaluation, feedback and observability

**Purpose:** make AI quality measurable and demonstrate engineering maturity.

Build:
- Versioned evaluation datasets stored in the repository.
- Evaluation runner that can call mock or real model providers.
- Baseline results for each workflow.
- Prompt/model/config version tracking.
- Regression tests for known failures.
- AI execution logs and traces.
- Dashboard for quality, usage, cost and latency.
- Feedback review workflow for accepted, edited and rejected suggestions.

Track:

| Area | Example metrics |
|---|---|
| Classification | Accuracy, macro-F1, per-class precision/recall |
| RAG retrieval | Recall@k, MRR |
| RAG answers | Correctness, groundedness, citation precision/coverage, abstention |
| Agent tools | Tool selection, argument validity, task completion, unauthorized-action rejection |
| Copilot | Acceptance/edit/rejection rates, time to resolve |
| Operations | p50/p95 latency, error rate, retries, token usage, cost per task |

For each experiment, record:
- Dataset version.
- Model/provider and model version.
- Prompt version.
- Retrieval configuration.
- Date and code version.
- Quality metrics.
- Latency and estimated cost.

Do not publish invented or unmeasured benchmark results. Explain the dataset and evaluation method in the README.

Learn:
- Offline evaluation and regression testing.
- Error analysis.
- Experiment tracking.
- LLM observability.
- Cost and latency optimization.
- Human feedback as an evaluation signal.

Done when:
- A developer can run the evaluation suite.
- Results are reproducible enough to compare configurations.
- The dashboard distinguishes measured results from estimates.
- Regressions can be detected before deployment.

### AI Phase 6 — Production readiness

Build:
- Per-user and per-workflow rate limits.
- Per-request and monthly usage budgets.
- Timeouts, bounded retries and graceful fallbacks.
- AI feature flags and global kill switch.
- Background processing for article ingestion/re-indexing when needed.
- Monitoring and alerting for provider failures and unusual usage.
- Data retention and deletion policy for AI logs.
- Safe handling of secrets and provider credentials.
- Deployment and rollback documentation.

Done when:
- AI provider outages do not take down the ticket platform.
- AI can be disabled without redeploying the whole application.
- Usage and errors are visible.
- Database backups and migration procedures are documented.
- A deployment can be rolled back.

## 5. Suggested data model additions

Add models incrementally, based on implemented features. Do not create every table up front.

| Model | Purpose |
|---|---|
| `KnowledgeArticle` | Article title, content, publication status and version |
| `ArticleChunk` | Chunk text, metadata and embedding reference/vector |
| `AIExecution` | Workflow, model, prompt version, status, timing and usage |
| `AIFeedback` | Accepted, edited or rejected AI suggestions and optional feedback |
| `AIConversation` / `AIMessage` | Customer-facing AI conversation history, if needed |
| `AIToolCall` | Tool name, validated arguments summary, result status and timing |
| `AIEvaluationRun` | Dataset/config version and evaluation summary |

Use the existing ticket, user, reply and audit models where appropriate. Avoid duplicating ticket data in AI-specific tables. Define retention rules before storing full prompts, outputs or customer messages.

## 6. Recommended technology choices

Prefer tools that fit the current stack and your free/low-cost constraint.

- **Application:** keep the existing Next.js, TypeScript and Prisma stack.
- **Validation:** keep using Zod if it is already in the project.
- **LLM:** use a provider with an accessible API/free tier where available; keep the provider adapter replaceable.
- **Embeddings:** use an embedding API initially; compare alternatives only when you have a working baseline.
- **Vector search:** PostgreSQL + pgvector, avoiding a separate vector database at first.
- **Workflow orchestration:** start with explicit TypeScript functions/state machines. Add a framework such as LangGraph only if workflow complexity justifies it.
- **Evaluation:** begin with a small custom TypeScript/Python evaluation runner and versioned JSONL datasets. Adopt a dedicated evaluation framework later if it solves a real problem.
- **Testing:** Vitest for unit/integration tests and Playwright for important user journeys.
- **Deployment:** use the existing web deployment and managed PostgreSQL; add a separate worker only when background processing requires it.

Do not choose a framework just to list it on your CV. Be ready to explain why each component exists.

## 7. Suggested repository documentation

Add these as the AI features are implemented:

```text
docs/
  ai/
    AI_OVERVIEW.md
    AI_ARCHITECTURE.md
    PROVIDER_SETUP.md
    PROMPT_DESIGN.md
    RAG_PIPELINE.md
    AGENT_WORKFLOWS.md
    AI_SAFETY.md
    EVALUATION_GUIDE.md
    EXPERIMENT_RESULTS.md
    COST_AND_LATENCY.md

ai-evaluation/
  datasets/
  configs/
  results/
  README.md
```

Also include:
- `.env.example` with variable names only, never real secrets.
- A clear local setup guide.
- Architecture diagram.
- Screenshots or a short demo of actual implemented features.
- Test and evaluation commands.
- Honest limitations and known failure cases.

## 8. Suggested implementation order

Do not attempt every phase simultaneously.

1. AI provider abstraction + mock provider.
2. Ticket classification.
3. Ticket summarization.
4. Knowledge articles and ingestion.
5. Embeddings + pgvector retrieval.
6. RAG answers with citations and abstention.
7. Agent reply copilot.
8. Controlled tool-using agent.
9. Evaluation dashboard and experiment comparisons.
10. Production hardening and deployment.

Start collecting evaluation examples as soon as each feature exists. Evaluation should evolve alongside development.

## 9. What makes this a strong GitHub project?

A strong repository should prove the system works and that you understand its engineering decisions.

Aim to publish:
- A working deployed demo with clearly separated customer and staff experiences.
- A readable architecture and workflow diagram.
- A provider abstraction with mock tests.
- A working RAG pipeline with source citations.
- A bounded tool-using workflow with server-side permission checks.
- A versioned evaluation dataset and runnable evaluation command.
- Real benchmark results with methodology and limitations.
- AI cost/latency measurements.
- Security tests for cross-customer access and prompt injection.
- A short demo video and screenshots.
- Clear setup instructions and documented trade-offs.

**Do not claim** that the system is autonomous, production-grade, hallucination-free or highly accurate unless you have evidence. A small, well-tested system with honest evaluation is more impressive than a large collection of unverified AI features.

## 10. Definition of done for the AI project

- [ ] Existing ticket workflows continue to work without AI.
- [ ] AI provider interface and mock provider are implemented.
- [ ] Model outputs are schema-validated.
- [ ] Classification and summaries are reviewed by staff.
- [ ] RAG uses approved content, access filters and citations.
- [ ] RAG can abstain when evidence is insufficient.
- [ ] Agent reply drafts require human approval.
- [ ] Tool calls are validated and authorized by backend code.
- [ ] Evaluation datasets and repeatable tests exist.
- [ ] Quality, latency, token usage and cost are measured.
- [ ] Rate limits, timeouts, fallbacks and kill switch exist.
- [ ] Documentation, demo and deployment instructions are complete.

## Final recommendation

For the best balance of learning and portfolio value, prioritize **RAG + agent copilot + a controlled tool-using agent + a real evaluation suite**. These demonstrate retrieval, embeddings, LLM integration, tool calling, workflow design, safety, testing and observability.

Build them incrementally on top of the completed ticket platform. The quality of the evaluation and the reliability of the workflows matter more than the number of AI features.
