import "dotenv/config";

import { getAiConfig } from "../src/lib/ai/config";
import { prisma } from "../src/lib/prisma";

/**
 * Data-retention pruning for AI logs (Phase 6). Deletes, older than
 * AI_LOG_RETENTION_DAYS (default 90):
 *   - AiExecution rows (suggestions keep their payloads with a null
 *     execution link; feedback/evaluation signals are retained longer by
 *     design — they carry no prompt/output text)
 *   - AiToolCall rows not attached to a live conversation cleanup below
 *   - AiConversation rows (transcripts cascade-delete with them)
 *
 * Dry run by default; pass --apply to delete.
 * Usage: npm run ai:prune-logs [-- --apply] [-- --days=30]
 */
async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const daysArg = args.find((a) => a.startsWith("--days="))?.split("=")[1];
  const days = daysArg ? Number(daysArg) : getAiConfig().AI_LOG_RETENTION_DAYS;
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("--days must be a positive integer.");
  }
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [executions, toolCalls, conversations] = await Promise.all([
    prisma.aiExecution.count({ where: { startedAt: { lt: cutoff } } }),
    prisma.aiToolCall.count({ where: { createdAt: { lt: cutoff } } }),
    prisma.aiConversation.count({ where: { updatedAt: { lt: cutoff } } }),
  ]);

  console.log(
    `${apply ? "Deleting" : "Would delete"} before ${cutoff.toISOString()}: ` +
      `${executions} executions, ${toolCalls} tool calls, ${conversations} conversations.`,
  );
  if (!apply) {
    console.log("Dry run only — pass --apply to delete.");
    return;
  }

  const [deletedExecutions, deletedToolCalls, deletedConversations] =
    await prisma.$transaction([
      prisma.aiExecution.deleteMany({ where: { startedAt: { lt: cutoff } } }),
      prisma.aiToolCall.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      prisma.aiConversation.deleteMany({ where: { updatedAt: { lt: cutoff } } }),
    ]);
  console.log(
    `Deleted ${deletedExecutions.count} executions, ${deletedToolCalls.count} tool calls, ${deletedConversations.count} conversations.`,
  );
}

main()
  .catch((error) => {
    console.error("Prune failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
