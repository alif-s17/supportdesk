import { prisma } from "../prisma";
import { getAiConfig } from "../ai/config";
import { percentile } from "../ai/evaluation";

/**
 * Aggregates for the AI observability dashboard. Everything here is computed
 * from recorded executions/feedback/tool calls — measured values only. Cost
 * is an estimate and only shown when the operator configured a blended
 * token price (AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS); otherwise null.
 */
export async function getAiMetricsOverview() {
  const config = getAiConfig();
  const [executions, feedbackWithWorkflow, toolCallGroups, errorGroups, runs] =
    await Promise.all([
      prisma.aiExecution.findMany({
        orderBy: { startedAt: "desc" },
        take: 500,
        select: {
          workflow: true,
          status: true,
          durationMs: true,
          inputTokens: true,
          outputTokens: true,
          errorCategory: true,
          model: true,
          provider: true,
          promptVersion: true,
          startedAt: true,
        },
      }),
      prisma.aiSuggestion.findMany({
        where: { feedback: { isNot: null } },
        take: 1_000,
        select: { workflow: true, feedback: { select: { action: true } } },
      }),
      prisma.aiToolCall.groupBy({
        by: ["toolName", "status"],
        _count: { _all: true },
      }),
      prisma.aiExecution.groupBy({
        by: ["errorCategory"],
        _count: { _all: true },
      }),
      prisma.aiEvaluationRun.findMany({
        orderBy: { startedAt: "desc" },
        take: 10,
      }),
    ]);

  const byWorkflow = new Map<
    string,
    { total: number; succeeded: number; failed: number; durations: number[] }
  >();
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  for (const execution of executions) {
    const entry = byWorkflow.get(execution.workflow) ?? {
      total: 0,
      succeeded: 0,
      failed: 0,
      durations: [] as number[],
    };
    entry.total += 1;
    if (execution.status === "SUCCEEDED") entry.succeeded += 1;
    if (execution.status === "FAILED") entry.failed += 1;
    if (execution.durationMs !== null) entry.durations.push(execution.durationMs);
    byWorkflow.set(execution.workflow, entry);
    totalInputTokens += execution.inputTokens ?? 0;
    totalOutputTokens += execution.outputTokens ?? 0;
  }

  const feedbackByWorkflow = new Map<
    string,
    { accepted: number; edited: number; rejected: number }
  >();
  for (const row of feedbackWithWorkflow) {
    const entry = feedbackByWorkflow.get(row.workflow) ?? {
      accepted: 0,
      edited: 0,
      rejected: 0,
    };
    const action = row.feedback?.action;
    if (action === "ACCEPTED") entry.accepted += 1;
    if (action === "EDITED") entry.edited += 1;
    if (action === "REJECTED") entry.rejected += 1;
    feedbackByWorkflow.set(row.workflow, entry);
  }

  const totalTokens = totalInputTokens + totalOutputTokens;
  const priceConfigured = config.AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS > 0;

  return {
    generatedAt: new Date().toISOString(),
    executionsSampled: executions.length,
    workflows: [...byWorkflow.entries()].map(([workflow, stats]) => ({
      workflow,
      total: stats.total,
      succeeded: stats.succeeded,
      failed: stats.failed,
      successRate: stats.total ? stats.succeeded / stats.total : 0,
      p50Ms: percentile(stats.durations, 50),
      p95Ms: percentile(stats.durations, 95),
    })),
    tokens: {
      input: totalInputTokens,
      output: totalOutputTokens,
      total: totalTokens,
      estimatedCostMicroUsd: priceConfigured
        ? Math.round((totalTokens / 1_000) * config.AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS)
        : null,
      costConfigured: priceConfigured,
    },
    errorCategories: errorGroups
      .filter((row) => row.errorCategory)
      .map((row) => ({ category: row.errorCategory as string, count: row._count._all })),
    feedback: [...feedbackByWorkflow.entries()].map(([workflow, counts]) => {
      const decided = counts.accepted + counts.edited + counts.rejected;
      return {
        workflow,
        ...counts,
        correctionRate: decided ? (counts.edited + counts.rejected) / decided : 0,
      };
    }),
    toolCalls: toolCallGroups.map((row) => ({
      toolName: row.toolName,
      status: row.status,
      count: row._count._all,
    })),
    evaluationRuns: runs,
    recentExecutions: executions.slice(0, 10),
  };
}
