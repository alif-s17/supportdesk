import type { Priority, TicketStatus } from "../../generated/prisma/enums";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import type { CreateTicketInput } from "../validation";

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

/**
 * Customers only ever see their own tickets; staff see the whole queue.
 * Every read path goes through this function so the scope cannot be forgotten.
 */
export function ticketScopeFor(user: SessionUser): { customerId?: string } {
  return user.role === "ADMIN" ? {} : { customerId: user.id };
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
