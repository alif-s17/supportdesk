import "dotenv/config";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildClassificationPrompt,
  CLASSIFY_TICKET_PROMPT_VERSION,
  classificationSuggestionSchema,
  validateClassification,
} from "../src/lib/ai/classify-ticket";
import { getAiConfig } from "../src/lib/ai/config";
import { finishEvaluationRun, startEvaluationRun } from "../src/lib/ai/evaluation";
import { createLlmProvider } from "../src/lib/ai/provider-factory";
import { prisma } from "../src/lib/prisma";

/**
 * Classification evaluation over ai-evaluation/datasets/classification-v1.jsonl.
 * Uses the identical prompt/schema/validation as the production workflow,
 * but calls the provider directly (no per-case AiSuggestion rows).
 * Metrics: category accuracy, macro-F1 over categories, priority accuracy,
 * invalid-output rate. Persists an AiEvaluationRun.
 *
 * Usage: npm run eval:classify
 */
type EvalCase = {
  id: string;
  subject: string;
  description: string;
  expectedCategory: string | null;
  expectedPriority: string;
  expectedTags: string[];
};

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const datasetPath = join(root, "ai-evaluation/datasets/classification-v1.jsonl");
  const cases = (await readFile(datasetPath, "utf8"))
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as EvalCase);

  const config = getAiConfig();
  const [categories, tags] = await Promise.all([
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
    prisma.tag.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);
  const categoryNames = categories.map((c) => c.name);
  const tagNames = tags.map((t) => t.name);
  const provider = createLlmProvider(config);

  const run = await startEvaluationRun(config, {
    dataset: "classification-v1",
    workflow: "classify-ticket",
    promptVersion: CLASSIFY_TICKET_PROMPT_VERSION,
  });

  const results: Array<Record<string, unknown>> = [];
  let categoryCorrect = 0;
  let priorityCorrect = 0;
  let invalidOutputs = 0;
  const perClass = new Map<string, { tp: number; fp: number; fn: number }>();
  const bump = (name: string) => {
    if (!perClass.has(name)) perClass.set(name, { tp: 0, fp: 0, fn: 0 });
    return perClass.get(name)!;
  };

  try {
    for (const testCase of cases) {
      const prompt = buildClassificationPrompt({
        ticketId: "eval",
        subject: testCase.subject,
        description: testCase.description,
        categories: categoryNames,
        tags: tagNames,
      });
      let predicted: ReturnType<typeof validateClassification> | null = null;
      let error: string | null = null;
      let errorCategory: string | null = null;
      try {
        const generated = await provider.generateStructured({
          schemaName: "ticket_classification",
          schema: classificationSuggestionSchema,
          systemPrompt: prompt.systemPrompt,
          userPrompt: prompt.userPrompt,
          maxOutputTokens: config.AI_MAX_OUTPUT_TOKENS,
        });
        predicted = validateClassification(generated.value, categoryNames, tagNames);
      } catch (caseError) {
        error = caseError instanceof Error ? caseError.message : String(caseError);
        errorCategory =
          caseError instanceof Error && "category" in caseError
            ? String((caseError as { category: unknown }).category)
            : "UNKNOWN";
        // Provider-side failures (429/timeout/network) are not invalid
        // model output; they are reported separately below.
        if (errorCategory === "INVALID_OUTPUT") invalidOutputs += 1;
      }

      if (predicted?.categoryName === testCase.expectedCategory) categoryCorrect += 1;
      if (predicted?.priority === testCase.expectedPriority) priorityCorrect += 1;
      if (testCase.expectedCategory) {
        const expected = bump(testCase.expectedCategory);
        if (predicted?.categoryName === testCase.expectedCategory) expected.tp += 1;
        else expected.fn += 1;
      }
      if (predicted?.categoryName && predicted.categoryName !== testCase.expectedCategory) {
        bump(predicted.categoryName).fp += 1;
      }

      results.push({
        id: testCase.id,
        expectedCategory: testCase.expectedCategory,
        predictedCategory: predicted?.categoryName ?? null,
        expectedPriority: testCase.expectedPriority,
        predictedPriority: predicted?.priority ?? null,
        error,
        errorCategory,
      });
      console.log(
        `${testCase.id} expected=${testCase.expectedCategory} predicted=${predicted?.categoryName ?? `(${error ?? "none"})`}`,
      );
      await new Promise((r) => setTimeout(r, 800));
    }

    const f1s = [...perClass.values()].map(({ tp, fp, fn }) => {
      const precision = tp + fp ? tp / (tp + fp) : 0;
      const recall = tp + fn ? tp / (tp + fn) : 0;
      return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    });
    const macroF1 = f1s.length ? f1s.reduce((a, b) => a + b, 0) / f1s.length : 0;

    const completed = results.filter((r) => !r.error).length;
    const providerErrors = results.filter(
      (r) => r.errorCategory && r.errorCategory !== "INVALID_OUTPUT",
    ).length;
    const metrics = {
      cases: cases.length,
      completed,
      categoryAccuracy: Number((categoryCorrect / cases.length).toFixed(3)),
      priorityAccuracy: Number((priorityCorrect / cases.length).toFixed(3)),
      categoryAccuracyCompleted: completed
        ? Number((categoryCorrect / completed).toFixed(3))
        : 0,
      macroF1: Number(macroF1.toFixed(3)),
      invalidOutputRate: Number((invalidOutputs / cases.length).toFixed(3)),
      providerErrorRate: Number((providerErrors / cases.length).toFixed(3)),
    };

    await finishEvaluationRun(run.id, "SUCCEEDED", metrics);
    const resultsDir = join(root, "ai-evaluation/results");
    await mkdir(resultsDir, { recursive: true });
    const outPath = join(resultsDir, `classification-${Date.now()}.json`);
    await writeFile(
      outPath,
      JSON.stringify(
        {
          summary: {
            dataset: "classification-v1",
            evaluatedAt: new Date().toISOString(),
            provider: config.AI_PROVIDER,
            model: config.AI_MODEL,
            promptVersion: CLASSIFY_TICKET_PROMPT_VERSION,
            metrics,
          },
          results,
        },
        null,
        2,
      ),
    );
    console.log("\n" + JSON.stringify(metrics, null, 2));
    console.log(`Full results written to ${outPath}`);
  } catch (error) {
    await finishEvaluationRun(run.id, "FAILED");
    throw error;
  }
}

main()
  .catch((error) => {
    console.error("Classification evaluation failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
