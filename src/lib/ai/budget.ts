import { prisma } from "../prisma";
import type { AiConfig } from "./config";
import { AiError } from "./errors";

/**
 * Per-user monthly token budget (AI_MONTHLY_TOKEN_BUDGET, 0 = unlimited).
 * Sums recorded input+output tokens for the actor's executions started this
 * calendar month. Checked before generation routes spend provider calls;
 * a blocked request raises no execution row (nothing was spent).
 */
export async function enforceMonthlyTokenBudget(
  actorId: string,
  config: AiConfig,
): Promise<void> {
  if (!config.AI_MONTHLY_TOKEN_BUDGET) return;

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const totals = await prisma.aiExecution.aggregate({
    where: { actorId, startedAt: { gte: monthStart } },
    _sum: { inputTokens: true, outputTokens: true },
  });
  const used = (totals._sum.inputTokens ?? 0) + (totals._sum.outputTokens ?? 0);
  if (used >= config.AI_MONTHLY_TOKEN_BUDGET) {
    throw new AiError(
      "RATE_LIMIT",
      "Your monthly AI usage budget has been reached. AI assistance is paused until next month or the budget is raised by an administrator.",
    );
  }
}
