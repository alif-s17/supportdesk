import type { Prisma } from "../../generated/prisma/client";
import type { Priority, TicketStatus } from "../../generated/prisma/enums";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import {
  DEFAULT_PAGE_SIZE,
  type CreateTicketInput,
  type TicketQuery,
  type UpdateTicketInput,
} from "../validation";
import { replySelect, toReplySummary, type ReplySummary } from "./replies";
import { createNotifications, recordTicketEvent } from "./phase1-events";
import { ticketScopeFor } from "./ticket-access";
import { canTransitionTicket } from "./ticket-workflow";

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
  firstResponseDueAt: Date | null;
  resolutionDueAt: Date | null;
  firstResponseAt: Date | null;
  slaState: "ON_TRACK" | "RESPONSE_OVERDUE" | "RESOLUTION_OVERDUE";
  customer: TicketCustomer;
  assignedTo: TicketCustomer | null;
  category: { id: string; name: string } | null;
  tags: Array<{ id: string; name: string }>;
  replyCount: number;
};

export type TicketDetail = TicketSummary & {
  description: string;
  replies: ReplySummary[];
};

const summarySelect = {
  id: true,
  subject: true,
  status: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  firstResponseDueAt: true,
  resolutionDueAt: true,
  firstResponseAt: true,
  customer: { select: { id: true, name: true, email: true } },
  assignedTo: { select: { id: true, name: true, email: true } },
  category: { select: { id: true, name: true } },
  tags: { select: { tag: { select: { id: true, name: true } } } },
  _count: { select: { replies: true } },
} as const;

type SummaryRow = Prisma.TicketGetPayload<{ select: typeof summarySelect }>;

function getSlaState(row: Pick<
  SummaryRow,
  "status" | "firstResponseDueAt" | "resolutionDueAt" | "firstResponseAt"
>): TicketSummary["slaState"] {
  const now = Date.now();
  if (
    row.status !== "RESOLVED" &&
    row.status !== "CLOSED" &&
    !row.firstResponseAt &&
    row.firstResponseDueAt &&
    row.firstResponseDueAt.getTime() < now
  ) {
    return "RESPONSE_OVERDUE";
  }
  if (
    row.status !== "RESOLVED" &&
    row.status !== "CLOSED" &&
    row.resolutionDueAt &&
    row.resolutionDueAt.getTime() < now
  ) {
    return "RESOLUTION_OVERDUE";
  }
  return "ON_TRACK";
}

export function toTicketSummary(row: SummaryRow): TicketSummary {
  return {
    id: row.id,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    firstResponseDueAt: row.firstResponseDueAt,
    resolutionDueAt: row.resolutionDueAt,
    firstResponseAt: row.firstResponseAt,
    slaState: getSlaState(row),
    customer: row.customer,
    assignedTo: row.assignedTo,
    category: row.category,
    tags: row.tags.map(({ tag }) => tag),
    replyCount: row._count.replies,
  };
}

async function validateCategoryAndTags(
  tx: Prisma.TransactionClient,
  categoryId: string | null | undefined,
  tagIds: string[] | undefined,
) {
  if (categoryId) {
    const category = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw apiErrors.validation([
        { path: "categoryId", message: "Choose an existing category." },
      ]);
    }
  }

  if (tagIds?.length) {
    const count = await tx.tag.count({ where: { id: { in: tagIds } } });
    if (count !== tagIds.length) {
      throw apiErrors.validation([
        { path: "tagIds", message: "One or more selected tags do not exist." },
      ]);
    }
  }
}

export async function createTicket(
  customerId: string,
  input: CreateTicketInput,
): Promise<TicketSummary> {
  const ticketId = await prisma.$transaction(async (tx) => {
    await validateCategoryAndTags(tx, input.categoryId, input.tagIds);
    const policy = await tx.slaPolicy.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
      select: { firstResponseHours: true, resolutionHours: true },
    });
    const now = new Date();
    const firstResponseDueAt = new Date(
      now.getTime() + policy.firstResponseHours * 60 * 60 * 1000,
    );
    const resolutionDueAt = new Date(
      now.getTime() + policy.resolutionHours * 60 * 60 * 1000,
    );
    const ticket = await tx.ticket.create({
      data: {
        subject: input.subject,
        description: input.description,
        priority: input.priority,
        status: "OPEN",
        customerId,
        categoryId: input.categoryId ?? null,
        firstResponseDueAt,
        resolutionDueAt,
        ...(input.tagIds.length
          ? {
              tags: {
                create: input.tagIds.map((tagId) => ({
                  tag: { connect: { id: tagId } },
                })),
              },
            }
          : {}),
      },
      select: { id: true },
    });

    await recordTicketEvent(tx, {
      ticketId: ticket.id,
      actorId: customerId,
      type: "CREATED",
      details: { subject: input.subject, priority: input.priority },
    });

    return ticket.id;
  });

  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    select: summarySelect,
  });
  return toTicketSummary(ticket);
}

export type TicketFilters = Pick<
  TicketQuery,
  | "q"
  | "status"
  | "priority"
  | "categoryId"
  | "assigneeId"
  | "tagId"
  | "queue"
  | "from"
  | "to"
  | "tagId"
> & {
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

function dayAfter(date: string): Date {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + 1);
  return result;
}

/** Builds filters on top of mandatory owner/assignee scope. */
export function buildTicketWhere(
  user: SessionUser,
  filters: TicketFilters,
): Prisma.TicketWhereInput {
  const scope = ticketScopeFor(user);
  const clauses: Prisma.TicketWhereInput[] = Object.keys(scope).length
    ? [scope]
    : [];
  if (filters.status) clauses.push({ status: filters.status });
  if (filters.priority) clauses.push({ priority: filters.priority });
  if (filters.categoryId) clauses.push({ categoryId: filters.categoryId });
  if (filters.assigneeId === "unassigned") {
    clauses.push({ assignedToId: null });
  } else if (filters.assigneeId) {
    clauses.push({ assignedToId: filters.assigneeId });
  }
  if (filters.q) {
    clauses.push({
      OR: [
        { subject: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } },
        { replies: { some: { message: { contains: filters.q, mode: "insensitive" } } } },
      ],
    });
  }
  if (filters.tagId) {
    clauses.push({ tags: { some: { tagId: filters.tagId } } });
  }
  if (filters.from || filters.to) {
    clauses.push({
      createdAt: {
        ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00.000Z`) } : {}),
        ...(filters.to ? { lt: dayAfter(filters.to) } : {}),
      },
    });
  }
  if (filters.queue === "open") {
    clauses.push({ status: { in: ["OPEN", "IN_PROGRESS"] } });
  } else if (filters.queue === "closed") {
    clauses.push({ status: { in: ["RESOLVED", "CLOSED"] } });
  } else if (filters.queue === "unassigned") {
    clauses.push({ assignedToId: null });
  } else if (filters.queue === "mine") {
    clauses.push({ assignedToId: user.id });
  } else if (filters.queue === "overdue") {
    clauses.push({
      OR: [
        {
          status: { in: ["OPEN", "IN_PROGRESS"] },
          firstResponseAt: null,
          firstResponseDueAt: { lt: new Date() },
        },
        {
          status: { notIn: ["RESOLVED", "CLOSED"] },
          resolutionDueAt: { lt: new Date() },
        },
      ],
    });
  }

  if (clauses.length === 0) return {};
  return clauses.length === 1 ? clauses[0] : { AND: clauses };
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
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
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

export async function getTicketQueueSummary(user: SessionUser) {
  const scope = ticketScopeFor(user);
  const overdueWhere: Prisma.TicketWhereInput = {
    ...scope,
    OR: [
      {
        status: { in: ["OPEN", "IN_PROGRESS"] },
        firstResponseAt: null,
        firstResponseDueAt: { lt: new Date() },
      },
      {
        status: { notIn: ["RESOLVED", "CLOSED"] },
        resolutionDueAt: { lt: new Date() },
      },
    ],
  };
  const [open, unassigned, overdue, assignedToMe] = await Promise.all([
    prisma.ticket.count({
      where: { ...scope, status: { in: ["OPEN", "IN_PROGRESS"] } },
    }),
    user.role === "ADMIN"
      ? prisma.ticket.count({ where: { assignedToId: null } })
      : Promise.resolve(0),
    prisma.ticket.count({ where: overdueWhere }),
    user.role === "CUSTOMER"
      ? Promise.resolve(0)
      : prisma.ticket.count({ where: { assignedToId: user.id } }),
  ]);

  return { open, unassigned, overdue, assignedToMe };
}

/**
 * Ticket reads are always scoped, including direct IDs, to prevent probing
 * another customer's ticket or an agent's unassigned ticket.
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
      replies: { orderBy: { createdAt: "asc" }, select: replySelect },
    },
  });

  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  return {
    ...toTicketSummary(ticket),
    description: ticket.description,
    replies: ticket.replies.map(toReplySummary),
  };
}

export async function listTicketActivity(user: SessionUser, ticketId: string) {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Ticket activity is only available to support staff.");
  }
  await requireTicketForStaff(user, ticketId);

  return prisma.ticketEvent.findMany({
    where: { ticketId, ticket: ticketScopeFor(user) },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      type: true,
      details: true,
      createdAt: true,
      actor: { select: { id: true, name: true, role: true } },
    },
  });
}

async function requireTicketForStaff(user: SessionUser, ticketId: string) {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: { id: true },
  });
  if (!ticket) throw apiErrors.notFound("That ticket could not be found.");
}

export async function updateTicket(
  user: SessionUser,
  ticketId: string,
  input: UpdateTicketInput,
): Promise<TicketDetail> {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Only support staff can update tickets.");
  }

  if (input.assignedToId !== undefined && user.role !== "ADMIN") {
    throw apiErrors.forbidden("Only administrators can change ticket assignments.");
  }

  await prisma.$transaction(async (tx) => {
    const current = await tx.ticket.findFirst({
      where: { id: ticketId, ...ticketScopeFor(user) },
      select: {
        id: true,
        subject: true,
        status: true,
        priority: true,
        assignedToId: true,
        categoryId: true,
        customerId: true,
        tags: { select: { tagId: true } },
      },
    });
    if (!current) throw apiErrors.notFound("That ticket could not be found.");

    if (
      input.status &&
      !canTransitionTicket(current.status, input.status)
    ) {
      throw apiErrors.conflict(
        `A ticket cannot move from ${current.status} to ${input.status}.`,
      );
    }

    await validateCategoryAndTags(tx, input.categoryId, input.tagIds);
    if (typeof input.assignedToId === "string") {
      const assignee = await tx.user.findUnique({
        where: { id: input.assignedToId },
        select: { role: true },
      });
      if (!assignee || assignee.role === "CUSTOMER") {
        throw apiErrors.validation([
          { path: "assignedToId", message: "Tickets can only be assigned to support staff." },
        ]);
      }
    }

    const statusChanged =
      input.status !== undefined && input.status !== current.status;
    const priorityChanged =
      input.priority !== undefined && input.priority !== current.priority;
    const assignmentChanged =
      input.assignedToId !== undefined &&
      input.assignedToId !== current.assignedToId;
    const categoryChanged =
      input.categoryId !== undefined &&
      input.categoryId !== current.categoryId;
    const beforeTags = current.tags.map(({ tagId }) => tagId).sort();
    const afterTags = input.tagIds ? [...input.tagIds].sort() : beforeTags;
    const tagsChanged =
      input.tagIds !== undefined &&
      JSON.stringify(beforeTags) !== JSON.stringify(afterTags);
    const data: Prisma.TicketUpdateInput = {
      ...(statusChanged && input.status
        ? {
            status: input.status,
            resolvedAt:
              input.status === "RESOLVED" || input.status === "CLOSED"
                ? new Date()
                : null,
          }
        : {}),
      ...(priorityChanged && input.priority ? { priority: input.priority } : {}),
      ...(assignmentChanged ? { assignedTo: input.assignedToId ? { connect: { id: input.assignedToId } } : { disconnect: true } } : {}),
      ...(categoryChanged
        ? input.categoryId
          ? { category: { connect: { id: input.categoryId } } }
          : { category: { disconnect: true } }
        : {}),
    };

    if (Object.keys(data).length > 0) {
      await tx.ticket.update({ where: { id: ticketId }, data });
    }

    if (tagsChanged && input.tagIds !== undefined) {
      await tx.ticketTag.deleteMany({ where: { ticketId } });
      if (input.tagIds.length > 0) {
        await tx.ticketTag.createMany({
          data: input.tagIds.map((tagId) => ({ ticketId, tagId })),
        });
      }
    }

    const nextStatus = input.status;
    if (statusChanged && nextStatus) {
      await recordTicketEvent(tx, {
        ticketId,
        actorId: user.id,
        type: "STATUS_CHANGED",
        details: { from: current.status, to: nextStatus },
      });
      await createNotifications(
        tx,
        [
          current.customerId,
          ...(current.assignedToId ? [current.assignedToId] : []),
        ].map((userId) => ({
          userId,
          ticketId,
          type: "STATUS_CHANGED" as const,
          message: `Ticket "${current.subject}" status changed to ${nextStatus.replaceAll("_", " ").toLowerCase()}.`,
        })),
      );
    }
    if (priorityChanged && input.priority) {
      await recordTicketEvent(tx, {
        ticketId,
        actorId: user.id,
        type: "PRIORITY_CHANGED",
        details: { from: current.priority, to: input.priority },
      });
    }
    if (
      assignmentChanged
    ) {
      await recordTicketEvent(tx, {
        ticketId,
        actorId: user.id,
        type: "ASSIGNMENT_CHANGED",
        details: { from: current.assignedToId, to: input.assignedToId },
      });
      if (input.assignedToId) {
        await createNotifications(tx, [{
          userId: input.assignedToId,
          ticketId,
          type: "ASSIGNED",
          message: `Ticket "${current.subject}" was assigned to you.`,
        }]);
      }
    }
    if (
      categoryChanged
    ) {
      await recordTicketEvent(tx, {
        ticketId,
        actorId: user.id,
        type: "CATEGORY_CHANGED",
        details: { from: current.categoryId, to: input.categoryId },
      });
    }
    if (tagsChanged) {
      await recordTicketEvent(tx, {
        ticketId,
        actorId: user.id,
        type: "TAGS_CHANGED",
        details: { from: beforeTags, to: afterTags },
      });
    }
  }, { isolationLevel: "Serializable" });

  return getTicketDetail(user, ticketId);
}
