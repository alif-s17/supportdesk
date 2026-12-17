# SupportDesk

A lightweight customer support ticket system. Customers submit support requests
and track their progress; support agents triage the queue, reply, and keep every
ticket moving.

This project is built in small, reviewed feature increments — each one shipped
with tests and its own commit.

## Tech stack

| Layer | Technology |
| --- | --- |
| Language | TypeScript |
| Frontend | Next.js (App Router) + Tailwind CSS |
| Backend | Next.js Route Handlers |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Auth.js |
| Validation | Zod |
| Testing | Vitest |
| Containerization | Docker |
| Deploy | Vercel + managed PostgreSQL |

## Status

| Feature | State |
| --- | --- |
| Project scaffold, lint, typecheck, tests, CI | ✅ Done |
| Database schema, migrations, seed data | ✅ Done |
| Registration, sign-in, roles | ✅ Done |
| Ticket creation and scoped list | ✅ Done |
| Ticket details and replies | ✅ Done |
| Status and priority management | ✅ Done |
| Search and filters | ✅ Done |
| Customer and staff interfaces | ✅ Done |
| Production Docker image | ✅ Done |
| CI and deployment docs | ✅ Done |

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) for the full product
definition, data model, and API design.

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

The seed script creates two demo accounts (both configurable in `.env`):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@supportdesk.test` | `Admin123!` |
| Customer | `customer@supportdesk.test` | `Customer123!` |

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

## Project structure

```
src/app/          Routes: pages and route handlers
src/lib/          Server logic: auth, database client, validation, services
src/components/   Shared UI components
tests/            Unit and route-handler tests
prisma/           Schema, migrations, and seed script
docs/             Product and design documentation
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

| Capability | Customer | Admin |
| --- | --- | --- |
| Register / sign in / sign out | ✅ | ✅ |
| Create a ticket | ✅ | — |
| See their own tickets | ✅ | ✅ (all) |
| Reply to a ticket | ✅ own | ✅ all |
| Change status, priority, assignment | ❌ | ✅ |

Authorization is enforced on the server in every route handler. Registration
always creates a `CUSTOMER`; the seeded admin account is the only way to get
staff access in Version 1.

## Notes for Windows contributors

This machine's sandbox grants write access only inside the project workspace, so
point npm's cache at a workspace folder before installing:

```powershell
$env:npm_config_cache = 'E:\Obv-Projects\.npm-cache'
npm install
```

`next build` spawns a helper process, which the same sandbox blocks. Run
`npm run build` outside the sandbox (or rely on CI) if you hit `spawn EPERM`.

## License

MIT
