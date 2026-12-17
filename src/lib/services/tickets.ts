import type { Priority, TicketStatus } from "../../generated/prisma/enums";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import {
  DEFAULT_PAGE_SIZE,
  type CreateTicketInput,
  type TicketQuery,
} from "../validation";
import type { UpdateTicketInput } from "../validation";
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

export type TicketFilters = Pick<TicketQuery, "q" | "status" | "priority"> & {
  page: number;
  pageSize: number;
};

export type TicketListResult = {
  tickets: TicketSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export const defaultTicketFilters: TicketFilters = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};

/** Builds the `where` clause from the caller's scope plus the active filters. */
export function buildTicketWhere(
  user: SessionUser,
  filters: TicketFilters,
): Record<string, unknown> {
  return {
    ...ticketScopeFor(user),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.q
      ? { subject: { contains: filters.q, mode: "insensitive" } }
      : {}),
  };
}

export async function listTickets(
  user: SessionUser,
  filters: TicketFilters = defaultTicketFilters,
): Promise<TicketListResult> {
  const where = buildTicketWhere(user, filters);
  const skip = (filters.page - 1) * filters.pageSize;

  const [rows, total] = await prisma.$transaction([
    prisma.ticket.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: filters.pageSize,
      select: summarySelect,
    }),
    prisma.ticket.count({ where }),
  ]);

  return {
    tickets: rows.map(toTicketSummary),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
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

/**
 * Staff-only mutation. Authorization (role) is enforced by the route; this
 * function owns the integrity rules: the ticket must exist and, when assigned,
 * the assignee must be a staff account.
 */
export async function updateTicket(
  user: SessionUser,
  ticketId: string,
  input: UpdateTicketInput,
): Promise<TicketDetail> {
  const existing = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { id: true },
  });

  if (!existing) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  if (typeof input.assignedToId === "string") {
    const assignee = await prisma.user.findUnique({
      where: { id: input.assignedToId },
      select: { role: true },
    });

    if (!assignee || assignee.role !== "ADMIN") {
      throw apiErrors.validation([
        {
          path: "assignedToId",
          message: "Tickets can only be assigned to a support agent.",
        },
      ]);
    }
  }

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.assignedToId !== undefined
        ? { assignedToId: input.assignedToId }
        : {}),
    },
  });

  return getTicketDetail(user, ticketId);
}
