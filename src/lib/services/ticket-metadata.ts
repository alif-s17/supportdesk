import { apiErrors, isUniqueConstraintError } from "../errors";
import { prisma } from "../prisma";

export async function listTicketMetadata() {
  const [categories, tags] = await prisma.$transaction([
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.tag.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return { categories, tags };
}

export async function createTicketMetadata(
  kind: "category" | "tag",
  rawName: string,
) {
  const name = rawName.trim();
  const existing =
    kind === "category"
      ? await prisma.category.findFirst({
          where: { name: { equals: name, mode: "insensitive" } },
          select: { id: true },
        })
      : await prisma.tag.findFirst({
          where: { name: { equals: name, mode: "insensitive" } },
          select: { id: true },
        });

  if (existing) {
    throw apiErrors.conflict(`A ${kind} with that name already exists.`);
  }

  try {
    if (kind === "category") {
      return await prisma.category.create({
        data: { name },
        select: { id: true, name: true },
      });
    }

    return await prisma.tag.create({
      data: { name },
      select: { id: true, name: true },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw apiErrors.conflict(`A ${kind} with that name already exists.`);
    }
    throw error;
  }
}
