import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  },
}));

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
  ticket: {
    create: Mock;
    findMany: Mock;
    findFirst: Mock;
    findUnique: Mock;
    update: Mock;
    count: Mock;
  };
  user: { findUnique: Mock };
  $transaction: Mock;
};

const customerUser = {
  id: "user_customer",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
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
  customer: { id: "user_customer", name: "Casey", email: "casey@example.com" },
  _count: { replies: 2 },
};

describe("ticketScopeFor", () => {
  it("scopes customers to their own tickets", () => {
    expect(ticketScopeFor(customerUser)).toEqual({ customerId: "user_customer" });
  });

  it("does not scope staff", () => {
    expect(ticketScopeFor(adminUser)).toEqual({});
  });
});

describe("createTicket", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("always stores an OPEN ticket owned by the caller and a reply count", async () => {
    db.ticket.create.mockResolvedValue(row);

    const ticket = await createTicket("user_customer", {
      subject: "Cannot reset my password",
      description: "I have tried twice and no email arrives.",
      priority: "MEDIUM",
    });

    const args = db.ticket.create.mock.calls[0][0] as {
      data: { customerId: string; status: string; priority: string };
    };
    expect(args.data.customerId).toBe("user_customer");
    expect(args.data.status).toBe("OPEN");
    expect(args.data.priority).toBe("MEDIUM");
    expect(ticket).toMatchObject({ id: "ticket_1", replyCount: 2 });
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

    const args = db.ticket.findMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(args.where).toEqual({ customerId: "user_customer" });
    expect(result.tickets).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it("returns every ticket to staff", async () => {
    await listTickets(adminUser);

    const args = db.ticket.findMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(args.where).toEqual({});
  });

  it("orders newest tickets first", async () => {
    await listTickets(adminUser);

    expect(db.ticket.findMany.mock.calls[0][0]).toMatchObject({
      orderBy: { createdAt: "desc" },
    });
  });

  it("applies status, priority, and a case-insensitive subject search", async () => {
    await listTickets(adminUser, {
      status: "OPEN",
      priority: "HIGH",
      q: "password",
      page: 1,
      pageSize: 10,
    });

    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({
      status: "OPEN",
      priority: "HIGH",
      subject: { contains: "password", mode: "insensitive" },
    });
  });

  it("combines the caller's scope with the filters", async () => {
    await listTickets(customerUser, {
      status: "RESOLVED",
      page: 1,
      pageSize: 10,
    });

    expect(db.ticket.findMany.mock.calls[0][0].where).toEqual({
      customerId: "user_customer",
      status: "RESOLVED",
    });
  });

  it("pages through results", async () => {
    db.ticket.count.mockResolvedValue(45);

    const result = await listTickets(adminUser, {
      page: 3,
      pageSize: 20,
    });

    expect(db.ticket.findMany.mock.calls[0][0]).toMatchObject({
      skip: 40,
      take: 20,
    });
    expect(result).toMatchObject({ page: 3, pageSize: 20, total: 45, totalPages: 3 });
  });

  it("reports at least one page when there are no results", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    const result = await listTickets(adminUser);

    expect(result).toMatchObject({ total: 0, totalPages: 1, tickets: [] });
  });

  it("counts with the same filters as the page", async () => {
    await listTickets(adminUser, {
      status: "OPEN",
      page: 1,
      pageSize: 5,
    });

    expect(db.ticket.count.mock.calls[0][0]).toMatchObject({
      where: { status: "OPEN" },
    });
  });
});

describe("buildTicketWhere", () => {
  it("adds no constraints for the defaults", () => {
    expect(buildTicketWhere(adminUser, defaultTicketFilters)).toEqual({});
  });
});

const detailRow = {
  ...row,
  description: "I have tried twice and no email arrives.",
  assignedTo: null,
  replies: [],
};

describe("updateTicket", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.ticket.findUnique.mockResolvedValue({ id: "ticket_1" });
    db.ticket.update.mockResolvedValue(row);
    db.ticket.findFirst.mockResolvedValue(detailRow);
  });

  it("updates status and priority for staff", async () => {
    const ticket = await updateTicket(adminUser, "ticket_1", {
      status: "RESOLVED",
      priority: "LOW",
    });

    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: "ticket_1" },
      data: { status: "RESOLVED", priority: "LOW" },
    });
    expect(ticket.id).toBe("ticket_1");
  });

  it("only writes the fields that were sent", async () => {
    await updateTicket(adminUser, "ticket_1", { priority: "HIGH" });

    expect(db.ticket.update.mock.calls[0][0]).toEqual({
      where: { id: "ticket_1" },
      data: { priority: "HIGH" },
    });
  });

  it("refuses to assign a ticket to a customer", async () => {
    db.user.findUnique.mockResolvedValue({ role: "CUSTOMER" });

    const error = await updateTicket(adminUser, "ticket_1", {
      assignedToId: "user_customer",
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("refuses to assign a ticket to an unknown user", async () => {
    db.user.findUnique.mockResolvedValue(null);

    await expect(
      updateTicket(adminUser, "ticket_1", { assignedToId: "ghost" }),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("allows assigning to a support agent", async () => {
    db.user.findUnique.mockResolvedValue({ role: "ADMIN" });

    await updateTicket(adminUser, "ticket_1", { assignedToId: "user_admin" });

    expect(db.ticket.update.mock.calls[0][0].data).toEqual({
      assignedToId: "user_admin",
    });
  });

  it("404s for an unknown ticket", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    await expect(
      updateTicket(adminUser, "missing", { status: "CLOSED" }),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });
});
