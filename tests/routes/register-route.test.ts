import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/users", () => ({
  registerCustomer: vi.fn(),
}));

import { POST } from "@/app/api/auth/register/route";
import { registerCustomer } from "@/lib/services/users";

const registerCustomerMock = registerCustomer as unknown as ReturnType<
  typeof vi.fn
>;

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const validBody = {
  name: "Casey Customer",
  email: "casey@example.com",
  password: "Passw0rd!",
};

describe("POST /api/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a customer and returns 201 with the public user", async () => {
    registerCustomerMock.mockResolvedValue({
      id: "user_1",
      name: "Casey Customer",
      email: "casey@example.com",
      role: "CUSTOMER",
    });

    const response = await POST(jsonRequest(validBody));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      user: {
        id: "user_1",
        name: "Casey Customer",
        email: "casey@example.com",
        role: "CUSTOMER",
      },
    });
    expect(registerCustomerMock).toHaveBeenCalledWith(validBody);
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await POST(jsonRequest("{not json"));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects invalid fields with 400 and issue details", async () => {
    const response = await POST(
      jsonRequest({ ...validBody, email: "nope", password: "short" }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.map((d: { path: string }) => d.path)).toEqual(
      expect.arrayContaining(["email", "password"]),
    );
    expect(registerCustomerMock).not.toHaveBeenCalled();
  });

  it("rejects a client-supplied role", async () => {
    const response = await POST(jsonRequest({ ...validBody, role: "ADMIN" }));

    expect(response.status).toBe(400);
    expect(registerCustomerMock).not.toHaveBeenCalled();
  });

  it("returns 409 when the email is already registered", async () => {
    registerCustomerMock.mockRejectedValue({ code: "P2002" });

    const response = await POST(jsonRequest(validBody));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "CONFLICT" },
    });
  });

  it("returns a sanitised 500 for unexpected failures", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    registerCustomerMock.mockRejectedValue(new Error("database is down"));

    const response = await POST(jsonRequest(validBody));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("database is down");
    consoleError.mockRestore();
  });
});
