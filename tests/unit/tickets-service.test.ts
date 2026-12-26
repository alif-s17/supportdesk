import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => {
  const ticket = {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  };
  const user = { findUnique: vi.fn(), findMany: vi.fn() };
  const category = { findUnique: vi.fn() };
  const tag = { count: vi.fn() };
  const slaPolicy = { upsert: vi.fn() };
  const ticketEvent = { create: vi.fn() };
  const ticketTag = { deleteMany: vi.fn(), createMany: vi.fn() };
  const notification = { createMany: vi.fn() };
  const tx = {
    ticket,
    user,
    category,
    tag,
    slaPolicy,
    ticketEvent,
    ticketTag,
    notification,
  };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((operation: unknown) =>
        Array.isArray(operation)
          ? Promise.all(operation)
          : (operation as (client: typeof tx) => Promise<unknown>)(tx),
      ),
    },
  };
});

import {
  buildTicketWhere,
  createTicket,
  defaultTicketFilters,
  listTickets,
  ticketScopeFor,
  updateTicket,
} from "@/lib/services/tickets";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as {
  ticket: Record<string, Mock>;
  user: Record<string, Mock>;
  category: Record<string, Mock>;
  tag: Record<string, Mock>;
  slaPolicy: Record<string, Mock>;
  ticketEvent: Record<string, Mock>;
  ticketTag: Record<string, Mock>;
  notification: Record<string, Mock>;
  $transaction: Mock;
};

const customerUser = {
  id: "user_customer",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
};

const agentUser = {
  id: "user_agent",
  name: "Robin",
  email: "robin@example.com",
  role: "AGENT" as const,
};

const adminUser = {
  id: "user_admin",
  name: "Avery",
  email: "avery@example.com",
  role: "ADMIN" as const,
};

const row = {
  id: "ticket_1",
  subject: "Cannot reset my password",
  status: "OPEN" as const,
  priority: "MEDIUM" as const,
  createdAt: new Date("2026-01-01T10:00:00Z"),
  updatedAt: new Date("2026-01-01T10:00:00Z"),
  firstResponseDueAt: null,
  resolutionDueAt: null,
  firstResponseAt: null,
  customer: { id: "user_customer", name: "Casey", email: "casey@example.com" },
  assignedTo: null,
  category: null,
  tags: [],
  _count: { replies: 2 },
};

describe("ticketScopeFor", () => {
  it("scopes customers to their own tickets", () => {
    expect(ticketScopeFor(customerUser)).toEqual({ customerId: "user_customer" });
  });

  it("scopes agents to tickets assigned to them", () => {
    expect(ticketScopeFor(agentUser)).toEqual({ assignedToId: "user_agent" });
  });

  it("allows administrators to see the full queue", () => {
    expect(ticketScopeFor(adminUser)).toEqual({});
  });
});

describe("createTicket", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an open ticket with SLA dates and an audit event atomically", async () => {
    db.slaPolicy.upsert.mockResolvedValue({
      firstResponseHours: 4,
      resolutionHours: 48,
    });
    db.ticket.create.mockResolvedValue({ id: "ticket_1" });
    db.ticket.findUniqueOrThrow.mockResolvedValue(row);
    db.ticketEvent.create.mockResolvedValue({});

    const ticket = await createTicket("user_customer", {
      subject: "Cannot reset my password",
      description: "I have tried twice and no email arrives.",
      priority: "MEDIUM",
      categoryId: null,
      tagIds: [],
    });

    const args = db.ticket.create.mock.calls[0][0] as {
      data: {
        customerId: string;
        status: string;
        priority: string;
        firstResponseDueAt: Date;
        resolutionDueAt: Date;
      };
    };
    expect(args.data).toMatchObject({
      customerId: "user_customer",
      status: "OPEN",
      priority: "MEDIUM",
    });
    expect(args.data.resolutionDueAt.getTime() - args.data.firstResponseDueAt.getTime()).toBe(
      44 * 60 * 60 * 1000,
    );
    expect(db.ticketEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "CREATED", actorId: "user_customer" }),
      }),
    );
    expect(ticket.id).toBe("ticket_1");
  });
});

describe("listTickets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.ticket.findMany.mockResolvedValue([row]);
    db.ticket.count.mockResolvedValue(1);
  });

  it("filters a customer's list to their own tickets", async () => {
    const result = await listTickets(customerUser);
    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({
      customerId: "user_customer",
    });
    expect(result.tickets).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it("returns all tickets to admins", async () => {
    await listTickets(adminUser);
    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({});
  });

  it("scopes an agent queue to assigned tickets even with filters", async () => {
    await listTickets(agentUser, {
      status: "OPEN",
      page: 1,
      pageSize: 10,
    });
    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({
      AND: [{ assignedToId: "user_agent" }, { status: "OPEN" }],
    });
  });

  it("searches subjects, descriptions, and public replies", async () => {
    await listTickets(adminUser, {
      q: "password",
      page: 1,
      pageSize: 10,
    });
    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({
      OR: [
        { subject: { contains: "password", mode: "insensitive" } },
        { description: { contains: "password", mode: "insensitive" } },
        { replies: { some: { message: { contains: "password", mode: "insensitive" } } } },
      ],
    });
  });

  it("combines category, assignee, tag and date filters", async () => {
    await listTickets(adminUser, {
      categoryId: "category_1",
      assigneeId: "unassigned",
      tagId: "tag_1",
      from: "2026-01-01",
      to: "2026-01-31",
      page: 1,
      pageSize: 20,
    });
    expect(db.ticket.findMany.mock.calls[0][0].where).toMatchObject({
      AND: expect.arrayContaining([
        { categoryId: "category_1" },
        { assignedToId: null },
        { tags: { some: { tagId: "tag_1" } } },
      ]),
    });
  });

  it("uses stable ordering and requested pagination", async () => {
    db.ticket.count.mockResolvedValue(45);
    const result = await listTickets(adminUser, { page: 3, pageSize: 20 });
    expect(db.ticket.findMany.mock.calls[0][0]).toMatchObject({
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: 40,
      take: 20,
    });
    expect(result).toMatchObject({
      page: 3,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    });
  });

  it("reports at least one page when no results exist", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);
    const result = await listTickets(adminUser);
    expect(result).toMatchObject({ total: 0, totalPages: 1, tickets: [] });
  });
});

describe("buildTicketWhere", () => {
  it("adds no constraints for admin defaults", () => {
    expect(buildTicketWhere(adminUser, defaultTicketFilters)).toEqual({});
  });
});

describe("updateTicket", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.category.findUnique.mockResolvedValue({ id: "category_1" });
    db.tag.count.mockResolvedValue(1);
    db.ticket.update.mockResolvedValue({});
    db.ticket.findFirst
      .mockResolvedValueOnce({
        id: "ticket_1",
        subject: row.subject,
        status: "IN_PROGRESS",
        priority: "MEDIUM",
        assignedToId: null,
        categoryId: null,
        customerId: "user_customer",
        tags: [],
      })
      .mockResolvedValueOnce({
        ...row,
        status: "RESOLVED",
        replies: [],
      });
    db.ticketEvent.create.mockResolvedValue({});
    db.notification.createMany.mockResolvedValue({ count: 1 });
  });

  it("validates and records a status transition and notifies the customer", async () => {
    const ticket = await updateTicket(adminUser, "ticket_1", {
      status: "RESOLVED",
    });
    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: "ticket_1" },
      data: expect.objectContaining({ status: "RESOLVED", resolvedAt: expect.any(Date) }),
    });
    expect(db.ticketEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "STATUS_CHANGED" }),
      }),
    );
    expect(db.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ userId: "user_customer", type: "STATUS_CHANGED" })],
    });
    expect(ticket.id).toBe("ticket_1");
  });

  it("rejects a status transition that skips required workflow steps", async () => {
    db.ticket.findFirst.mockReset();
    db.ticket.findFirst.mockResolvedValueOnce({
      id: "ticket_1",
      subject: row.subject,
      status: "OPEN",
      priority: "MEDIUM",
      assignedToId: null,
      categoryId: null,
      customerId: "user_customer",
      tags: [],
    });

    await expect(
      updateTicket(adminUser, "ticket_1", { status: "RESOLVED" }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("does not allow an agent to reassign tickets", async () => {
    await expect(
      updateTicket(agentUser, "ticket_1", { assignedToId: "another_agent" }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });
});
