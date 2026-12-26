import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import type { AiConfig } from "../ai/config";
import {
  CLASSIFY_TICKET_WORKFLOW,
  classificationDecisionSchema,
  runClassifyTicketWorkflow,
  type ClassificationDecision,
} from "../ai/classify-ticket";
import {
  SUMMARIZE_TICKET_WORKFLOW,
  runSummarizeTicketWorkflow,
  ticketSummarySuggestionSchema,
} from "../ai/summarize-ticket";
import {
  DRAFT_REPLY_WORKFLOW,
  draftReplyDecisionSchema,
  runDraftReplyWorkflow,
  type DraftReplyDeps,
} from "../ai/draft-reply";
import type { AiSuggestionDecisionInput } from "../validation";
import { updateTicket } from "./tickets";
import { ticketScopeFor } from "./ticket-access";

/**
 * AI suggestions are staff-facing proposals stored as AiSuggestion rows.
 * Nothing here mutates a ticket until decideAiSuggestion applies it, and the
 * decision (accepted / edited / rejected) is always recorded as feedback so
 * suggestion quality stays measurable.
 */

function requireStaff(user: SessionUser) {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("AI ticket assistance is only available to support staff.");
  }
}

/** Loads the ticket content the caller may see, or 404s (never leaks). */
async function loadVisibleTicket(user: SessionUser, ticketId: string) {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: { id: true, subject: true, description: true },
  });
  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }
  return ticket;
}

export async function generateClassificationSuggestion(
  user: SessionUser,
  ticketId: string,
  config?: AiConfig,
) {
  requireStaff(user);
  const ticket = await loadVisibleTicket(user, ticketId);
  const [categories, tags] = await prisma.$transaction([
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
    prisma.tag.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);

  return runClassifyTicketWorkflow(
    user.id,
    {
      ticketId: ticket.id,
      subject: ticket.subject,
      description: ticket.description,
      categories: categories.map((category) => category.name),
      tags: tags.map((tag) => tag.name),
    },
    config,
  );
}

export async function generateSummarySuggestion(
  user: SessionUser,
  ticketId: string,
  config?: AiConfig,
) {
  requireStaff(user);
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: {
      id: true,
      subject: true,
      description: true,
      replies: {
        orderBy: { createdAt: "asc" },
        select: {
          message: true,
          createdAt: true,
          author: { select: { role: true } },
        },
      },
    },
  });
  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  return runSummarizeTicketWorkflow(
    user.id,
    {
      ticketId: ticket.id,
      subject: ticket.subject,
      description: ticket.description,
      replies: ticket.replies.map((reply) => ({
        authorRole: reply.author.role,
        message: reply.message,
        createdAt: reply.createdAt,
      })),
    },
    config,
  );
}

export async function generateDraftReply(
  user: SessionUser,
  ticketId: string,
  config?: AiConfig,
  deps: DraftReplyDeps = {},
) {
  requireStaff(user);
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: {
      id: true,
      subject: true,
      description: true,
      replies: {
        orderBy: { createdAt: "asc" },
        select: {
          message: true,
          createdAt: true,
          author: { select: { role: true } },
        },
      },
    },
  });
  if (!ticket) {
    throw apiErrors.notFound("That ticket could not be found.");
  }

  return runDraftReplyWorkflow(
    user.id,
    {
      ticketId: ticket.id,
      subject: ticket.subject,
      description: ticket.description,
      replies: ticket.replies.map((reply) => ({
        authorRole: reply.author.role,
        message: reply.message,
        createdAt: reply.createdAt,
      })),
    },
    config,
    deps,
  );
}

const suggestionSelect = {
  id: true,
  ticketId: true,
  workflow: true,
  promptVersion: true,
  provider: true,
  model: true,
  status: true,
  payload: true,
  requestedById: true,
  decidedById: true,
  decidedAt: true,
  createdAt: true,
  feedback: {
    select: { id: true, action: true, finalPayload: true, createdAt: true },
  },
} as const;

export async function listAiSuggestions(user: SessionUser, ticketId: string) {
  requireStaff(user);
  await loadVisibleTicket(user, ticketId);

  return prisma.aiSuggestion.findMany({
    where: { ticketId },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: suggestionSelect,
  });
}

async function resolveClassificationDecision(
  decision: ClassificationDecision,
) {
  const [category, tags] = await Promise.all([
    decision.categoryName
      ? prisma.category.findFirst({
          where: { name: { equals: decision.categoryName, mode: "insensitive" } },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    decision.tagNames.length
      ? prisma.tag.findMany({ select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);

  if (decision.categoryName && !category) {
    throw apiErrors.validation([
      { path: "finalPayload.categoryName", message: "Choose an existing category." },
    ]);
  }
  const tagsByLowerName = new Map(
    tags.map((tag) => [tag.name.toLowerCase(), tag]),
  );
  const tagIds: string[] = [];
  for (const name of decision.tagNames) {
    const tag = tagsByLowerName.get(name.toLowerCase());
    if (!tag) {
      throw apiErrors.validation([
        { path: "finalPayload.tagNames", message: "Choose existing tags only." },
      ]);
    }
    tagIds.push(tag.id);
  }

  return {
    categoryId: category?.id ?? null,
    tagIds,
    canonical: {
      categoryName: category?.name ?? null,
      priority: decision.priority,
      tagNames: tagIds.map(
        (id) => tags.find((tag) => tag.id === id)?.name ?? "",
      ),
    } satisfies ClassificationDecision,
  };
}

/**
 * Applies one staff decision. Classification ACCEPTED/EDITED goes through
 * the same updateTicket path as the manual controls, so permission, scope,
 * and audit rules are identical; summaries never touch the ticket.
 */
export async function decideAiSuggestion(
  user: SessionUser,
  ticketId: string,
  suggestionId: string,
  input: AiSuggestionDecisionInput,
) {
  requireStaff(user);
  await loadVisibleTicket(user, ticketId);

  const suggestion = await prisma.aiSuggestion.findFirst({
    where: { id: suggestionId, ticketId },
    select: { id: true, workflow: true, status: true, payload: true },
  });
  if (!suggestion) {
    throw apiErrors.notFound("That AI suggestion could not be found.");
  }
  if (suggestion.status !== "PENDING") {
    throw apiErrors.conflict("That AI suggestion has already been reviewed.");
  }

  let action: "ACCEPTED" | "EDITED" | "REJECTED" = input.action;
  let finalPayload: unknown = null;

  if (input.action !== "REJECTED") {
    if (suggestion.workflow === CLASSIFY_TICKET_WORKFLOW) {
      const storedSlice = {
        categoryName: (suggestion.payload as { categoryName?: unknown })
          .categoryName,
        priority: (suggestion.payload as { priority?: unknown }).priority,
        tagNames: (suggestion.payload as { tagNames?: unknown }).tagNames,
      };
      const rawFinal =
        input.action === "EDITED"
          ? classificationDecisionSchema.safeParse(input.finalPayload)
          : classificationDecisionSchema.safeParse(storedSlice);
      if (!rawFinal.success) {
        throw apiErrors.validation(
          rawFinal.error.issues.map((issue) => ({
            path: `finalPayload.${issue.path.join(".")}`,
            message: issue.message,
          })),
        );
      }
      const resolved = await resolveClassificationDecision(rawFinal.data);
      await updateTicket(user, ticketId, {
        priority: resolved.canonical.priority,
        categoryId: resolved.categoryId,
        tagIds: resolved.tagIds,
      });
      finalPayload = resolved.canonical;
      // The stored payload also carries reason/confidence; compare only the
      // decision-relevant slice against what was actually applied.
      const original = classificationDecisionSchema.safeParse({
        categoryName: (suggestion.payload as { categoryName?: unknown })
          .categoryName,
        priority: (suggestion.payload as { priority?: unknown }).priority,
        tagNames: (suggestion.payload as { tagNames?: unknown }).tagNames,
      });
      action =
        original.success &&
        JSON.stringify(resolved.canonical) === JSON.stringify(original.data)
          ? "ACCEPTED"
          : "EDITED";
    } else if (suggestion.workflow === SUMMARIZE_TICKET_WORKFLOW) {
      const storedPayload = suggestion.payload as Record<string, unknown>;
      const storedSlice = {
        summary: storedPayload.summary,
        issue: storedPayload.issue,
        attemptedSteps: storedPayload.attemptedSteps,
        unresolvedQuestions: storedPayload.unresolvedQuestions,
      };
      const rawFinal =
        input.action === "EDITED"
          ? ticketSummarySuggestionSchema.safeParse(input.finalPayload)
          : ticketSummarySuggestionSchema.safeParse(storedSlice);
      if (!rawFinal.success) {
        throw apiErrors.validation(
          rawFinal.error.issues.map((issue) => ({
            path: `finalPayload.${issue.path.join(".")}`,
            message: issue.message,
          })),
        );
      }
      finalPayload = rawFinal.data;
      const originalPayload = suggestion.payload as Record<string, unknown>;
      const original = ticketSummarySuggestionSchema.safeParse({
        summary: originalPayload.summary,
        issue: originalPayload.issue,
        attemptedSteps: originalPayload.attemptedSteps,
        unresolvedQuestions: originalPayload.unresolvedQuestions,
      });
      action =
        original.success &&
        JSON.stringify(rawFinal.data) === JSON.stringify(original.data)
          ? "ACCEPTED"
          : "EDITED";
    } else if (suggestion.workflow === DRAFT_REPLY_WORKFLOW) {
      // Copilot drafts are "applied" by a human sending them through the
      // normal reply path; this branch only records the review decision
      // (and the exact text that was kept) as feedback.
      const storedPayload = suggestion.payload as Record<string, unknown>;
      const storedSlice = {
        replyBody: storedPayload.replyBody,
        suggestedSteps: storedPayload.suggestedSteps,
        citationChunkIds: storedPayload.citationChunkIds,
      };
      const rawFinal =
        input.action === "EDITED"
          ? draftReplyDecisionSchema.safeParse(input.finalPayload)
          : draftReplyDecisionSchema.safeParse(storedSlice);
      if (!rawFinal.success) {
        throw apiErrors.validation(
          rawFinal.error.issues.map((issue) => ({
            path: `finalPayload.${issue.path.join(".")}`,
            message: issue.message,
          })),
        );
      }
      finalPayload = rawFinal.data;
      const original = draftReplyDecisionSchema.safeParse(storedSlice);
      action =
        original.success &&
        JSON.stringify(rawFinal.data) === JSON.stringify(original.data)
          ? "ACCEPTED"
          : "EDITED";
    } else {
      throw apiErrors.conflict("That AI suggestion cannot be applied.");
    }
  }

  const decidedAt = new Date();
  await prisma.$transaction([
    prisma.aiSuggestion.update({
      where: { id: suggestion.id },
      data: {
        status: action === "REJECTED" ? "REJECTED" : "APPLIED",
        decidedById: user.id,
        decidedAt,
      },
    }),
    prisma.aiFeedback.create({
      data: {
        suggestionId: suggestion.id,
        ticketId,
        actorId: user.id,
        action,
        finalPayload: finalPayload ?? undefined,
        note: input.note ?? null,
      },
    }),
  ]);

  // Re-read so the response includes the feedback row just created.
  return prisma.aiSuggestion.findUniqueOrThrow({
    where: { id: suggestion.id },
    select: suggestionSelect,
  });
}
