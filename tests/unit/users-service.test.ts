import { compare } from "bcryptjs";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

import { hashPassword, registerCustomer, verifyCredentials } from "@/lib/services/users";
import { prisma } from "@/lib/prisma";

type UserMock = {
  findUnique: Mock;
  create: Mock;
};

const db = prisma as unknown as { user: UserMock };

const storedUser = {
  id: "user_1",
  name: "Casey Customer",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
  passwordHash: "",
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("verifyCredentials", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    storedUser.passwordHash = await hashPassword("Passw0rd!");
  });

  it("returns the user without the password hash for a correct password", async () => {
    db.user.findUnique.mockResolvedValue(storedUser);

    const result = await verifyCredentials("casey@example.com", "Passw0rd!");

    expect(result).toEqual({
      id: "user_1",
      name: "Casey Customer",
      email: "casey@example.com",
      role: "CUSTOMER",
    });
    expect(result).not.toHaveProperty("passwordHash");
  });

  it("returns null for a wrong password", async () => {
    db.user.findUnique.mockResolvedValue(storedUser);

    await expect(
      verifyCredentials("casey@example.com", "wrong-password"),
    ).resolves.toBeNull();
  });

  it("returns null for an unknown email", async () => {
    db.user.findUnique.mockResolvedValue(null);

    await expect(
      verifyCredentials("nobody@example.com", "Passw0rd!"),
    ).resolves.toBeNull();
  });
});

describe("registerCustomer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores a bcrypt hash and always assigns the CUSTOMER role", async () => {
    db.user.create.mockResolvedValue({ ...storedUser, passwordHash: "hashed" });

    const result = await registerCustomer({
      name: "Casey Customer",
      email: "casey@example.com",
      password: "Passw0rd!",
    });

    expect(result).toEqual({
      id: "user_1",
      name: "Casey Customer",
      email: "casey@example.com",
      role: "CUSTOMER",
    });

    const createArgs = db.user.create.mock.calls[0][0] as {
      data: { passwordHash: string; role: string };
    };
    expect(createArgs.data.role).toBe("CUSTOMER");
    expect(createArgs.data.passwordHash).not.toBe("Passw0rd!");
    await expect(
      compare("Passw0rd!", createArgs.data.passwordHash),
    ).resolves.toBe(true);
  });
});
