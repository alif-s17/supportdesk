import type { SessionUser } from "../guards";
import { apiErrors } from "../errors";
import { prisma } from "../prisma";
import { recordTicketEvent } from "./phase1-events";
import { requireVisibleTicket, ticketScopeFor } from "./ticket-access";

export async function listTicketNotes(user: SessionUser, ticketId: string) {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Internal notes are only available to support staff.");
  }

  await requireVisibleTicket(user, ticketId);

  return prisma.ticketNote.findMany({
    where: { ticketId, ticket: ticketScopeFor(user) },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      message: true,
      createdAt: true,
      author: { select: { id: true, name: true, role: true } },
    },
  });
}

export async function addTicketNote(
  user: SessionUser,
  ticketId: string,
  message: string,
) {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Only support staff can add internal notes.");
  }

  await requireVisibleTicket(user, ticketId);

  return prisma.$transaction(async (tx) => {
    const visible = await tx.ticket.findFirst({
      where: { id: ticketId, ...ticketScopeFor(user) },
      select: { id: true },
    });
    if (!visible) throw apiErrors.notFound("That ticket could not be found.");

    const note = await tx.ticketNote.create({
      data: { ticketId, authorId: user.id, message },
      select: {
        id: true,
        message: true,
        createdAt: true,
        author: { select: { id: true, name: true, role: true } },
      },
    });
    await tx.ticket.update({
      where: { id: ticketId },
      data: { updatedAt: new Date() },
    });
    await recordTicketEvent(tx, {
      ticketId,
      actorId: user.id,
      type: "NOTE_ADDED",
      details: { noteId: note.id },
    });

    return note;
  }, { isolationLevel: "Serializable" });
}
