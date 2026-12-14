import "dotenv/config";

import { spawnSync } from "node:child_process";

// Applies Prisma migrations to the dedicated test database (DATABASE_URL_TEST).
// Prisma CLI commands always read DATABASE_URL, so this script swaps it out for
// a single `prisma migrate deploy` run.
const testDatabaseUrl = process.env.DATABASE_URL_TEST;

if (!testDatabaseUrl) {
  console.error(
    "DATABASE_URL_TEST is not set. Add it to .env (see .env.example).",
  );
  process.exit(1);
}

const isWindows = process.platform === "win32";
const result = spawnSync(
  "npx",
  ["--no-install", "prisma", "migrate", "deploy"],
  {
    stdio: "inherit",
    // Windows needs a shell to resolve the npx shim.
    shell: isWindows,
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  },
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
