import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: vi.fn() } },
}));

import { auth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { getSessionUser, requireAdmin, requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const userFindUniqueMock = prisma.user.findUnique as unknown as ReturnType<
  typeof vi.fn
>;

describe("guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userFindUniqueMock.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve({
        id: where.id,
        name: "Test User",
        email: "test@example.com",
        role: where.id === "admin_1" ? "ADMIN" : "CUSTOMER",
      }),
    );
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

  it("uses the current database role instead of a stale JWT role", async () => {
    authMock.mockResolvedValue({
      user: { id: "agent_1", name: "Avery", email: "a@example.com", role: "ADMIN" },
    });
    userFindUniqueMock.mockResolvedValue({
      id: "agent_1",
      name: "Avery",
      email: "a@example.com",
      role: "AGENT",
    });

    await expect(getSessionUser()).resolves.toMatchObject({ role: "AGENT" });
    await expect(requireAdmin()).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("invalidates sessions for accounts removed from the database", async () => {
    authMock.mockResolvedValue({
      user: { id: "deleted_user", role: "CUSTOMER" },
    });
    userFindUniqueMock.mockResolvedValue(null);

    await expect(getSessionUser()).resolves.toBeNull();
  });
});
