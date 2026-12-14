import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import {
  createTicket,
  listTickets,
  ticketScopeFor,
} from "@/lib/services/tickets";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as {
  ticket: { create: Mock; findMany: Mock };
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
  });

  it("filters a customer's list to their own tickets", async () => {
    const tickets = await listTickets(customerUser);

    const args = db.ticket.findMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(args.where).toEqual({ customerId: "user_customer" });
    expect(tickets).toHaveLength(1);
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
});
