import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

import { auth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { getSessionUser, requireAdmin, requireUser } from "@/lib/guards";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;

describe("guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when there is no session", async () => {
    authMock.mockResolvedValue(null);

    await expect(getSessionUser()).resolves.toBeNull();
  });

  it("returns null when the session is missing a usable role", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_1", role: "SUPERUSER" },
    });

    await expect(getSessionUser()).resolves.toBeNull();
  });

  it("requires a signed-in user", async () => {
    authMock.mockResolvedValue(null);

    await expect(requireUser()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("forbids customers from admin-only work", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_1", name: "Casey", email: "c@example.com", role: "CUSTOMER" },
    });

    const error = await requireAdmin().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("allows admins through", async () => {
    authMock.mockResolvedValue({
      user: { id: "admin_1", name: "Avery", email: "a@example.com", role: "ADMIN" },
    });

    await expect(requireAdmin()).resolves.toMatchObject({
      id: "admin_1",
      role: "ADMIN",
    });
  });
});
