import { z } from "zod";

import type { AiConfig } from "./config";
import { AiError } from "./errors";
import type {
  EmbeddingProvider,
  EmbeddingTask,
} from "./embedding-provider";
import { withProviderRetry } from "./retry";

const batchEmbedResponseSchema = z.object({
  embeddings: z.array(z.object({ values: z.array(z.number()) })),
});

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  readonly model: string;
  readonly dimensions: number;

  constructor(
    private readonly config: AiConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly delay?: (milliseconds: number) => Promise<void>,
  ) {
    if (!config.AI_API_KEY) {
      throw new AiError(
        "CONFIGURATION",
        "AI_API_KEY is required when AI_PROVIDER is gemini.",
      );
    }
    this.model = config.AI_EMBEDDING_MODEL;
    this.dimensions = config.AI_EMBEDDING_DIMENSIONS;
  }

  async embedText(text: string, task: EmbeddingTask): Promise<number[]> {
    const [values] = await this.embedTexts([text], task);
    return values;
  }

  async embedTexts(texts: string[], task: EmbeddingTask): Promise<number[][]> {
    if (texts.length === 0) return [];
    const baseUrl = this.config.AI_BASE_URL.replace(/\/+$/, "");
    const url = `${baseUrl}/models/${encodeURIComponent(this.model)}:batchEmbedContents`;

    return withProviderRetry(
      async () => {
        let response: Response;
        try {
          response = await this.fetchImpl(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": this.config.AI_API_KEY as string,
            },
            body: JSON.stringify({
              requests: texts.map((text) => ({
                model: `models/${this.model}`,
                content: { parts: [{ text }] },
                taskType: task,
                outputDimensionality: this.dimensions,
              })),
            }),
            signal: AbortSignal.timeout(this.config.AI_TIMEOUT_MS),
          });
        } catch (error) {
          const name =
            typeof error === "object" && error !== null && "name" in error
              ? error.name
              : undefined;
          if (name === "TimeoutError" || name === "AbortError") {
            throw new AiError("TIMEOUT", "The Gemini embedding request timed out.", {
              retryable: true,
              cause: error,
            });
          }
          throw new AiError("NETWORK", "Could not reach the Gemini embedding API.", {
            retryable: true,
            cause: error,
          });
        }

        if (!response.ok) {
          const retryable = response.status === 429 || response.status >= 500;
          throw new AiError(
            response.status === 429 ? "RATE_LIMIT" : "PROVIDER",
            "The Gemini embedding API rejected or could not complete the request.",
            { retryable, cause: { status: response.status } },
          );
        }

        const body = await response.json().catch((error: unknown) => {
          throw new AiError(
            "INVALID_RESPONSE",
            "The Gemini embedding API returned an unreadable response.",
            { cause: error },
          );
        });
        const parsed = batchEmbedResponseSchema.safeParse(body);
        if (!parsed.success || parsed.data.embeddings.length !== texts.length) {
          throw new AiError(
            "INVALID_RESPONSE",
            "The Gemini embedding response did not match the requested texts.",
          );
        }
        for (const embedding of parsed.data.embeddings) {
          if (embedding.values.length !== this.dimensions) {
            throw new AiError(
              "INVALID_RESPONSE",
              `Embedding has ${embedding.values.length} dimensions, expected ${this.dimensions}. Re-indexing decides the stored dimension; check AI_EMBEDDING_DIMENSIONS.`,
            );
          }
        }
        return parsed.data.embeddings.map((embedding) => embedding.values);
      },
      this.config.AI_MAX_RETRIES,
      this.delay,
    );
  }
}
