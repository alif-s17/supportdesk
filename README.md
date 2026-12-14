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
| Registration, sign-in, roles | 🚧 Next |
| Ticket creation and scoped list | ⬜ Planned |
| Ticket details and replies | ⬜ Planned |
| Status and priority management | ⬜ Planned |
| Search and filters | ⬜ Planned |
| Customer and staff interfaces | ⬜ Planned |
| Production Docker image and deployment docs | ⬜ Planned |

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
