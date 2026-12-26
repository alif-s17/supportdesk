import { AiError } from "./errors";
import { GeminiEmbeddingProvider } from "./gemini-embedding-provider";
import { GeminiProvider } from "./gemini-provider";
import { MockEmbeddingProvider } from "./mock-embedding-provider";
import { MockLLMProvider } from "./mock-provider";
import type { EmbeddingProvider } from "./embedding-provider";
import type { LLMProvider } from "./provider";
import type { AiConfig } from "./config";

export function createLlmProvider(config: AiConfig): LLMProvider {
  switch (config.AI_PROVIDER) {
    case "mock":
      return new MockLLMProvider();
    case "gemini":
      return new GeminiProvider(config);
    default:
      throw new AiError("CONFIGURATION", "The configured AI provider is unsupported.");
  }
}

export function createEmbeddingProvider(config: AiConfig): EmbeddingProvider {
  switch (config.AI_PROVIDER) {
    case "mock":
      return new MockEmbeddingProvider(config.AI_EMBEDDING_DIMENSIONS);
    case "gemini":
      return new GeminiEmbeddingProvider(config);
    default:
      throw new AiError("CONFIGURATION", "The configured embedding provider is unsupported.");
  }
}
