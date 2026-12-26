import { compare, hash } from "bcryptjs";

import type { Role } from "../../generated/prisma/enums";
import { prisma } from "../prisma";
import type { RegisterInput } from "../validation";

const BCRYPT_COST = 10;

// A real bcrypt hash of a throwaway string. Compared against when no user
// matches, so a missing account and a wrong password take similar time.
const DUMMY_HASH =
  "$2b$10$J1k0ojyZdclYTVdKzPiXjO6eOWFnhYA9RaJdP9.iwtBDDFaaPwOq.";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type AuthenticatedUser = PublicUser & {
  passwordHash: string;
};

export type SupportAgent = {
  id: string;
  name: string;
  email: string;
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, BCRYPT_COST);
}

export async function findUserByEmail(
  email: string,
): Promise<AuthenticatedUser | null> {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    passwordHash: user.passwordHash,
  };
}

/** Registration always creates a CUSTOMER; staff accounts come from the seed. */
export async function registerCustomer(
  input: RegisterInput,
): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password);

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: "CUSTOMER",
    },
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export async function listSupportAgents(): Promise<SupportAgent[]> {
  const users = await prisma.user.findMany({
    where: { role: { in: ["AGENT", "ADMIN"] } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });

  return users;
}

export async function verifyCredentials(
  email: string,
  password: string,
): Promise<PublicUser | null> {
  const user = await findUserByEmail(email);

  if (!user) {
    await compare(password, DUMMY_HASH);
    return null;
  }

  const passwordMatches = await compare(password, user.passwordHash);

  if (!passwordMatches) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}
