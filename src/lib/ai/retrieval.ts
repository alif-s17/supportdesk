import { prisma } from "../prisma";
import type { AiConfig } from "./config";
import {
  formatVector,
  type EmbeddingProvider,
} from "./embedding-provider";
import { createEmbeddingProvider } from "./provider-factory";

export type RetrievedChunk = {
  chunkId: string;
  articleId: string;
  slug: string;
  title: string;
  heading: string | null;
  content: string;
  similarity: number;
};

type RetrievalRow = {
  chunkId: string;
  articleId: string;
  slug: string;
  title: string;
  heading: string | null;
  content: string;
  distance: number;
};

/**
 * Cosine-similarity search over published articles only, via pgvector
 * (`<=>` is cosine distance; similarity = 1 - distance). The status filter
 * lives in SQL so unpublished content can never leak into results, whatever
 * chunks happen to be stored.
 */
export async function searchByEmbedding(
  queryEmbedding: readonly number[],
  options: { topK: number; minSimilarity: number },
): Promise<RetrievedChunk[]> {
  const vector = formatVector(queryEmbedding);
  const maxDistance = 1 - options.minSimilarity;
  const rows = await prisma.$queryRaw<RetrievalRow[]>`
    SELECT
      c.id AS "chunkId",
      c."articleId" AS "articleId",
      a.slug AS slug,
      a.title AS title,
      c.heading AS heading,
      c.content AS content,
      (c.embedding <=> ${vector}::vector) AS distance
    FROM "ArticleChunk" c
    JOIN "KnowledgeArticle" a ON a.id = c."articleId"
    WHERE a.status = 'PUBLISHED'
      AND (c.embedding <=> ${vector}::vector) <= ${maxDistance}
    ORDER BY c.embedding <=> ${vector}::vector ASC
    LIMIT ${options.topK}
  `;

  return rows.map((row) => ({
    chunkId: row.chunkId,
    articleId: row.articleId,
    slug: row.slug,
    title: row.title,
    heading: row.heading,
    content: row.content,
    similarity: 1 - row.distance,
  }));
}

/** Embeds a question and retrieves the best chunks for it. */
export async function retrieveForQuestion(
  question: string,
  config: AiConfig,
  embeddingProvider: EmbeddingProvider = createEmbeddingProvider(config),
): Promise<RetrievedChunk[]> {
  const queryEmbedding = await embeddingProvider.embedText(
    question,
    "RETRIEVAL_QUERY",
  );
  return searchByEmbedding(queryEmbedding, {
    topK: config.AI_RAG_TOP_K,
    minSimilarity: config.AI_RAG_MIN_SIMILARITY,
  });
}
