import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import type { AiConfig } from "./config";

/** Shared bookkeeping for evaluation runners (Phase 5). */
export async function startEvaluationRun(
  config: AiConfig,
  input: {
    dataset: string;
    workflow: string;
    promptVersion: string;
    extraConfig?: Record<string, unknown>;
  },
) {
  return prisma.aiEvaluationRun.create({
    data: {
      dataset: input.dataset,
      workflow: input.workflow,
      provider: config.AI_PROVIDER,
      model: config.AI_MODEL,
      promptVersion: input.promptVersion,
      config: {
        embeddingModel: config.AI_EMBEDDING_MODEL,
        topK: config.AI_RAG_TOP_K,
        minSimilarity: config.AI_RAG_MIN_SIMILARITY,
        ...input.extraConfig,
      },
      status: "RUNNING",
    },
    select: { id: true },
  });
}

export async function finishEvaluationRun(
  runId: string,
  status: "SUCCEEDED" | "FAILED",
  metrics?: Record<string, unknown>,
) {
  await prisma.aiEvaluationRun.update({
    where: { id: runId },
    data: {
      status,
      metrics: metrics
        ? (metrics as unknown as Prisma.InputJsonValue)
        : undefined,
      completedAt: new Date(),
    },
  });
}

/** Nearest-rank percentile over a numeric sample; null when empty. */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(rank, sorted.length) - 1];
}
