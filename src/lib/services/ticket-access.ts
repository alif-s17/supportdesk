import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";

/** Centralized visibility scope; agents only see tickets assigned to them. */
export function ticketScopeFor(
  user: SessionUser,
): { customerId?: string; assignedToId?: string } {
  if (user.role === "ADMIN") return {};
  if (user.role === "AGENT") return { assignedToId: user.id };
  return { customerId: user.id };
}

/** Returns the ticket if the caller may see it, otherwise throws 404. */
export async function requireVisibleTicket(
  user: SessionUser,
  ticketId: string,
): Promise<{ id: string }> {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: { id: true },
  });

  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  return ticket;
}
