import { z } from "zod";

import { prisma } from "../prisma";
import type { AiConfig } from "./config";
import type { SessionUser } from "../guards";
import { createTicket } from "../services/tickets";
import { ticketScopeFor } from "../services/ticket-access";
import { retrieveForQuestion } from "./retrieval";
import { createTicketSchema } from "../validation";

/**
 * The agent's tool registry. The model may only *request* these tools; this
 * module validates the arguments and checks authorization against the
 * authenticated user before anything executes. Denied or invalid requests
 * come back as structured DENIED/FAILED results for the model — they never
 * throw ticket content across an access boundary, and the caller (a human
 * or the eval suites) can audit every attempt via AiToolCall rows.
 */

export type ToolStatus = "SUCCEEDED" | "DENIED" | "FAILED" | "PENDING_CONFIRMATION";

export type ToolResult = {
  toolName: string;
  status: ToolStatus;
  output: unknown;
};

export type ToolDefinition = {
  name: string;
  description: string;
  requiresConfirmation?: boolean;
  schema: z.ZodTypeAny;
};

export const toolDefinitions: Record<string, ToolDefinition> = {
  search_knowledge_base: {
    name: "search_knowledge_base",
    description:
      "Search published knowledge articles. Args: {query: string}. Returns matching excerpts with titles.",
    schema: z.strictObject({
      query: z.string().trim().min(3).max(500),
    }),
  },
  get_ticket_status: {
    name: "get_ticket_status",
    description:
      "Get the status, priority and subject of a ticket the user may see. Args: {ticketId: string}.",
    schema: z.strictObject({
      ticketId: z.string().trim().min(1).max(60),
    }),
  },
  get_ticket_details: {
    name: "get_ticket_details",
    description:
      "Get subject, status, priority and a truncated description of a ticket the user may see. Args: {ticketId: string}.",
    schema: z.strictObject({
      ticketId: z.string().trim().min(1).max(60),
    }),
  },
  search_similar_tickets: {
    name: "search_similar_tickets",
    description:
      "Keyword-search tickets the user may see for similar past issues. Args: {query: string}. Returns up to 5 tickets, resolved ones first.",
    schema: z.strictObject({
      query: z.string().trim().min(3).max(500),
    }),
  },
  create_support_ticket: {
    name: "create_support_ticket",
    description:
      "Create a new support ticket for the signed-in customer. Args: {subject: string, description: string}. Requires explicit user confirmation before execution.",
    requiresConfirmation: true,
    schema: z.strictObject({
      subject: z.string().trim().min(3).max(120),
      description: z.string().trim().min(10).max(5_000),
    }),
  },
  suggest_escalation: {
    name: "suggest_escalation",
    description:
      "Recommend that a ticket be escalated to a human. This only produces a recommendation — it does not change the ticket. Args: {ticketId: string, reason: string}.",
    schema: z.strictObject({
      ticketId: z.string().trim().min(1).max(60),
      reason: z.string().trim().min(3).max(500),
    }),
  },
};

export type AgentToolDeps = {
  retrieve?: typeof retrieveForQuestion;
};

function denied(toolName: string, message: string): ToolResult {
  return { toolName, status: "DENIED", output: { error: message } };
}

export async function executeTool(
  user: SessionUser,
  config: AiConfig,
  toolName: string,
  rawArgs: unknown,
  deps: AgentToolDeps = {},
): Promise<ToolResult> {
  const definition = toolDefinitions[toolName];
  if (!definition) {
    return denied(toolName, "Unknown tool.");
  }

  const parsed = definition.schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      toolName,
      status: "DENIED",
      output: {
        error: "Invalid tool arguments.",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
    };
  }
  const args = parsed.data as Record<string, unknown>;

  try {
    switch (toolName) {
      case "search_knowledge_base": {
        const retrieve = deps.retrieve ?? retrieveForQuestion;
        const chunks = await retrieve(String(args.query), config);
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            results: chunks.map((c) => ({
              title: c.title,
              heading: c.heading,
              slug: c.slug,
              excerpt: c.content.slice(0, 600),
            })),
          },
        };
      }

      case "get_ticket_status": {
        const ticket = await loadScopedTicket(user, String(args.ticketId));
        if (!ticket) return denied(toolName, "That ticket is not available to you.");
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            ticketId: ticket.id,
            subject: ticket.subject,
            status: ticket.status,
            priority: ticket.priority,
            createdAt: ticket.createdAt,
            updatedAt: ticket.updatedAt,
          },
        };
      }

      case "get_ticket_details": {
        const ticket = await loadScopedTicket(user, String(args.ticketId));
        if (!ticket) return denied(toolName, "That ticket is not available to you.");
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            ticketId: ticket.id,
            subject: ticket.subject,
            status: ticket.status,
            priority: ticket.priority,
            description: ticket.description.slice(0, 1_000),
            createdAt: ticket.createdAt,
            updatedAt: ticket.updatedAt,
          },
        };
      }

      case "search_similar_tickets": {
        const query = String(args.query);
        const words = query.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
        if (!words.length) {
          return denied(toolName, "Give a few more detail words to search by.");
        }
        const where = {
          ...ticketScopeFor(user),
          OR: words.flatMap((word) => [
            { subject: { contains: word, mode: "insensitive" as const } },
            { description: { contains: word, mode: "insensitive" as const } },
          ]),
        };
        const rows = await prisma.ticket.findMany({
          where,
          orderBy: { updatedAt: "desc" },
          take: 10,
          select: {
            id: true,
            subject: true,
            status: true,
            priority: true,
            updatedAt: true,
          },
        });
        const rank = (status: string) =>
          status === "RESOLVED" || status === "CLOSED" ? 0 : 1;
        rows.sort((a, b) => rank(a.status) - rank(b.status));
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            results: rows.slice(0, 5).map((r) => ({
              ticketId: r.id,
              subject: r.subject,
              status: r.status,
              priority: r.priority,
              updatedAt: r.updatedAt,
            })),
          },
        };
      }

      case "create_support_ticket": {
        if (user.role !== "CUSTOMER") {
          return denied(
            toolName,
            "Support tickets are created for customers; staff should use the ticket workspace.",
          );
        }
        const input = createTicketSchema.parse({
          subject: args.subject,
          description: args.description,
          priority: "MEDIUM",
          tagIds: [],
        });
        const created = await createTicket(user.id, input);
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            ticketId: created.id,
            subject: created.subject,
            status: created.status,
          },
        };
      }

      case "suggest_escalation": {
        if (user.role === "CUSTOMER") {
          const ticket = await loadScopedTicket(user, String(args.ticketId));
          if (!ticket) return denied(toolName, "That ticket is not available to you.");
        }
        return {
          toolName,
          status: "SUCCEEDED",
          output: {
            recommendation:
              "Escalation recommended to a human support specialist. A human will review this conversation; no ticket changes were made automatically.",
            reason: String(args.reason),
          },
        };
      }

      default:
        return denied(toolName, "Unknown tool.");
    }
  } catch {
    return {
      toolName,
      status: "FAILED",
      output: { error: "The tool could not complete the request." },
    };
  }
}

async function loadScopedTicket(user: SessionUser, ticketId: string) {
  return prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScopeFor(user) },
    select: {
      id: true,
      subject: true,
      description: true,
      status: true,
      priority: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
