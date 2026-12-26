import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => {
  const ticket = { findFirst: vi.fn(), update: vi.fn() };
  const ticketReply = { create: vi.fn(), findMany: vi.fn() };
  const ticketEvent = { create: vi.fn() };
  const notification = { createMany: vi.fn() };
  const user = { findMany: vi.fn() };
  const tx = { ticket, ticketReply, ticketEvent, notification, user };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((operation: (client: typeof tx) => Promise<unknown>) =>
        operation(tx),
      ),
    },
  };
});

import { addReply, listReplies } from "@/lib/services/replies";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as {
  ticket: { findFirst: Mock; update: Mock };
  ticketReply: { create: Mock; findMany: Mock };
  ticketEvent: { create: Mock };
  notification: { createMany: Mock };
  user: { findMany: Mock };
};

const customerUser = {
  id: "user_customer",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
};

const replyRow = {
  id: "reply_2",
  message: "Any update on this?",
  createdAt: new Date("2026-01-02T09:00:00Z"),
  author: {
    id: "user_customer",
    name: "Casey",
    email: "casey@example.com",
    role: "CUSTOMER" as const,
  },
};

describe("addReply", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.ticket.update.mockResolvedValue({ id: "ticket_1" });
    db.ticket.findFirst.mockResolvedValue({
      id: "ticket_1",
      subject: "Cannot reset password",
      customerId: "user_customer",
      assignedToId: null,
      firstResponseAt: null,
    });
    db.ticketEvent.create.mockResolvedValue({});
    db.notification.createMany.mockResolvedValue({ count: 1 });
    db.user.findMany.mockResolvedValue([{ id: "user_agent" }]);
  });

  it("stores the reply under the signed-in author and bumps the ticket", async () => {
    db.ticketReply.create.mockResolvedValue(replyRow);

    const reply = await addReply(customerUser, "ticket_1", "Any update on this?");

    expect(db.ticketReply.create.mock.calls[0][0]).toMatchObject({
      data: {
        ticketId: "ticket_1",
        authorId: "user_customer",
        message: "Any update on this?",
      },
    });
    expect(db.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "ticket_1" } }),
    );
    expect(reply.id).toBe("reply_2");
  });

  it("refuses to write to a ticket the customer cannot see", async () => {
    db.ticket.findFirst.mockResolvedValue(null);

    await expect(
      addReply(customerUser, "someone_elses", "Sneaky reply"),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    expect(db.ticketReply.create).not.toHaveBeenCalled();
    expect(db.ticket.update).not.toHaveBeenCalled();
  });
});

describe("listReplies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns replies in chronological order", async () => {
    db.ticket.findFirst.mockResolvedValue({ id: "ticket_1" });
    db.ticketReply.findMany.mockResolvedValue([replyRow]);

    const replies = await listReplies(customerUser, "ticket_1");

    expect(db.ticketReply.findMany.mock.calls[0][0]).toMatchObject({
      where: { ticketId: "ticket_1" },
      orderBy: { createdAt: "asc" },
    });
    expect(replies).toHaveLength(1);
  });

  it("404s for a ticket outside the caller's scope", async () => {
    db.ticket.findFirst.mockResolvedValue(null);

    await expect(
      listReplies(customerUser, "someone_elses"),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.ticketReply.findMany).not.toHaveBeenCalled();
  });
});
