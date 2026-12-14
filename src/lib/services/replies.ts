import type { Role } from "../../generated/prisma/enums";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import { requireVisibleTicket } from "./ticket-access";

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
    where: { ticketId },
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

  const reply = await prisma.ticketReply.create({
    data: { ticketId, authorId: user.id, message },
    select: replySelect,
  });

  // Reply activity moves the ticket to the top of the queue.
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { updatedAt: new Date() },
  });

  return toReplySummary(reply);
}
