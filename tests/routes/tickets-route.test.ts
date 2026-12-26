import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/guards", () => ({
  requireUser: vi.fn(),
}));

vi.mock("@/lib/services/tickets", () => ({
  createTicket: vi.fn(),
  listTickets: vi.fn(),
}));

import { GET, POST } from "@/app/api/tickets/route";
import { apiErrors } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { createTicket, listTickets } from "@/lib/services/tickets";

const requireUserMock = requireUser as unknown as ReturnType<typeof vi.fn>;
const createTicketMock = createTicket as unknown as ReturnType<typeof vi.fn>;
const listTicketsMock = listTickets as unknown as ReturnType<typeof vi.fn>;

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

const ticket = {
  id: "ticket_1",
  subject: "Cannot reset my password",
  status: "OPEN",
  priority: "MEDIUM",
  createdAt: new Date(),
  updatedAt: new Date(),
  customer: { id: "user_customer", name: "Casey", email: "casey@example.com" },
  replyCount: 0,
};

// Response.json serialises dates, so compare against the JSON shape.
const serialisedTicket = JSON.parse(JSON.stringify(ticket)) as typeof ticket;

function postRequest(body: unknown): Request {
  return new Request("http://localhost/api/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = {
  subject: "Cannot reset my password",
  description: "I have tried twice and no email arrives.",
  priority: "HIGH",
};

describe("GET /api/tickets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    requireUserMock.mockRejectedValue(apiErrors.unauthenticated());

    const response = await GET(new Request("http://localhost/api/tickets"));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "UNAUTHENTICATED" },
    });
    expect(listTicketsMock).not.toHaveBeenCalled();
  });

  it("returns the tickets visible to the caller", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    listTicketsMock.mockResolvedValue({
      tickets: [ticket],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    const response = await GET(new Request("http://localhost/api/tickets"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      tickets: [serialisedTicket],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });
    expect(listTicketsMock).toHaveBeenCalledWith(
      customerUser,
      expect.objectContaining({ page: 1, pageSize: 20 }),
    );
  });

  it("passes validated filters to the service", async () => {
    requireUserMock.mockResolvedValue(adminUser);
    listTicketsMock.mockResolvedValue({
      tickets: [],
      page: 2,
      pageSize: 5,
      total: 0,
      totalPages: 1,
    });

    const response = await GET(
      new Request(
        "http://localhost/api/tickets?status=OPEN&priority=HIGH&q=reset&page=2&pageSize=5",
      ),
    );

    expect(response.status).toBe(200);
    expect(listTicketsMock).toHaveBeenCalledWith(adminUser, {
      status: "OPEN",
      priority: "HIGH",
      q: "reset",
      page: 2,
      pageSize: 5,
    });
  });

  it("ignores blank filters", async () => {
    requireUserMock.mockResolvedValue(adminUser);
    listTicketsMock.mockResolvedValue({
      tickets: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 1,
    });

    await GET(new Request("http://localhost/api/tickets?status=&q=%20"));

    expect(listTicketsMock).toHaveBeenCalledWith(adminUser, {
      page: 1,
      pageSize: 20,
    });
  });

  it.each([
    ["unknown status", "status=NOPE"],
    ["unknown priority", "priority=URGENT"],
    ["page below 1", "page=0"],
    ["non-numeric page", "page=abc"],
    ["page size above the cap", "pageSize=500"],
  ])("rejects %s with 400", async (_label, query) => {
    requireUserMock.mockResolvedValue(adminUser);

    const response = await GET(
      new Request(`http://localhost/api/tickets?${query}`),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
    expect(listTicketsMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/tickets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    requireUserMock.mockRejectedValue(apiErrors.unauthenticated());

    const response = await POST(postRequest(validBody));

    expect(response.status).toBe(401);
    expect(createTicketMock).not.toHaveBeenCalled();
  });

  it("creates a ticket owned by the signed-in customer", async () => {
    requireUserMock.mockResolvedValue(customerUser);
    createTicketMock.mockResolvedValue(ticket);

    const response = await POST(postRequest(validBody));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ ticket: serialisedTicket });
    expect(createTicketMock).toHaveBeenCalledWith(
      "user_customer",
      { ...validBody, tagIds: [] },
    );
  });

  it("forbids staff from opening tickets", async () => {
    requireUserMock.mockResolvedValue(adminUser);

    const response = await POST(postRequest(validBody));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    expect(createTicketMock).not.toHaveBeenCalled();
  });

  it("rejects invalid input with 400 and details", async () => {
    requireUserMock.mockResolvedValue(customerUser);

    const response = await POST(
      postRequest({ ...validBody, description: "short" }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "description" }),
      ]),
    );
    expect(createTicketMock).not.toHaveBeenCalled();
  });

  it("ignores a customerId supplied by the client", async () => {
    requireUserMock.mockResolvedValue(customerUser);

    const response = await POST(
      postRequest({ ...validBody, customerId: "someone-else" }),
    );

    expect(response.status).toBe(400);
    expect(createTicketMock).not.toHaveBeenCalled();
  });
});
