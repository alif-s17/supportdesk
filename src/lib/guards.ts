import { auth } from "./auth";
import { apiErrors } from "./errors";
import type { Role } from "../generated/prisma/enums";

export type SessionUser = {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
};

function isRole(value: unknown): value is Role {
  return value === "CUSTOMER" || value === "ADMIN";
}

/** Returns the signed-in user, or null when there is no valid session. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const user = session?.user;

  if (!user?.id || !isRole(user.role)) {
    return null;
  }

  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email ?? null,
    role: user.role,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();

  if (!user) {
    throw apiErrors.unauthenticated();
  }

  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();

  if (user.role !== "ADMIN") {
    throw apiErrors.forbidden("Only support agents can do that.");
  }

  return user;
}
