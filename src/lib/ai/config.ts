import { z } from "zod";

import { AiError } from "./errors";

const aiEnvironmentSchema = z.object({
  AI_ENABLED: z.stringbool().default(false),
  AI_PROVIDER: z.enum(["mock", "gemini"]).default("gemini"),
  AI_MODEL: z.string().trim().min(1).max(120).default("gemini-3.5-flash-lite"),
  AI_API_KEY: z.string().trim().optional(),
  AI_BASE_URL: z
    .url()
    .refine((value) => {
      const { protocol, hostname } = new URL(value);
      return (
        protocol === "https:" ||
        (protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(hostname))
      );
    }, "AI_BASE_URL must use HTTPS, except for a local development endpoint.")
    .default("https://generativelanguage.googleapis.com/v1beta"),
  AI_TIMEOUT_MS: z.coerce.number().int().min(250).max(30_000).default(8_000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(2).default(1),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(32).max(2_000).default(1_024),
  AI_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).max(120).default(10),
  AI_EMBEDDING_MODEL: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .default("gemini-embedding-001"),
  // Must match the vector(768) column in prisma/schema.prisma; changing it
  // requires a migration and a full re-index.
  AI_EMBEDDING_DIMENSIONS: z.coerce
    .number()
    .int()
    .refine((value) => value === 768, {
      message: "AI_EMBEDDING_DIMENSIONS must be 768 (the ArticleChunk.vector column size).",
    })
    .default(768),
  AI_RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
  // Default tuned on ai-evaluation rag-v1 (19 cases): answerable top
  // similarities were >= 0.685, off-topic ones 0.57-0.68. 0.5 keeps recall
  // headroom while dropping the weakest junk; the LLM abstention layer
  // handles the rest. Re-tune as the dataset grows.
  AI_RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.5),
  // Comma-separated workflow names to disable individually (e.g.
  // "rag-answer,draft-reply") without turning off all AI. Empty = none.
  AI_DISABLED_WORKFLOWS: z.string().trim().max(500).default(""),
  // Per-user monthly token budget across workflows; 0 = unlimited.
  AI_MONTHLY_TOKEN_BUDGET: z.coerce.number().int().min(0).max(100_000_000).default(0),
  AI_LOG_RETENTION_DAYS: z.coerce.number().int().min(1).max(3_650).default(90),
  // Optional blended token price in micro-USD per 1k tokens for cost
  // estimates on the dashboard. 0 = unpriced (dashboard shows tokens only
  // and labels cost as not configured, never invents a price).
  AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: z.coerce
    .number()
    .int()
    .min(0)
    .max(10_000_000)
    .default(0),
});

export type AiConfig = z.infer<typeof aiEnvironmentSchema>;

export function getAiConfig(
  env: Record<string, string | undefined> = process.env,
): AiConfig {
  const parsed = aiEnvironmentSchema.safeParse(env);
  if (!parsed.success) {
    throw new AiError(
      "CONFIGURATION",
      `Invalid AI configuration: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
      { cause: parsed.error },
    );
  }

  return parsed.data;
}

export function assertAiEnabled(config: AiConfig, workflow?: string): void {
  if (!config.AI_ENABLED) {
    throw new AiError("DISABLED", "AI features are currently disabled.");
  }
  if (workflow && disabledWorkflows(config).includes(workflow)) {
    throw new AiError("DISABLED", `The ${workflow} AI feature is currently disabled.`);
  }
}

export function disabledWorkflows(config: AiConfig): string[] {
  return config.AI_DISABLED_WORKFLOWS.split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}
