import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/guards", () => ({
  requireUser: vi.fn(),
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/services/tickets", () => ({
  getTicketDetail: vi.fn(),
  updateTicket: vi.fn(),
}));

vi.mock("@/lib/services/replies", () => ({
  addReply: vi.fn(),
  listReplies: vi.fn(),
}));

import { GET as getTicket, PATCH as patchTicket } from "@/app/api/tickets/[id]/route";
import {
  GET as getReplies,
  POST as postReply,
} from "@/app/api/tickets/[id]/replies/route";
import { apiErrors } from "@/lib/errors";
import { requireAdmin, requireUser } from "@/lib/guards";
import { addReply, listReplies } from "@/lib/services/replies";
import { getTicketDetail, updateTicket } from "@/lib/services/tickets";

const requireUserMock = requireUser as unknown as ReturnType<typeof vi.fn>;
const requireAdminMock = requireAdmin as unknown as ReturnType<typeof vi.fn>;
const getTicketDetailMock = getTicketDetail as unknown as ReturnType<
  typeof vi.fn
>;
const updateTicketMock = updateTicket as unknown as ReturnType<typeof vi.fn>;
const addReplyMock = addReply as unknown as ReturnType<typeof vi.fn>;
const listRepliesMock = listReplies as unknown as ReturnType<typeof vi.fn>;

const customerUser = {
  id: "user_customer",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
};

const ticket = {
  id: "ticket_1",
  subject: "Cannot reset my password",
  status: "OPEN",
  priority: "MEDIUM",
  createdAt: new Date(),
  updatedAt: new Date(),
  customer: { id: "user_customer", name: "Casey", email: "casey@example.com" },
  replyCount: 0,
  description: "I have tried twice and no email arrives.",
  assignedTo: null,
  replies: [],
};

const reply = {
  id: "reply_1",
  message: "Thanks, looking into it.",
  createdAt: new Date(),
  author: {
    id: "user_admin",
    name: "Avery",
    email: "avery@example.com",
    role: "ADMIN",
  },
};

const context = { params: Promise.resolve({ id: "ticket_1" }) };

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/tickets/ticket_1/replies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/tickets/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    requireUserMock.mockRejectedValue(apiErrors.unauthenticated());

    const response = await getTicket(new Request("http://localhost"), context);

    expect(response.status).toBe(401);
  });

  it("returns the ticket to its owner", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    getTicketDetailMock.mockResolvedValue(ticket);

    const response = await getTicket(new Request("http://localhost"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ticket: JSON.parse(JSON.stringify(ticket)),
    });
    expect(getTicketDetailMock).toHaveBeenCalledWith(customerUser, "ticket_1");
  });

  it("returns 404 when the ticket is out of scope", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    getTicketDetailMock.mockRejectedValue(apiErrors.notFound());

    const response = await getTicket(new Request("http://localhost"), context);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });
});

describe("GET /api/tickets/:id/replies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the thread", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    listRepliesMock.mockResolvedValue([reply]);

    const response = await getReplies(new Request("http://localhost"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      replies: [JSON.parse(JSON.stringify(reply))],
    });
  });

  it("404s for a ticket outside scope", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    listRepliesMock.mockRejectedValue(apiErrors.notFound());

    const response = await getReplies(new Request("http://localhost"), context);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/tickets/:id/replies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    requireUserMock.mockRejectedValue(apiErrors.unauthenticated());

    const response = await postReply(jsonRequest({ message: "Hi" }), context);

    expect(response.status).toBe(401);
    expect(addReplyMock).not.toHaveBeenCalled();
  });

  it("adds a reply", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    addReplyMock.mockResolvedValue(reply);

    const response = await postReply(
      jsonRequest({ message: "Thanks, looking into it." }),
      context,
    );

    expect(response.status).toBe(201);
    expect(addReplyMock).toHaveBeenCalledWith(
      customerUser,
      "ticket_1",
      "Thanks, looking into it.",
    );
  });

  it("rejects an empty message", async () => {
    requireUserMock.mockResolvedValue(customerUser);

    const response = await postReply(jsonRequest({ message: "   " }), context);

    expect(response.status).toBe(400);
    expect(addReplyMock).not.toHaveBeenCalled();
  });

  it("rejects extra fields such as a forged author", async () => {
    requireUserMock.mockResolvedValue(customerUser);

    const response = await postReply(
      jsonRequest({ message: "Hello", authorId: "user_admin" }),
      context,
    );

    expect(response.status).toBe(400);
    expect(addReplyMock).not.toHaveBeenCalled();
  });

  it("404s when the ticket is not visible", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    addReplyMock.mockRejectedValue(apiErrors.notFound());

    const response = await postReply(jsonRequest({ message: "Hi" }), context);

    expect(response.status).toBe(404);
  });
});

const adminUser = {
  id: "user_admin",
  name: "Avery",
  email: "avery@example.com",
  role: "ADMIN" as const,
};

function patchRequest(body: unknown): Request {
  return new Request("http://localhost/api/tickets/ticket_1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/tickets/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    requireAdminMock.mockRejectedValue(apiErrors.unauthenticated());

    const response = await patchTicket(
      patchRequest({ status: "RESOLVED" }),
      context,
    );

    expect(response.status).toBe(401);
    expect(updateTicketMock).not.toHaveBeenCalled();
  });

  it("forbids customers", async () => {
    requireAdminMock.mockRejectedValue(apiErrors.forbidden());

    const response = await patchTicket(
      patchRequest({ status: "RESOLVED" }),
      context,
    );

    expect(response.status).toBe(403);
    expect(updateTicketMock).not.toHaveBeenCalled();
  });

  it("rejects an empty body", async () => {
    requireAdminMock.mockResolvedValue(adminUser);

    const response = await patchTicket(patchRequest({}), context);

    expect(response.status).toBe(400);
    expect(updateTicketMock).not.toHaveBeenCalled();
  });

  it("rejects an unknown status", async () => {
    requireAdminMock.mockResolvedValue(adminUser);

    const response = await patchTicket(patchRequest({ status: "NOPE" }), context);

    expect(response.status).toBe(400);
    expect(updateTicketMock).not.toHaveBeenCalled();
  });

  it("rejects attempts to change the owner", async () => {
    requireAdminMock.mockResolvedValue(adminUser);

    const response = await patchTicket(
      patchRequest({ customerId: "user_customer" }),
      context,
    );

    expect(response.status).toBe(400);
    expect(updateTicketMock).not.toHaveBeenCalled();
  });

  it("updates the ticket for staff", async () => {
    requireAdminMock.mockResolvedValue(adminUser);
    updateTicketMock.mockResolvedValue({ ...ticket, status: "RESOLVED" });

    const response = await patchTicket(
      patchRequest({ status: "RESOLVED", priority: "LOW" }),
      context,
    );

    expect(response.status).toBe(200);
    expect(updateTicketMock).toHaveBeenCalledWith(adminUser, "ticket_1", {
      status: "RESOLVED",
      priority: "LOW",
    });
  });

  it("404s for an unknown ticket", async () => {
    requireAdminMock.mockResolvedValue(adminUser);
    updateTicketMock.mockRejectedValue(apiErrors.notFound());

    const response = await patchTicket(patchRequest({ status: "CLOSED" }), context);

    expect(response.status).toBe(404);
  });
});
