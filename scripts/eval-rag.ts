import "dotenv/config";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { getAiConfig } from "../src/lib/ai/config";
import { finishEvaluationRun, startEvaluationRun } from "../src/lib/ai/evaluation";
import { runRagAnswerWorkflow } from "../src/lib/ai/rag-answer";
import { retrieveForQuestion } from "../src/lib/ai/retrieval";
import { prisma } from "../src/lib/prisma";

/**
 * Repeatable RAG evaluation over a versioned JSONL dataset.
 *
 * Default mode measures retrieval only (Recall@k, MRR, retrieval-level
 * abstention on unanswerable questions) — one embedding call per question,
 * no answer-generation cost. Pass --answer to also run the full answer
 * workflow and measure answer-level abstention.
 *
 * Usage: npm run eval:rag [-- --answer] [-- --dataset=ai-evaluation/datasets/rag-v1.jsonl]
 */
type EvalCase = {
  id: string;
  question: string;
  relevantSlugs: string[];
  answerable: boolean;
};

async function main() {
  const args = process.argv.slice(2);
  const withAnswers = args.includes("--answer");
  const datasetArg = args.find((a) => a.startsWith("--dataset="))?.split("=")[1];
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const datasetPath = datasetArg ?? join(root, "ai-evaluation/datasets/rag-v1.jsonl");

  const raw = await readFile(datasetPath, "utf8");
  const cases = raw
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as EvalCase);

  const baseConfig = getAiConfig();
  const config = withAnswers ? { ...baseConfig, AI_ENABLED: true } : baseConfig;
  const actor = withAnswers
    ? await prisma.user.findFirst({
        where: { role: "ADMIN" },
        select: { id: true },
      })
    : null;
  if (withAnswers && !actor) throw new Error("No admin user found for answer-mode executions.");

  const run = await startEvaluationRun(config, {
    dataset: "rag-v1",
    workflow: "rag-answer",
    promptVersion: "1",
    extraConfig: { mode: withAnswers ? "retrieval+answer" : "retrieval-only" },
  });

  const results = [];
  for (const testCase of cases) {
    const retrieved = await retrieveForQuestion(testCase.question, config);
    const rankedSlugs = retrieved.map((c) => c.slug);
    const firstRelevantRank = testCase.answerable
      ? rankedSlugs.findIndex((slug) => testCase.relevantSlugs.includes(slug))
      : -1;

    let answerAbstained: boolean | null = null;
    let answerError: string | null = null;
    if (withAnswers && actor) {
      try {
        const answer = await runRagAnswerWorkflow(actor.id, testCase.question, config);
        answerAbstained = answer.abstained;
      } catch (error) {
        answerError =
          error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        console.log(`${testCase.id} answer call failed: ${answerError}`);
      }
      // Pace calls so free-tier per-minute provider limits are less likely
      // to abort the whole run; a failure is recorded per case instead.
      await new Promise((resolve) => setTimeout(resolve, 1_500));
    }

    results.push({
      id: testCase.id,
      answerable: testCase.answerable,
      retrievedSlugs: rankedSlugs,
      topSimilarity: retrieved[0]?.similarity ?? null,
      firstRelevantRank: firstRelevantRank >= 0 ? firstRelevantRank + 1 : null,
      retrievalAbstained: retrieved.length === 0,
      answerAbstained,
      answerError,
    });
    console.log(
      `${testCase.id} answerable=${testCase.answerable} rank=${firstRelevantRank + 1 || "-"} top=${retrieved[0]?.slug ?? "(none)"}`,
    );
  }

  const answerable = results.filter((r) => r.answerable);
  const unanswerable = results.filter((r) => !r.answerable);
  const recallAtK = answerable.length
    ? answerable.filter((r) => r.firstRelevantRank !== null).length / answerable.length
    : 0;
  const mrr = answerable.length
    ? answerable.reduce((sum, r) => sum + (r.firstRelevantRank ? 1 / r.firstRelevantRank : 0), 0) /
      answerable.length
    : 0;
  const retrievalAbstention = unanswerable.length
    ? unanswerable.filter((r) => r.retrievalAbstained).length / unanswerable.length
    : 0;
  const answerResults = results.filter((r) => r.answerAbstained !== null);
  const answerAbstention = answerResults.length
    ? answerResults.filter((r) => !r.answerable === r.answerAbstained).length /
      answerResults.length
    : null;
  const answeredAnswerable = answerable.filter((r) => r.answerAbstained !== null);
  const falseAbstention = answeredAnswerable.length
    ? answeredAnswerable.filter((r) => r.answerAbstained === true).length /
      answeredAnswerable.length
    : 0;

  const summary = {
    dataset: datasetPath,
    cases: cases.length,
    mode: withAnswers ? "retrieval+answer" : "retrieval-only",
    config: {
      provider: config.AI_PROVIDER,
      llmModel: config.AI_MODEL,
      embeddingModel: config.AI_EMBEDDING_MODEL,
      topK: config.AI_RAG_TOP_K,
      minSimilarity: config.AI_RAG_MIN_SIMILARITY,
      promptVersion: "1",
    },
    evaluatedAt: new Date().toISOString(),
    metrics: {
      recallAtK: Number(recallAtK.toFixed(3)),
      mrr: Number(mrr.toFixed(3)),
      retrievalAbstentionOnUnanswerable: Number(retrievalAbstention.toFixed(3)),
      ...(answerAbstention !== null
        ? { abstentionCorrectness: Number(answerAbstention.toFixed(3)) }
        : {}),
      falseAbstentionOnAnswerable: Number(falseAbstention.toFixed(3)),
      answerErrors: results.filter((r) => r.answerError).length,
    },
  };

  await finishEvaluationRun(run.id, "SUCCEEDED", summary.metrics);

  const resultsDir = join(root, "ai-evaluation/results");
  await mkdir(resultsDir, { recursive: true });
  const outPath = join(resultsDir, `rag-${Date.now()}.json`);
  await writeFile(outPath, JSON.stringify({ summary, results }, null, 2));
  console.log("\n" + JSON.stringify(summary, null, 2));
  console.log(`\nFull results written to ${outPath}`);
}

main()
  .catch((error) => {
    console.error("RAG evaluation failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
