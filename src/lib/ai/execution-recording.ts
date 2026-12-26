import { prisma } from "../prisma";
import { AiError } from "./errors";
import type { ProviderUsage } from "./provider";

export type AiExecutionStart = {
  actorId: string;
  ticketId?: string;
  provider: string;
  model: string;
  workflow: string;
  promptVersion: string;
};

/**
 * Shared AiExecution bookkeeping for every workflow. Records only metadata
 * (workflow, model, prompt version, timing, usage, error category) — never
 * prompt or output content.
 */
export async function startAiExecution(input: AiExecutionStart) {
  const startedAt = new Date();
  const execution = await prisma.aiExecution.create({
    data: {
      actorId: input.actorId,
      ticketId: input.ticketId ?? null,
      provider: input.provider,
      model: input.model,
      workflow: input.workflow,
      promptVersion: input.promptVersion,
      status: "PENDING",
      startedAt,
    },
    select: { id: true },
  });
  return { id: execution.id, startedAt };
}

export async function succeedAiExecution(
  executionId: string,
  startedAt: Date,
  result: { model: string; usage: ProviderUsage },
): Promise<void> {
  const completedAt = new Date();
  await prisma.aiExecution.update({
    where: { id: executionId },
    data: {
      status: "SUCCEEDED",
      model: result.model,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      durationMs: completedAt.getTime() - startedAt.getTime(),
      completedAt,
    },
  });
}

export async function failAiExecution(
  executionId: string,
  startedAt: Date,
  error: unknown,
): Promise<void> {
  const completedAt = new Date();
  await prisma.aiExecution.update({
    where: { id: executionId },
    data: {
      status: "FAILED",
      errorCategory: error instanceof AiError ? error.category : "INTERNAL",
      durationMs: completedAt.getTime() - startedAt.getTime(),
      completedAt,
    },
  });
}
