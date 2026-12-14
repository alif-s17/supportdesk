import { describe, expect, it } from "vitest";

import {
  createTicketSchema,
  credentialsSchema,
  registerSchema,
  updateTicketSchema,
} from "@/lib/validation";

describe("registerSchema", () => {
  it("normalises the email and keeps valid input", () => {
    const result = registerSchema.safeParse({
      name: "  Casey Customer  ",
      email: "  Casey@Example.COM ",
      password: "Passw0rd!",
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      name: "Casey Customer",
      email: "casey@example.com",
      password: "Passw0rd!",
    });
  });

  it.each([
    ["short name", { name: "A", email: "a@example.com", password: "Passw0rd!" }],
    [
      "invalid email",
      { name: "Casey", email: "not-an-email", password: "Passw0rd!" },
    ],
    [
      "short password",
      { name: "Casey", email: "a@example.com", password: "Pw0rd" },
    ],
    [
      "password without a number",
      { name: "Casey", email: "a@example.com", password: "Password" },
    ],
    [
      "password without a letter",
      { name: "Casey", email: "a@example.com", password: "12345678" },
    ],
  ])("rejects %s", (_label, payload) => {
    expect(registerSchema.safeParse(payload).success).toBe(false);
  });

  it("rejects a role supplied by the client", () => {
    const result = registerSchema.safeParse({
      name: "Casey",
      email: "a@example.com",
      password: "Passw0rd!",
      role: "ADMIN",
    });

    expect(result.success).toBe(false);
  });
});

describe("credentialsSchema", () => {
  it("accepts any non-empty pair so failed sign-ins stay generic", () => {
    expect(
      credentialsSchema.safeParse({ email: "x@y.z", password: "p" }).success,
    ).toBe(true);
    expect(
      credentialsSchema.safeParse({ email: "", password: "" }).success,
    ).toBe(false);
  });

  it("ignores the extra fields Auth.js adds to the credential payload", () => {
    const result = credentialsSchema.safeParse({
      email: "casey@example.com",
      password: "Passw0rd!",
      csrfToken: "token",
      callbackUrl: "http://localhost:3000/tickets",
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      email: "casey@example.com",
      password: "Passw0rd!",
    });
  });
});

describe("createTicketSchema", () => {
  const valid = {
    subject: "Cannot reset my password",
    description: "I have tried twice and no email arrives.",
  };

  it("defaults the priority to MEDIUM", () => {
    const result = createTicketSchema.safeParse(valid);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ ...valid, priority: "MEDIUM" });
  });

  it("trims the subject and description", () => {
    const result = createTicketSchema.safeParse({
      subject: "  Printer offline  ",
      description: "  The office printer will not connect.  ",
      priority: "HIGH",
    });

    expect(result.data).toEqual({
      subject: "Printer offline",
      description: "The office printer will not connect.",
      priority: "HIGH",
    });
  });

  it.each([
    ["short subject", { ...valid, subject: "ab" }],
    ["short description", { ...valid, description: "too short" }],
    ["unknown priority", { ...valid, priority: "URGENT" }],
    ["status supplied by the client", { ...valid, status: "RESOLVED" }],
    ["owner supplied by the client", { ...valid, customerId: "someone-else" }],
  ])("rejects %s", (_label, payload) => {
    expect(createTicketSchema.safeParse(payload).success).toBe(false);
  });
});

describe("updateTicketSchema", () => {
  it("accepts a partial update", () => {
    const result = updateTicketSchema.safeParse({ status: "RESOLVED" });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ status: "RESOLVED" });
  });

  it("accepts unassigning with null", () => {
    expect(
      updateTicketSchema.safeParse({ assignedToId: null }).success,
    ).toBe(true);
  });

  it.each([
    ["an empty body", {}],
    ["an unknown status", { status: "ARCHIVED" }],
    ["an unknown priority", { priority: "URGENT" }],
    ["a rewrite of the subject", { subject: "New subject" }],
    ["a change of owner", { customerId: "someone-else" }],
  ])("rejects %s", (_label, payload) => {
    expect(updateTicketSchema.safeParse(payload).success).toBe(false);
  });
});
