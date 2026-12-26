import {
  EMBEDDING_DIMENSIONS,
  type EmbeddingProvider,
  type EmbeddingTask,
} from "./embedding-provider";

/**
 * Deterministic lexical embedding for tests and offline demos: tokens are
 * hashed (FNV-1a) into a bag-of-words vector, L2-normalized. Cosine
 * similarity then reflects shared vocabulary — no network, no API key, and
 * fully reproducible. It is NOT semantic; production retrieval must use a
 * real embedding model, and vectors from different providers must never be
 * mixed in the same index.
 */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = "mock";
  readonly model = "supportdesk-deterministic-mock-embedding";
  readonly dimensions: number;

  constructor(dimensions: number = EMBEDDING_DIMENSIONS) {
    this.dimensions = dimensions;
  }

  async embedText(text: string, _task: EmbeddingTask): Promise<number[]> {
    void _task;
    return this.embed(text);
  }

  async embedTexts(texts: string[], _task: EmbeddingTask): Promise<number[][]> {
    void _task;
    return texts.map((text) => this.embed(text));
  }

  private embed(text: string): number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    for (const token of tokens) {
      vector[fnv1a(token) % this.dimensions] += 1;
    }
    const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
    if (norm === 0) return vector;
    return vector.map((v) => v / norm);
  }
}

function fnv1a(token: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export type { EmbeddingTask };
