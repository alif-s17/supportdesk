import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  const user = {
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  };
  const tx = { user };

  return {
    prisma: {
      ...tx,
      $transaction: vi.fn(
        async (operation: (client: typeof tx) => Promise<unknown>) =>
          operation(tx),
      ),
    },
  };
});

import { updateUserRole } from "@/lib/services/admin";
import { prisma } from "@/lib/prisma";

const db = prisma as unknown as {
  user: {
    count: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
};

const admin = {
  id: "admin_1",
  name: "Avery",
  email: "avery@example.com",
  role: "ADMIN" as const,
};

describe("updateUserRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prevents an administrator from removing their own access", async () => {
    await expect(
      updateUserRole(admin, "admin_1", "AGENT"),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("prevents demoting the last administrator", async () => {
    db.user.findUnique.mockResolvedValue({ id: "admin_2", role: "ADMIN" });
    db.user.count.mockResolvedValue(1);

    await expect(
      updateUserRole(admin, "admin_2", "AGENT"),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });

    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("allows an administrator to promote a customer", async () => {
    const updatedUser = {
      id: "user_2",
      name: "Robin",
      email: "robin@example.com",
      role: "AGENT",
    };
    db.user.findUnique.mockResolvedValue({ id: "user_2", role: "CUSTOMER" });
    db.user.update.mockResolvedValue(updatedUser);

    await expect(updateUserRole(admin, "user_2", "AGENT")).resolves.toEqual(
      updatedUser,
    );
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: "user_2" },
      data: { role: "AGENT" },
      select: { id: true, name: true, email: true, role: true },
    });
  });
});
