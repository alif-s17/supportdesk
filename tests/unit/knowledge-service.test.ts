import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  articleFindUnique,
  articleCreate,
  articleUpdate,
  ingestArticle,
  deleteArticleChunks,
} = vi.hoisted(() => ({
  articleFindUnique: vi.fn(),
  articleCreate: vi.fn(),
  articleUpdate: vi.fn(),
  ingestArticle: vi.fn(),
  deleteArticleChunks: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    knowledgeArticle: {
      findUnique: articleFindUnique,
      create: articleCreate,
      update: articleUpdate,
    },
  },
}));

vi.mock("@/lib/services/knowledge-ingestion", () => ({
  ingestArticle,
  deleteArticleChunks,
}));

import {
  createKnowledgeArticle,
  getKnowledgeArticle,
  slugifyTitle,
  updateKnowledgeArticle,
} from "@/lib/services/knowledge";

const config = {
  AI_ENABLED: true,
  AI_PROVIDER: "mock" as const,
  AI_MODEL: "mock-model",
  AI_API_KEY: undefined,
  AI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta",
  AI_TIMEOUT_MS: 1_000,
  AI_MAX_RETRIES: 0,
  AI_MAX_OUTPUT_TOKENS: 512,
  AI_REQUESTS_PER_MINUTE: 5,
  AI_EMBEDDING_MODEL: "gemini-embedding-001",
  AI_EMBEDDING_DIMENSIONS: 768 as const,
  AI_RAG_TOP_K: 5,
  AI_RAG_MIN_SIMILARITY: 0.3, AI_DISABLED_WORKFLOWS: "", AI_MONTHLY_TOKEN_BUDGET: 0, AI_LOG_RETENTION_DAYS: 90, AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: 0,
};

const staff = { id: "agent_1", name: "A", email: "a@test", role: "AGENT" as const };
const customer = { id: "cust_1", name: "C", email: "c@test", role: "CUSTOMER" as const };

const articleRow = (overrides: Record<string, unknown> = {}) => ({
  id: "article_1",
  slug: "reset-your-password",
  title: "Reset your password",
  content: "## Request a reset link\nOpen the sign-in page.",
  status: "PUBLISHED",
  version: 1,
  authorId: "agent_1",
  createdAt: new Date(),
  updatedAt: new Date(),
  _count: { chunks: 3 },
  ...overrides,
});

describe("knowledge service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ingestArticle.mockResolvedValue({ chunkCount: 3 });
    deleteArticleChunks.mockResolvedValue(undefined);
  });

  it("slugifies titles deterministically", () => {
    expect(slugifyTitle("Reset your Password!")).toBe("reset-your-password");
    expect(slugifyTitle("Café billing — invoices")).toBe("cafe-billing-invoices");
    expect(slugifyTitle("!!!")).toBe("article");
  });

  it("forbids customers from creating articles", async () => {
    await expect(
      createKnowledgeArticle(customer, { title: "Hi there", content: "Some body text", status: "DRAFT" }, config),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(articleCreate).not.toHaveBeenCalled();
  });

  it("indexes a newly published article", async () => {
    articleFindUnique.mockResolvedValueOnce(null); // slug free
    articleCreate.mockResolvedValue(articleRow());
    articleFindUnique.mockResolvedValueOnce(articleRow()); // re-read

    await createKnowledgeArticle(
      staff,
      { title: "Reset your password", content: "## Request a reset link\nOpen the sign-in page.", status: "PUBLISHED" },
      config,
    );

    expect(ingestArticle).toHaveBeenCalledWith(
      "article_1",
      expect.objectContaining({ name: "mock" }),
    );
    expect(deleteArticleChunks).not.toHaveBeenCalled();
  });

  it("does not index a draft on creation", async () => {
    articleFindUnique.mockResolvedValueOnce(null);
    articleCreate.mockResolvedValue(articleRow({ status: "DRAFT" }));
    articleFindUnique.mockResolvedValueOnce(articleRow({ status: "DRAFT" }));

    await createKnowledgeArticle(
      staff,
      { title: "Reset your password", content: "Body text here ok", status: "DRAFT" },
      config,
    );

    expect(ingestArticle).not.toHaveBeenCalled();
  });

  it("deletes chunks and bumps version when unpublishing", async () => {
    articleFindUnique.mockResolvedValueOnce(
      articleRow({ status: "PUBLISHED" }),
    ); // existing in update
    articleUpdate.mockResolvedValue(articleRow({ status: "DRAFT", version: 2 }));
    articleFindUnique.mockResolvedValueOnce(articleRow({ status: "DRAFT", version: 2 }));

    await updateKnowledgeArticle(staff, "article_1", { status: "DRAFT" }, config);

    expect(articleUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "DRAFT",
          version: { increment: 1 },
        }),
      }),
    );
    expect(deleteArticleChunks).toHaveBeenCalledWith("article_1");
    expect(ingestArticle).not.toHaveBeenCalled();
  });

  it("hides drafts from customers", async () => {
    articleFindUnique.mockResolvedValue(articleRow({ status: "DRAFT" }));

    await expect(getKnowledgeArticle(customer, "article_1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
