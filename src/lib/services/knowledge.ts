import { apiErrors, isUniqueConstraintError } from "../errors";
import type { SessionUser } from "../guards";
import { prisma } from "../prisma";
import { getAiConfig, type AiConfig } from "../ai/config";
import { createEmbeddingProvider } from "../ai/provider-factory";
import type {
  CreateKnowledgeArticleInput,
  UpdateKnowledgeArticleInput,
} from "../validation";
import { deleteArticleChunks, ingestArticle } from "./knowledge-ingestion";

/**
 * Knowledge articles are the only content RAG may retrieve from. Mutations
 * are staff-only; reads of drafts are staff-only, published articles are
 * readable by any signed-in user. Publishing (or editing a published
 * article) re-indexes; unpublishing deletes its chunks immediately.
 */

function requireStaff(user: SessionUser) {
  if (user.role === "CUSTOMER") {
    throw apiErrors.forbidden("Only support staff can manage knowledge articles.");
  }
}

export function slugifyTitle(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "article";
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const existing = await prisma.knowledgeArticle.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

const articleSelect = {
  id: true,
  slug: true,
  title: true,
  content: true,
  status: true,
  version: true,
  authorId: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { chunks: true } },
} as const;

export async function listKnowledgeArticles(user: SessionUser) {
  const staff = user.role !== "CUSTOMER";
  const articles = await prisma.knowledgeArticle.findMany({
    where: staff ? {} : { status: "PUBLISHED" },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: articleSelect,
  });
  return articles.map(({ _count, ...article }) => ({
    ...article,
    chunkCount: _count.chunks,
  }));
}

export async function getKnowledgeArticle(user: SessionUser, id: string) {
  const article = await prisma.knowledgeArticle.findUnique({
    where: { id },
    select: articleSelect,
  });
  if (!article || (article.status !== "PUBLISHED" && user.role === "CUSTOMER")) {
    throw apiErrors.notFound("That article could not be found.");
  }
  const { _count, ...rest } = article;
  return { ...rest, chunkCount: _count.chunks };
}

async function reindexIfPublished(
  articleId: string,
  status: string,
  config: AiConfig,
) {
  if (status !== "PUBLISHED") return;
  await ingestArticle(articleId, createEmbeddingProvider(config));
}

export async function createKnowledgeArticle(
  user: SessionUser,
  input: CreateKnowledgeArticleInput,
  config: AiConfig = getAiConfig(),
) {
  requireStaff(user);
  const slug = await uniqueSlug(slugifyTitle(input.title));

  let created;
  try {
    created = await prisma.knowledgeArticle.create({
      data: {
        slug,
        title: input.title,
        content: input.content,
        status: input.status,
        authorId: user.id,
      },
      select: articleSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw apiErrors.conflict("An article with that title already exists.");
    }
    throw error;
  }

  await reindexIfPublished(created.id, created.status, config);
  return getKnowledgeArticle(user, created.id);
}

export async function updateKnowledgeArticle(
  user: SessionUser,
  id: string,
  input: UpdateKnowledgeArticleInput,
  config: AiConfig = getAiConfig(),
) {
  requireStaff(user);
  const existing = await prisma.knowledgeArticle.findUnique({
    where: { id },
    select: { id: true, status: true, title: true, content: true },
  });
  if (!existing) {
    throw apiErrors.notFound("That article could not be found.");
  }

  const nextStatus = input.status ?? existing.status;
  const contentChanged =
    (input.content !== undefined && input.content !== existing.content) ||
    (input.title !== undefined && input.title !== existing.title);
  const statusChanged = nextStatus !== existing.status;

  const updated = await prisma.knowledgeArticle.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(contentChanged || statusChanged ? { version: { increment: 1 } } : {}),
    },
    select: articleSelect,
  });

  if (updated.status !== "PUBLISHED") {
    // Unpublished (or never published) content must not stay retrievable.
    await deleteArticleChunks(id);
  } else if (contentChanged || statusChanged) {
    await reindexIfPublished(id, updated.status, config);
  }

  return getKnowledgeArticle(user, id);
}

export async function deleteKnowledgeArticle(user: SessionUser, id: string) {
  if (user.role !== "ADMIN") {
    throw apiErrors.forbidden("Only administrators can delete knowledge articles.");
  }
  const deleted = await prisma.knowledgeArticle.deleteMany({
    where: { id },
  });
  if (deleted.count === 0) {
    throw apiErrors.notFound("That article could not be found.");
  }
}

export async function reindexKnowledgeArticle(
  user: SessionUser,
  id: string,
  config: AiConfig = getAiConfig(),
) {
  requireStaff(user);
  const article = await prisma.knowledgeArticle.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!article) {
    throw apiErrors.notFound("That article could not be found.");
  }
  if (article.status !== "PUBLISHED") {
    throw apiErrors.conflict("Only published articles can be indexed.");
  }
  return ingestArticle(id, createEmbeddingProvider(config));
}
