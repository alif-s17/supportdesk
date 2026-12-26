# SupportDesk

A lightweight customer support ticket system. Customers submit support requests
and track their progress; support agents triage the queue, reply, and keep every
ticket moving.

On top of the ticket platform sits a practical AI layer: ticket classification
and summarization, a knowledge-base RAG assistant with citations and
abstention, an agent reply copilot, a bounded tool-using support agent, and an
evaluation/observability suite. AI suggestions are always reviewed by a human
before anything changes, and every feature can be disabled independently.

This project is built in small, reviewed feature increments — each one shipped
with tests and its own commit. A plain-language manual for non-technical users
is in [docs/PRODUCT_MANUAL.md](docs/PRODUCT_MANUAL.md).

## Tech stack

| Layer | Technology |
| --- | --- |
| Language | TypeScript |
| Frontend | Next.js (App Router) + Tailwind CSS |
| Backend | Next.js Route Handlers |
| Database | PostgreSQL + pgvector (embeddings) |
| ORM | Prisma |
| AI | Provider abstraction with Gemini adapter + deterministic mock (LLM & embeddings) |
| Authentication | Auth.js |
| Validation | Zod |
| Testing | Vitest |
| Containerization | Docker |
| Deploy | Vercel + managed PostgreSQL |

## Status

| Feature | State |
| --- | --- |
| Authentication and customer, agent, and admin permissions | ✅ Done |
| Ticket creation, ownership, assignment, and workflow transitions | ✅ Done |
| Public replies, private staff notes, and audit history | ✅ Done |
| Categories, tags, queue search, filters, and pagination | ✅ Done |
| In-app notifications and configurable SLA targets | ✅ Done |
| Responsive customer, staff, and admin workspaces | ✅ Done |
| Additive database migrations and demo taxonomy/SLA data | ✅ Done |
| AI foundation: provider abstraction, Gemini + mock providers, kill switch, rate limits, execution records | ✅ Done |
| AI ticket classification & summarization (staff-reviewed suggestions + feedback) | ✅ Done |
| Knowledge base + RAG (pgvector retrieval, citations, abstention, re-indexing) | ✅ Done |
| Agent reply copilot (grounded drafts, human sends) | ✅ Done |
| Bounded tool-using support agent (validated, authorized tools; confirmation-gated ticket creation) | ✅ Done |
| Evaluation datasets/runners, AI observability dashboard, ops hardening (budgets, retention) | ✅ Done |
| Lint, typecheck, unit/route tests, and database integration tests | ✅ Done |
| Production build, Docker image, CI, and deployment docs | ✅ Done |

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) for the full product
definition, data model, and API design. Phase 1 scope and completion criteria
are tracked in [docs/supdesk_phase_1.md](docs/supdesk_phase_1.md). The AI
learning plan is in
[docs/SupportDesk_AI_Features_Learning_Plan.md](docs/SupportDesk_AI_Features_Learning_Plan.md),
with per-phase walkthroughs in
[docs/ai/PHASE_0_LEARNING_GUIDE.md](docs/ai/PHASE_0_LEARNING_GUIDE.md),
[docs/ai/PHASE_1_LEARNING_GUIDE.md](docs/ai/PHASE_1_LEARNING_GUIDE.md),
[docs/ai/PHASE_2_LEARNING_GUIDE.md](docs/ai/PHASE_2_LEARNING_GUIDE.md), and
[docs/ai/PHASE_3_TO_6_LEARNING_GUIDE.md](docs/ai/PHASE_3_TO_6_LEARNING_GUIDE.md).
Evaluation datasets and methodology live in
[ai-evaluation/README.md](ai-evaluation/README.md).

## Requirements

- Node.js 22 or newer
- Docker (for the local PostgreSQL container)

## Local setup

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file and fill in the values
cp .env.example .env

# 3. Start PostgreSQL
docker compose up -d

# 4. Generate the Prisma client, apply migrations, and seed demo data
npm run db:generate
npm run db:migrate
npm run db:seed

# 5. Run the app
npm run dev
```

The app runs on <http://localhost:3000>.

The seed script creates three local demo accounts. Admin and primary customer
credentials are configurable in `.env`; the second customer uses the configured
customer password. These defaults are for local development only—set unique,
strong credentials before seeding any shared or deployed database.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@supportdesk.test` | `Admin123!` |
| Customer | `customer@supportdesk.test` | `Customer123!` |
| Customer | `robin@supportdesk.test` | `Customer123!` |

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Lint the codebase |
| `npm run typecheck` | Generate route types and type-check |
| `npm test` | Run the Vitest suite |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:db` | Run the opt-in database suite |
| `npm run db:migrate` | Create and apply a migration |
| `npm run db:deploy` | Apply existing migrations (deployments) |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:seed` | Load demo users and tickets |
| `npm run db:test:migrate` | Apply migrations to the test database |
| `npm run db:studio` | Open Prisma Studio |
| `npm run smoke:auth` | Exercise the auth flow against a running app |
| `npm run eval:rag` | Run RAG retrieval evaluation (`-- --answer` adds answer-level abstention) |
| `npm run eval:classify` | Run ticket-classification evaluation |
| `npm run eval:agent` | Run agent tool-authorization scenarios (`-- --live` adds a live injection probe) |
| `npm run ai:prune-logs` | Dry-run AI log retention pruning (`-- --apply` to delete) |

## AI features

AI is **disabled by default** (`AI_ENABLED="false"`). Set `AI_ENABLED="true"`
and either a real provider (`AI_PROVIDER="gemini"` with `AI_API_KEY`) or the
deterministic offline mock (`AI_PROVIDER="mock"`) in `.env`; see
`.env.example` for all variables (embeddings, retrieval thresholds,
per-workflow kill switch `AI_DISABLED_WORKFLOWS`, monthly token budget,
retention days, optional cost pricing). The local database uses the
`pgvector/pgvector:pg16` image — run `docker compose up -d` before migrating.

What you get, and where:

- **Knowledge base + Ask** (`/knowledge`) — AI answers grounded in published
  articles with source links, or an honest abstention.
- **AI assistant** (`/assistant`) — chat agent that can search knowledge and
  the signed-in user's own tickets through authorized tools, creates tickets
  only after explicit confirmation, and escalates to a human when unsure.
- **Ticket intelligence** (ticket page, staff) — classification and summary
  suggestions that staff accept/edit/reject; feedback is recorded.
- **Reply copilot** (ticket page, staff) — grounded reply drafts that a human
  reviews and sends; the AI never sends messages itself.
- **AI dashboard** (`/admin/ai`, admins) — execution health, latency, token
  usage, feedback rates, tool outcomes, and evaluation runs.

Evaluation datasets, runners, and measured baselines (with limitations) are
documented in [ai-evaluation/README.md](ai-evaluation/README.md). Features do
not yet include semantic similar-ticket search (keyword-based today),
reranking, or background ingestion workers; the datasets are small
smoke-scale baselines, not benchmarks.

## Project structure

```
src/app/          Routes: pages and route handlers
src/lib/          Server logic: auth, database client, validation, services
src/lib/ai/       AI layer: providers, workflows, retrieval, agent tools, evaluation
src/components/   Shared UI components
tests/            Unit and route-handler tests
prisma/           Schema, migrations, and seed script
docs/             Product manual, AI plan, and per-phase guides
ai-evaluation/    Versioned evaluation datasets, runners, and results
```

## Testing

Tests run against mocked authentication and a fake database layer, so the
default suite needs no database:

```bash
npm test
```

Database-backed integration tests are opt-in. They use the separate
`supportdesk_test` database and only run when `RUN_DB_TESTS=1` is set:

```bash
npm run db:test:migrate
RUN_DB_TESTS=1 npm run test:db
```

On PowerShell, set the flag first: `$env:RUN_DB_TESTS = "1"; npm run test:db`.

### End-to-end smoke check

With the app running (`npm run dev`) and the database seeded, one command walks
the real HTTP flow — registration, duplicate handling, sign-in, session contents,
wrong password, and sign-out:

```bash
npm run smoke:auth
```

## Production Docker image

Build the application image:

```bash
docker build -t supportdesk .
```

Run it against an already migrated PostgreSQL database:

```bash
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE" \
  -e AUTH_SECRET="replace-with-a-long-random-secret" \
  supportdesk
```

For the included local database, keep PostgreSQL running with
`docker compose up -d`, then migrate and seed it before starting the app.

## Deploying to Vercel

1. Import the GitHub repository in Vercel.
2. Add `DATABASE_URL` for a hosted PostgreSQL database.
3. Generate and add a strong `AUTH_SECRET` value.
4. Optionally set `AUTH_URL` to the public application URL.
5. Run `npm run db:deploy` against the hosted database.
6. Run `npm run db:seed` only if demo accounts and tickets are wanted.
7. Deploy the project.

## Roles and authorization

| Capability | Customer | Agent | Admin |
| --- | --- | --- | --- |
| Register / sign in / sign out | ✅ | ✅ | ✅ |
| Create a ticket | ✅ | — | — |
| View tickets | Own tickets | Assigned tickets | All tickets |
| Public replies | Own tickets | Assigned tickets | All tickets |
| Update status, priority, category, and tags | — | Assigned tickets | All tickets |
| Assign or reassign tickets | — | — | ✅ |
| Private notes and staff activity | — | Assigned tickets | All tickets |
| Manage roles, categories, tags, and SLA targets | — | — | ✅ |

Authorization is enforced in server-side guards, services, and route handlers.
Registration creates a `CUSTOMER`; an admin can promote registered users to
agents or admins. Role changes are reloaded from the database so permission
changes take effect immediately.

## License

MIT
