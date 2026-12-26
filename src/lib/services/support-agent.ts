import { Prisma } from "../../generated/prisma/client";
import { apiErrors } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import { getAiConfig, type AiConfig } from "../ai/config";
import {
  executeTool,
  toolDefinitions,
  type ToolResult,
} from "../ai/agent-tools";
import {
  runSupportAgentTurn,
  type AgentHistoryMessage,
} from "../ai/support-agent";
import type { LLMProvider } from "../ai/provider";
import type { EmbeddingProvider } from "../ai/embedding-provider";

const CONFIRM_PATTERN = /^\W*(yes|confirm|confirmed|correct|go ahead|create it|please do)\b/i;
const DECLINE_PATTERN = /^\W*(no|cancel|stop|don't|do not|wait)\b/i;

type PendingTool = { toolName: string; args: unknown };

function parsePendingTool(value: unknown): PendingTool | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Partial<PendingTool>;
  return typeof candidate.toolName === "string" && candidate.toolName in toolDefinitions
    ? { toolName: candidate.toolName, args: candidate.args ?? {} }
    : null;
}

/**
 * One chat turn. Conversation ownership is enforced here; tool execution is
 * delegated to the registry executor wrapped with AiToolCall audit rows.
 * A pending confirmation only executes after the user's explicit yes in a
 * later message — the model's own words can never authorize it.
 */
export async function sendAgentChatMessage(
  user: SessionUser,
  input: { conversationId?: string; message: string },
  config?: AiConfig,
  deps: {
    llmProvider?: LLMProvider;
    embeddingProvider?: EmbeddingProvider;
    executeTool?: (
      u: SessionUser,
      c: AiConfig,
      name: string,
      args: unknown,
    ) => Promise<ToolResult>;
  } = {},
) {
  let conversation: { id: string; pendingTool: unknown };
  if (input.conversationId) {
    const found = await prisma.aiConversation.findFirst({
      where: { id: input.conversationId, userId: user.id },
      select: { id: true, pendingTool: true },
    });
    if (!found) {
      throw apiErrors.notFound("That conversation could not be found.");
    }
    conversation = found;
  } else {
    conversation = await prisma.aiConversation.create({
      data: { userId: user.id },
      select: { id: true, pendingTool: true },
    });
  }

  await prisma.aiMessage.create({
    data: { conversationId: conversation.id, role: "USER", content: input.message },
  });

  const resolvedConfig = config ?? getAiConfig();
  const exec = deps.executeTool ?? executeTool;

  async function loggedExecute(
    toolName: string,
    args: unknown,
    executionId?: string,
  ): Promise<ToolResult> {
    const started = Date.now();
    const result = await exec(user, resolvedConfig, toolName, args);
    await prisma.aiToolCall.create({
      data: {
        conversationId: conversation.id,
        executionId: executionId ?? null,
        actorId: user.id,
        toolName,
        arguments: (args ?? {}) as never,
        status: result.status,
        durationMs: Date.now() - started,
      },
    });
    return result;
  }

  const history: AgentHistoryMessage[] = (
    await prisma.aiMessage.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "asc" },
      take: 40,
      select: { role: true, content: true },
    })
  ).map((m) => ({ role: m.role, content: m.content }));

  let pending = parsePendingTool(conversation.pendingTool);
  if (pending && CONFIRM_PATTERN.test(input.message.trim())) {
    const confirmed = pending;
    await prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { pendingTool: Prisma.JsonNull },
    });
    const result = await loggedExecute(confirmed.toolName, confirmed.args);
    history.push({
      role: "SYSTEM",
      content: `Confirmed tool ${confirmed.toolName} executed with status ${result.status}: ${JSON.stringify(result.output).slice(0, 1500)}`,
    });
    pending = null;
  } else if (pending && DECLINE_PATTERN.test(input.message.trim())) {
    history.push({
      role: "SYSTEM",
      content: `The user declined the pending ${pending.toolName} action. Do not execute it.`,
    });
    await prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { pendingTool: Prisma.JsonNull },
    });
    pending = null;
  }

  const turn = await runSupportAgentTurn(
    user.id,
    history,
    (toolName, args) => loggedExecute(toolName, args),
    resolvedConfig,
    deps.llmProvider ? { llmProvider: deps.llmProvider } : {},
  );

  await prisma.aiMessage.create({
    data: {
      conversationId: conversation.id,
      role: "ASSISTANT",
      content: turn.text,
    },
  });
  await prisma.aiConversation.update({
    where: { id: conversation.id },
    data: {
      pendingTool: turn.pendingConfirmation
        ? (turn.pendingConfirmation as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      updatedAt: new Date(),
    },
  });

  // The workflow logs pending-confirmation attempts itself through the
  // executor summary; persist that audit row here where the DB is known.
  if (turn.pendingConfirmation) {
    await prisma.aiToolCall.create({
      data: {
        conversationId: conversation.id,
        executionId: turn.executionId,
        actorId: user.id,
        toolName: turn.pendingConfirmation.toolName,
        arguments: (turn.pendingConfirmation.args ?? {}) as never,
        status: "PENDING_CONFIRMATION",
      },
    });
  }

  return {
    conversationId: conversation.id,
    message: turn.text,
    escalated: turn.escalated,
    pendingConfirmation: Boolean(turn.pendingConfirmation),
  };
}

export async function listAgentConversations(user: SessionUser) {
  return prisma.aiConversation.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
      pendingTool: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { content: true, role: true, createdAt: true },
      },
    },
  });
}

export async function getAgentConversation(user: SessionUser, conversationId: string) {
  const conversation = await prisma.aiConversation.findFirst({
    where: { id: conversationId, userId: user.id },
    select: {
      id: true,
      pendingTool: true,
      createdAt: true,
      updatedAt: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, content: true, createdAt: true },
      },
    },
  });
  if (!conversation) {
    throw apiErrors.notFound("That conversation could not be found.");
  }
  return conversation;
}
