export type EmbeddingTask = "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT";

/**
 * Embedding contract, mirroring LLMProvider: application code depends on
 * this interface, never on a vendor. Every returned vector has exactly
 * `dimensions` components (768 today — see ArticleChunk.vector(768)).
 */
export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  embedText(text: string, task: EmbeddingTask): Promise<number[]>;
  embedTexts(texts: string[], task: EmbeddingTask): Promise<number[][]>;
}

export const EMBEDDING_DIMENSIONS = 768;

export function formatVector(values: readonly number[]): string {
  return `[${values.join(",")}]`;
}

export function assertEmbeddingDimensions(
  values: readonly number[],
  dimensions: number,
): void {
  if (values.length !== dimensions) {
    throw new Error(
      `Embedding has ${values.length} dimensions, expected ${dimensions}.`,
    );
  }
}
