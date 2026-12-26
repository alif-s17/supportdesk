import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => {
  const ticket = { findFirst: vi.fn(), update: vi.fn() };
  const ticketNote = { findMany: vi.fn(), create: vi.fn() };
  const ticketEvent = { create: vi.fn() };
  const tx = { ticket, ticketNote, ticketEvent };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((operation: (client: typeof tx) => Promise<unknown>) =>
        operation(tx),
      ),
    },
  };
});

import { listTicketNotes } from "@/lib/services/ticket-notes";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as {
  ticket: { findFirst: Mock };
  ticketNote: { findMany: Mock };
};

const customer = {
  id: "customer_1",
  name: "Customer",
  email: "customer@example.com",
  role: "CUSTOMER" as const,
};

const agent = {
  id: "agent_1",
  name: "Agent",
  email: "agent@example.com",
  role: "AGENT" as const,
};

describe("private ticket notes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forbids customers before querying private note records", async () => {
    await expect(listTicketNotes(customer, "ticket_1")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
    expect(db.ticketNote.findMany).not.toHaveBeenCalled();
  });

  it("keeps agent note reads scoped to tickets assigned to that agent", async () => {
    db.ticket.findFirst.mockResolvedValue({ id: "ticket_1" });
    db.ticketNote.findMany.mockResolvedValue([]);

    await listTicketNotes(agent, "ticket_1");

    expect(db.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ticket_1", assignedToId: "agent_1" },
      }),
    );
    expect(db.ticketNote.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ticketId: "ticket_1", ticket: { assignedToId: "agent_1" } },
      }),
    );
  });

  it("returns not-found for an agent who is not assigned the ticket", async () => {
    db.ticket.findFirst.mockResolvedValue(null);

    await expect(listTicketNotes(agent, "ticket_2")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    expect(db.ticketNote.findMany).not.toHaveBeenCalled();
  });
});
