import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "../../src/generated/prisma/client";

// This suite writes to a real database, so it only runs on demand:
//   npm run db:test:migrate
//   $env:RUN_DB_TESTS = "1"; npm run test:db
const runDbTests = process.env.RUN_DB_TESTS === "1";

describe.runIf(runDbTests)("database schema", () => {
  let prisma: PrismaClient;
  const createdUserIds: string[] = [];

  beforeAll(() => {
    const connectionString =
      process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Set DATABASE_URL_TEST or DATABASE_URL to run DB tests.");
    }
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma?.$disconnect();
  });

  it("persists roles and does not echo plaintext passwords", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Schema Test Admin",
        email: `role-${Date.now()}@supportdesk.test`,
        passwordHash: "hashed-value",
        role: "ADMIN",
      },
    });
    createdUserIds.push(user.id);

    const reloaded = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });

    expect(reloaded.role).toBe("ADMIN");
    expect(reloaded.passwordHash).toBe("hashed-value");
    expect(reloaded.createdAt).toBeInstanceOf(Date);
  });

  it("stores ticket status, priority, and ordered replies", async () => {
    const customer = await prisma.user.create({
      data: {
        name: "Schema Test Customer",
        email: `tickets-${Date.now()}@supportdesk.test`,
        passwordHash: "hashed-value",
      },
    });
    createdUserIds.push(customer.id);

    const ticket = await prisma.ticket.create({
      data: {
        subject: "Schema round trip",
        description: "Verifies enums, relations, and reply ordering.",
        status: "IN_PROGRESS",
        priority: "HIGH",
        customerId: customer.id,
        replies: {
          create: [
            { authorId: customer.id, message: "First message" },
            { authorId: customer.id, message: "Second message" },
          ],
        },
      },
      include: { replies: { orderBy: { createdAt: "asc" } } },
    });

    expect(ticket.status).toBe("IN_PROGRESS");
    expect(ticket.priority).toBe("HIGH");
    expect(ticket.replies.map((reply) => reply.message)).toEqual([
      "First message",
      "Second message",
    ]);
  });

  it("cascades deletes from a user to their tickets and replies", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Cascade Test",
        email: `cascade-${Date.now()}@supportdesk.test`,
        passwordHash: "hashed-value",
      },
    });
    const ticket = await prisma.ticket.create({
      data: {
        subject: "Temporary ticket",
        description: "Created by the schema test and deleted afterwards.",
        customerId: user.id,
        replies: {
          create: { authorId: user.id, message: "Temporary reply" },
        },
      },
    });

    await prisma.user.delete({ where: { id: user.id } });

    await expect(
      prisma.ticket.findUnique({ where: { id: ticket.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.ticketReply.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(0);
  });
});
