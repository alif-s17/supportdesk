import type { Role } from "../../generated/prisma/enums";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";

export async function listManageableUsers() {
  return prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });
}

export async function updateUserRole(
  actor: SessionUser,
  userId: string,
  role: Role,
) {
  if (actor.id === userId && role !== "ADMIN") {
    throw apiErrors.conflict("You cannot remove your own administrator access.");
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!target) {
      throw apiErrors.notFound("That user could not be found.");
    }

    if (target.role === "ADMIN" && role !== "ADMIN") {
      const adminCount = await tx.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        throw apiErrors.conflict("At least one administrator account must remain.");
      }
    }

    return tx.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, name: true, email: true, role: true },
    });
  }, { isolationLevel: "Serializable" });
}

export async function getSlaPolicy() {
  return prisma.slaPolicy.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
    select: { firstResponseHours: true, resolutionHours: true, updatedAt: true },
  });
}

export async function updateSlaPolicy(input: {
  firstResponseHours: number;
  resolutionHours: number;
}) {
  return prisma.slaPolicy.upsert({
    where: { id: "default" },
    create: { id: "default", ...input },
    update: input,
    select: { firstResponseHours: true, resolutionHours: true, updatedAt: true },
  });
}
