import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createExecution,
  updateExecution,
  createSuggestion,
  ticketFindFirst,
  suggestionFindFirst,
  suggestionUpdate,
  suggestionFindUniqueOrThrow,
  feedbackCreate,
  transaction,
  updateTicket,
} = vi.hoisted(() => ({
  createExecution: vi.fn(),
  updateExecution: vi.fn(),
  createSuggestion: vi.fn(),
  ticketFindFirst: vi.fn(),
  suggestionFindFirst: vi.fn(),
  suggestionUpdate: vi.fn(),
  suggestionFindUniqueOrThrow: vi.fn(),
  feedbackCreate: vi.fn(),
  transaction: vi.fn(),
  updateTicket: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    aiExecution: { create: createExecution, update: updateExecution },
    aiSuggestion: {
      create: createSuggestion,
      findFirst: suggestionFindFirst,
      update: suggestionUpdate,
      findUniqueOrThrow: suggestionFindUniqueOrThrow,
    },
    ticket: { findFirst: ticketFindFirst },
    aiFeedback: { create: feedbackCreate },
    $transaction: transaction,
  },
}));

vi.mock("@/lib/services/tickets", () => ({ updateTicket }));

import { runDraftReplyWorkflow } from "@/lib/ai/draft-reply";
import { MockLLMProvider } from "@/lib/ai/mock-provider";
import { MockEmbeddingProvider } from "@/lib/ai/mock-embedding-provider";
import { decideAiSuggestion } from "@/lib/services/ai-suggestions";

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
  AI_RAG_MIN_SIMILARITY: 0.3,
  AI_DISABLED_WORKFLOWS: "",
  AI_MONTHLY_TOKEN_BUDGET: 0,
  AI_LOG_RETENTION_DAYS: 90, AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: 0,
};

const ticket = {
  ticketId: "ticket_1",
  subject: "Cannot reset my password",
  description: "The reset email never arrives.",
  replies: [
    {
      authorRole: "CUSTOMER",
      message: "I checked spam already.",
      createdAt: new Date(),
    },
  ],
};

const chunk = {
  chunkId: "chunk_1",
  articleId: "article_1",
  slug: "reset-your-password",
  title: "Reset your password",
  heading: "The reset email never arrives",
  content: "Check spam; only the most recent link works.",
  similarity: 0.9,
};

const agent = { id: "agent_1", name: "A", email: "a@test", role: "AGENT" as const };

function deps(structuredValue: unknown, retrieved = [chunk]) {
  return {
    embeddingProvider: new MockEmbeddingProvider(),
    llmProvider: new MockLLMProvider({ structuredValue }),
    retrieve: async () => retrieved,
  };
}

describe("draft-reply workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
    createSuggestion.mockResolvedValue({
      id: "suggestion_1",
      createdAt: new Date(),
    });
  });

  it("creates a pending cited draft without touching the ticket", async () => {
    const result = await runDraftReplyWorkflow(
      "agent_1",
      ticket,
      config,
      deps({
        replyBody: "Thanks for checking spam already…",
        suggestedSteps: ["Request a fresh reset link"],
        citationChunkIds: ["chunk_1"],
        confidence: 0.85,
      }),
    );

    expect(result.payload).toMatchObject({ hasEvidence: true });
    expect(result.sources).toEqual([
      expect.objectContaining({ slug: "reset-your-password" }),
    ]);
    expect(createSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ workflow: "draft-reply", status: "PENDING" }),
      }),
    );
  });

  it("rejects citations to chunks that were not retrieved", async () => {
    await expect(
      runDraftReplyWorkflow(
        "agent_1",
        ticket,
        config,
        deps({
          replyBody: "Invented policy.",
          suggestedSteps: [],
          citationChunkIds: ["nope"],
          confidence: 0.5,
        }),
      ),
    ).rejects.toMatchObject({ category: "INVALID_OUTPUT" });
    expect(createSuggestion).not.toHaveBeenCalled();
  });

  it("allows a generic uncited draft when no evidence was retrieved", async () => {
    const result = await runDraftReplyWorkflow(
      "agent_1",
      ticket,
      config,
      deps(
        {
          replyBody: "Thanks — could you confirm which email you requested the reset for?",
          suggestedSteps: [],
          citationChunkIds: [],
          confidence: 0.4,
        },
        [],
      ),
    );
    expect(result.payload).toMatchObject({ hasEvidence: false });
  });
});

describe("draft-reply decisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ticketFindFirst.mockResolvedValue({ id: "ticket_1", subject: "s", description: "d" });
    suggestionUpdate.mockResolvedValue({});
    feedbackCreate.mockResolvedValue({});
    transaction.mockImplementation((ops: unknown[]) => Promise.all(ops));
    suggestionFindUniqueOrThrow.mockResolvedValue({ id: "suggestion_1" });
  });

  it("records an edited draft as feedback without mutating the ticket", async () => {
    suggestionFindFirst.mockResolvedValue({
      id: "suggestion_1",
      workflow: "draft-reply",
      status: "PENDING",
      payload: {
        replyBody: "Original draft",
        suggestedSteps: [],
        citationChunkIds: ["chunk_1"],
        confidence: 0.8,
        hasEvidence: true,
        retrievedChunkIds: ["chunk_1"],
        sources: [],
      },
    });

    await decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
      action: "EDITED",
      finalPayload: {
        replyBody: "Edited by agent before sending",
        suggestedSteps: [],
        citationChunkIds: ["chunk_1"],
      },
    });

    expect(updateTicket).not.toHaveBeenCalled();
    expect(feedbackCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "EDITED",
          finalPayload: expect.objectContaining({
            replyBody: "Edited by agent before sending",
          }),
        }),
      }),
    );
  });
});
