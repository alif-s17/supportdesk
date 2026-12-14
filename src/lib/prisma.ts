import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client";

/**
 * Prisma 7 talks to PostgreSQL through a driver adapter, so the client is
 * constructed with the connection string instead of reading it from the schema.
 */
function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and start PostgreSQL with `docker compose up -d`.",
    );
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

// Reuse the client across hot reloads in development instead of opening a new
// pool on every file change.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
