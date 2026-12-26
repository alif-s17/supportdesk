import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: {
      findFirst: vi.fn(),
    },
  },
}));

import { ApiError } from "@/lib/errors";
import { getTicketDetail } from "@/lib/services/tickets";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as { ticket: { findFirst: Mock } };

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

const detailRow = {
  id: "ticket_1",
  subject: "Cannot reset my password",
  description: "I have tried twice and no email arrives.",
  status: "IN_PROGRESS" as const,
  priority: "HIGH" as const,
  createdAt: new Date("2026-01-01T10:00:00Z"),
  updatedAt: new Date("2026-01-02T10:00:00Z"),
  firstResponseDueAt: null,
  resolutionDueAt: null,
  firstResponseAt: null,
  customer: { id: "user_customer", name: "Casey", email: "casey@example.com" },
  assignedTo: null,
  category: null,
  tags: [],
  _count: { replies: 1 },
  replies: [
    {
      id: "reply_1",
      message: "Could you confirm the email address?",
      createdAt: new Date("2026-01-01T11:00:00Z"),
      author: {
        id: "user_admin",
        name: "Avery",
        email: "avery@example.com",
        role: "ADMIN" as const,
      },
    },
  ],
};

describe("getTicketDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scopes the lookup to the customer's own tickets", async () => {
    db.ticket.findFirst.mockResolvedValue(detailRow);

    const ticket = await getTicketDetail(customerUser, "ticket_1");

    expect(db.ticket.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: "ticket_1", customerId: "user_customer" },
    });
    expect(ticket.replies).toHaveLength(1);
    expect(ticket.replies[0].author.role).toBe("ADMIN");
    expect(ticket.description).toContain("no email arrives");
  });

  it("does not scope staff lookups", async () => {
    db.ticket.findFirst.mockResolvedValue(detailRow);

    await getTicketDetail(adminUser, "ticket_1");

    expect(db.ticket.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: "ticket_1" },
    });
    expect(db.ticket.findFirst.mock.calls[0][0].where).not.toHaveProperty(
      "customerId",
    );
  });

  it("returns 404 for a ticket outside the customer's scope", async () => {
    db.ticket.findFirst.mockResolvedValue(null);

    const error = await getTicketDetail(customerUser, "someone_elses").catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});
