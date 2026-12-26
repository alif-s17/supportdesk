import type { Role } from "../../generated/prisma/enums";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import { requireVisibleTicket, ticketScopeFor } from "./ticket-access";
import { createNotifications, recordTicketEvent } from "./phase1-events";

export type ReplyAuthor = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type ReplySummary = {
  id: string;
  message: string;
  createdAt: Date;
  author: ReplyAuthor;
};

export const replySelect = {
  id: true,
  message: true,
  createdAt: true,
  author: { select: { id: true, name: true, email: true, role: true } },
} as const;

type ReplyRow = {
  id: string;
  message: string;
  createdAt: Date;
  author: ReplyAuthor;
};

export function toReplySummary(row: ReplyRow): ReplySummary {
  return {
    id: row.id,
    message: row.message,
    createdAt: row.createdAt,
    author: row.author,
  };
}

export async function listReplies(
  user: SessionUser,
  ticketId: string,
): Promise<ReplySummary[]> {
  await requireVisibleTicket(user, ticketId);

  const replies = await prisma.ticketReply.findMany({
    where: { ticketId, ticket: ticketScopeFor(user) },
    orderBy: { createdAt: "asc" },
    select: replySelect,
  });

  return replies.map(toReplySummary);
}

export async function addReply(
  user: SessionUser,
  ticketId: string,
  message: string,
): Promise<ReplySummary> {
  await requireVisibleTicket(user, ticketId);

  return prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findFirst({
      where: { id: ticketId, ...ticketScopeFor(user) },
      select: {
        id: true,
        subject: true,
        customerId: true,
        assignedToId: true,
        firstResponseAt: true,
      },
    });

    if (!ticket) {
      throw apiErrors.notFound("That ticket could not be found.");
    }

    const reply = await tx.ticketReply.create({
      data: { ticketId, authorId: user.id, message },
      select: replySelect,
    });

    await tx.ticket.update({
      where: { id: ticketId },
      data: {
        updatedAt: new Date(),
        ...(user.role !== "CUSTOMER" && !ticket.firstResponseAt
          ? { firstResponseAt: new Date() }
          : {}),
      },
    });
    await recordTicketEvent(tx, {
      ticketId,
      actorId: user.id,
      type: "REPLY_ADDED",
      details: { replyId: reply.id, authorRole: user.role },
    });

    const recipients =
      user.role === "CUSTOMER"
        ? ticket.assignedToId
          ? [ticket.assignedToId]
          : (
              await tx.user.findMany({
                where: { role: { in: ["AGENT", "ADMIN"] } },
                select: { id: true },
              })
            ).map(({ id }) => id)
        : [ticket.customerId];

    await createNotifications(
      tx,
      recipients
        .filter((userId) => userId !== user.id)
        .map((userId) => ({
          userId,
          ticketId,
          type: "NEW_REPLY" as const,
          message: `New reply on "${ticket.subject}".`,
        })),
    );

    return toReplySummary(reply);
  }, { isolationLevel: "Serializable" });
}
