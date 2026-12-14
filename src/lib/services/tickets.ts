import type { Priority, TicketStatus } from "../../generated/prisma/enums";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import type { CreateTicketInput } from "../validation";
import { replySelect, toReplySummary, type ReplySummary } from "./replies";
import { ticketScopeFor } from "./ticket-access";

export { ticketScopeFor } from "./ticket-access";

export type TicketCustomer = {
  id: string;
  name: string;
  email: string;
};

export type TicketSummary = {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: Priority;
  createdAt: Date;
  updatedAt: Date;
  customer: TicketCustomer;
  replyCount: number;
};

export type TicketDetail = TicketSummary & {
  description: string;
  assignedTo: TicketCustomer | null;
  replies: ReplySummary[];
};

const summarySelect = {
  id: true,
  subject: true,
  status: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  customer: { select: { id: true, name: true, email: true } },
  _count: { select: { replies: true } },
} as const;

type SummaryRow = {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: Priority;
  createdAt: Date;
  updatedAt: Date;
  customer: TicketCustomer;
  _count: { replies: number };
};

export function toTicketSummary(row: SummaryRow): TicketSummary {
  return {
    id: row.id,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    customer: row.customer,
    replyCount: row._count.replies,
  };
}

export async function createTicket(
  customerId: string,
  input: CreateTicketInput,
): Promise<TicketSummary> {
  const ticket = await prisma.ticket.create({
    data: {
      subject: input.subject,
      description: input.description,
      priority: input.priority,
      status: "OPEN",
      customerId,
    },
    select: summarySelect,
  });

  return toTicketSummary(ticket);
}

export async function listTickets(user: SessionUser): Promise<TicketSummary[]> {
  const rows = await prisma.ticket.findMany({
    where: ticketScopeFor(user),
    orderBy: { createdAt: "desc" },
    select: summarySelect,
  });

  return rows.map(toTicketSummary);
}

/**
 * Reads a single ticket within the caller's scope. A customer asking for
 * somebody else's ticket gets the same 404 as a ticket that does not exist, so
 * ids cannot be probed.
 */
export async function getTicketDetail(
  user: SessionUser,
  ticketId: string,
): Promise<TicketDetail> {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: {
      ...summarySelect,
      description: true,
      assignedTo: { select: { id: true, name: true, email: true } },
      replies: { orderBy: { createdAt: "asc" }, select: replySelect },
    },
  });

  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  return {
    ...toTicketSummary(ticket),
    description: ticket.description,
    assignedTo: ticket.assignedTo,
    replies: ticket.replies.map(toReplySummary),
  };
}
