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
  const createdCategoryIds: string[] = [];
  const createdTagIds: string[] = [];
  const createdAiExecutionIds: string[] = [];

  beforeAll(() => {
    const connectionString =
      process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Set DATABASE_URL_TEST or DATABASE_URL to run DB tests.");
    }
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  });

  afterAll(async () => {
    if (createdAiExecutionIds.length > 0) {
      await prisma.aiExecution.deleteMany({
        where: { id: { in: createdAiExecutionIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    if (createdTagIds.length > 0) {
      await prisma.tag.deleteMany({ where: { id: { in: createdTagIds } } });
    }
    await prisma?.$disconnect();
  });

  it("persists roles and does not echo plaintext passwords", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Schema Test Admin",
        email: `role-${Date.now()}@supportdesk.test`,
        passwordHash: "hashed-value",
        role: "AGENT",
      },
    });
    createdUserIds.push(user.id);

    const reloaded = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });

    expect(reloaded.role).toBe("AGENT");
    expect(reloaded.passwordHash).toBe("hashed-value");
    expect(reloaded.createdAt).toBeInstanceOf(Date);
  });

  it("records AI execution metadata without requiring prompt or output storage", async () => {
    const user = await prisma.user.create({
      data: {
        name: "AI Schema Test",
        email: `ai-execution-${Date.now()}@supportdesk.test`,
        passwordHash: "hashed-value",
        role: "ADMIN",
      },
    });
    createdUserIds.push(user.id);

    const execution = await prisma.aiExecution.create({
      data: {
        actorId: user.id,
        provider: "mock",
        model: "supportdesk-deterministic-mock",
        workflow: "provider-smoke-test",
        promptVersion: "1",
        status: "SUCCEEDED",
        inputTokens: 10,
        outputTokens: 5,
        durationMs: 42,
        completedAt: new Date(),
      },
    });
    createdAiExecutionIds.push(execution.id);

    expect(execution.status).toBe("SUCCEEDED");
    expect(execution.actorId).toBe(user.id);
    expect(execution.inputTokens).toBe(10);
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
    const category = await prisma.category.create({
      data: { name: `Schema ${Date.now()}` },
    });
    createdCategoryIds.push(category.id);
    const tag = await prisma.tag.create({
      data: { name: `integration-${Date.now()}` },
    });
    createdTagIds.push(tag.id);
    await prisma.slaPolicy.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
    });

    const ticket = await prisma.ticket.create({
      data: {
        subject: "Schema round trip",
        description: "Verifies enums, relations, and reply ordering.",
        status: "IN_PROGRESS",
        priority: "HIGH",
        customerId: customer.id,
        categoryId: category.id,
        replies: {
          create: [
            { authorId: customer.id, message: "First message" },
            { authorId: customer.id, message: "Second message" },
          ],
        },
        tags: { create: { tag: { connect: { id: tag.id } } } },
        notes: {
          create: {
            authorId: customer.id,
            message: "Private note schema round trip.",
          },
        },
        events: {
          create: {
            actorId: customer.id,
            type: "CREATED",
            details: { source: "integration-test" },
          },
        },
      },
      include: {
        replies: { orderBy: { createdAt: "asc" } },
        category: true,
        tags: { include: { tag: true } },
        notes: true,
        events: true,
      },
    });

    expect(ticket.status).toBe("IN_PROGRESS");
    expect(ticket.priority).toBe("HIGH");
    expect(ticket.replies.map((reply) => reply.message)).toEqual([
      "First message",
      "Second message",
    ]);
    expect(ticket.category?.id).toBe(category.id);
    expect(ticket.tags[0]?.tag.id).toBe(tag.id);
    expect(ticket.notes[0]?.message).toContain("Private note");
    expect(ticket.events[0]?.type).toBe("CREATED");

    const notification = await prisma.notification.create({
      data: {
        userId: customer.id,
        ticketId: ticket.id,
        type: "NEW_REPLY",
        message: "There is a new reply.",
      },
    });
    expect(notification.readAt).toBeNull();
    expect(notification.createdAt).toBeInstanceOf(Date);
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
