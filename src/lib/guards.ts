import { auth } from "./auth";
import { apiErrors } from "./errors";
import type { Role } from "../generated/prisma/enums";
import { prisma } from "./prisma";

export type SessionUser = {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
};

function isRole(value: unknown): value is Role {
  return value === "CUSTOMER" || value === "AGENT" || value === "ADMIN";
}

/** Returns the signed-in user, or null when there is no valid session. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const sessionUser = session?.user;

  if (!sessionUser?.id || !isRole(sessionUser.role)) {
    return null;
  }

  // JWT role claims can outlive a role change. Read current permissions from
  // the database so a demoted or deleted account loses access immediately.
  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, name: true, email: true, role: true },
  });

  if (!user || !isRole(user.role)) {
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
    throw apiErrors.forbidden("Only administrators can do that.");
  }

  return user;
}

export async function requireStaff(): Promise<SessionUser> {
  const user = await requireUser();

  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Only support staff can do that.");
  }

  return user;
}
