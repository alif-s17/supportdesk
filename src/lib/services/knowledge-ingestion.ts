import { chunkArticleText } from "../ai/chunking";
import { formatVector, type EmbeddingProvider } from "../ai/embedding-provider";
import { prisma } from "../prisma";

/**
 * Rebuilds the chunks for one published article: chunk the content, embed
 * every chunk (title + heading included in the embedded text so matches on
 * headings work), then swap the stored chunks in a single transaction.
 * Embeddings are computed BEFORE anything is deleted, so a provider failure
 * leaves the previous index intact.
 *
 * ArticleChunk.embedding is `Unsupported("vector(768)")` in Prisma, so
 * writes go through raw SQL with the pgvector text representation.
 */
export async function ingestArticle(
  articleId: string,
  embeddingProvider: EmbeddingProvider,
): Promise<{ chunkCount: number }> {
  const article = await prisma.knowledgeArticle.findUnique({
    where: { id: articleId },
    select: { id: true, title: true, content: true, status: true },
  });
  if (!article || article.status !== "PUBLISHED") {
    return { chunkCount: 0 };
  }

  const drafts = chunkArticleText(article.content);
  const embeddings = await embeddingProvider.embedTexts(
    drafts.map(
      (chunk) =>
        `${article.title}${chunk.heading ? `\n${chunk.heading}` : ""}\n${chunk.content}`,
    ),
    "RETRIEVAL_DOCUMENT",
  );

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`DELETE FROM "ArticleChunk" WHERE "articleId" = ${articleId}`;
    for (let i = 0; i < drafts.length; i += 1) {
      const draft = drafts[i];
      await tx.$executeRaw`
        INSERT INTO "ArticleChunk" (id, "articleId", "chunkIndex", heading, content, embedding, "createdAt")
        VALUES (
          ${`chunk_${articleId}_${draft.chunkIndex}`},
          ${articleId},
          ${draft.chunkIndex},
          ${draft.heading},
          ${draft.content},
          ${formatVector(embeddings[i])}::vector,
          NOW()
        )
      `;
    }
  });

  return { chunkCount: drafts.length };
}

export async function deleteArticleChunks(articleId: string): Promise<void> {
  await prisma.articleChunk.deleteMany({ where: { articleId } });
}
