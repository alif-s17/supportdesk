import { beforeEach, describe, expect, it, vi } from "vitest";

const { createExecution, updateExecution } = vi.hoisted(() => ({
  createExecution: vi.fn(),
  updateExecution: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    aiExecution: { create: createExecution, update: updateExecution },
  },
}));

import { chunkArticleText } from "@/lib/ai/chunking";
import { GeminiEmbeddingProvider } from "@/lib/ai/gemini-embedding-provider";
import { MockLLMProvider } from "@/lib/ai/mock-provider";
import { MockEmbeddingProvider } from "@/lib/ai/mock-embedding-provider";
import { runRagAnswerWorkflow } from "@/lib/ai/rag-answer";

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

const chunk = {
  chunkId: "chunk_1",
  articleId: "article_1",
  slug: "reset-your-password",
  title: "Reset your password",
  heading: "The reset email never arrives",
  content: "Check your spam folder and use the most recent reset link.",
  similarity: 0.91,
};

function depsWith(structuredValue: unknown) {
  const llm = new MockLLMProvider({ structuredValue });
  return {
    embeddingProvider: new MockEmbeddingProvider(),
    llmProvider: llm,
    retrieve: vi.fn(async () => [chunk]),
  };
}

describe("chunking", () => {
  it("tracks headings and packs paragraphs under the size cap", () => {
    const chunks = chunkArticleText(
      `# Title\nIntro text here.\n\n## Billing\n${"Invoice sentence. ".repeat(30)}\n\n${"Second paragraph about invoices. ".repeat(20)}`,
      { maxChars: 400, overlapChars: 50 },
    );

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].heading).toBe("Title");
    expect(chunks[1].heading).toBe("Billing");
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(400);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(
      chunks.map((_, i) => i),
    );
  });

  it("returns no chunks for empty content", () => {
    expect(chunkArticleText("  \n\n ")).toEqual([]);
  });
});

describe("mock embedding provider", () => {
  it("is deterministic, normalized, and reflects shared vocabulary", async () => {
    const provider = new MockEmbeddingProvider();
    const a = await provider.embedText("password reset email", "RETRIEVAL_QUERY");
    const b = await provider.embedText("password reset email", "RETRIEVAL_QUERY");
    const c = await provider.embedText("invoice billing payment", "RETRIEVAL_QUERY");

    expect(a).toHaveLength(768);
    expect(a).toEqual(b);
    const norm = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1);
    const cosine = (x: number[], y: number[]) =>
      x.reduce((s, v, i) => s + v * y[i], 0);
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
  });
});

describe("gemini embedding provider", () => {
  it("sends a batch request and validates dimensions", async () => {
    let url = "";
    let body: Record<string, unknown> | undefined;
    const provider = new GeminiEmbeddingProvider(
      { ...config, AI_PROVIDER: "gemini", AI_API_KEY: "test-key" },
      async (input, init) => {
        url = String(input);
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            embeddings: [
              { values: new Array(768).fill(0.1) },
              { values: new Array(768).fill(0.2) },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
      async () => undefined,
    );

    const result = await provider.embedTexts(["one", "two"], "RETRIEVAL_DOCUMENT");

    expect(result).toHaveLength(2);
    expect(url).toContain(":batchEmbedContents");
    const requests = body?.requests as Array<Record<string, unknown>>;
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      model: "models/gemini-embedding-001",
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: 768,
    });
  });

  it("rejects vectors with the wrong dimension", async () => {
    const provider = new GeminiEmbeddingProvider(
      { ...config, AI_PROVIDER: "gemini", AI_API_KEY: "test-key" },
      async () =>
        new Response(JSON.stringify({ embeddings: [{ values: [0.1, 0.2] }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      async () => undefined,
    );

    await expect(provider.embedTexts(["x"], "RETRIEVAL_QUERY")).rejects.toMatchObject({
      category: "INVALID_RESPONSE",
    });
  });
});

describe("rag-answer workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
  });

  it("abstains without calling the LLM when nothing is retrieved", async () => {
    const generateStructured = vi.fn();
    const result = await runRagAnswerWorkflow("user_1", "Anything about refunds?", config, {
      embeddingProvider: new MockEmbeddingProvider(),
      llmProvider: { name: "mock", generateText: vi.fn(), generateStructured },
      retrieve: async () => [],
    });

    expect(result).toMatchObject({ abstained: true, reason: "INSUFFICIENT_EVIDENCE" });
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("returns a cited answer mapped back to retrieved sources", async () => {
    const deps = depsWith({
      abstain: false,
      answer: "Check your spam folder and use only the most recent reset link.",
      citationChunkIds: ["chunk_1"],
    });

    const result = await runRagAnswerWorkflow(
      "user_1",
      "My password reset email never arrives. What do I do?",
      config,
      deps,
    );

    expect(result.abstained).toBe(false);
    if (!result.abstained) {
      expect(result.sources).toEqual([
        expect.objectContaining({ slug: "reset-your-password", chunkId: "chunk_1" }),
      ]);
    }
  });

  it("rejects citations to chunks that were not retrieved", async () => {
    const deps = depsWith({
      abstain: false,
      answer: "Invented source.",
      citationChunkIds: ["chunk_not_retrieved"],
    });

    await expect(
      runRagAnswerWorkflow("user_1", "Question?", config, deps),
    ).rejects.toMatchObject({ category: "INVALID_OUTPUT" });
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED", errorCategory: "INVALID_OUTPUT" }),
      }),
    );
  });

  it("rejects a non-abstaining answer with no citations", async () => {
    const deps = depsWith({
      abstain: false,
      answer: "Trust me.",
      citationChunkIds: [],
    });

    await expect(
      runRagAnswerWorkflow("user_1", "Question?", config, deps),
    ).rejects.toMatchObject({ category: "INVALID_OUTPUT" });
  });

  it("honors a model abstention even when evidence was retrieved", async () => {
    const deps = depsWith({
      abstain: true,
      answer: "This is not covered.",
      citationChunkIds: [],
    });

    const result = await runRagAnswerWorkflow("user_1", "Question?", config, deps);
    expect(result).toMatchObject({ abstained: true, answer: null, sources: [] });
  });
});
