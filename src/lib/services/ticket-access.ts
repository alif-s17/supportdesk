import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";

/**
 * Customers only ever see their own tickets; staff see the whole queue.
 * Every read path spreads this into its `where` clause so the scope cannot be
 * forgotten in one place and honoured in another.
 */
export function ticketScopeFor(user: SessionUser): { customerId?: string } {
  return user.role === "ADMIN" ? {} : { customerId: user.id };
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
