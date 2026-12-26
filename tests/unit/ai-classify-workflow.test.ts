import { beforeEach, describe, expect, it, vi } from "vitest";

const { createExecution, updateExecution, createSuggestion, createLlmProvider } =
  vi.hoisted(() => ({
    createExecution: vi.fn(),
    updateExecution: vi.fn(),
    createSuggestion: vi.fn(),
    createLlmProvider: vi.fn(),
  }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    aiExecution: { create: createExecution, update: updateExecution },
    aiSuggestion: { create: createSuggestion },
  },
}));

vi.mock("@/lib/ai/provider-factory", () => ({ createLlmProvider }));

import { MockLLMProvider } from "@/lib/ai/mock-provider";
import { runClassifyTicketWorkflow } from "@/lib/ai/classify-ticket";

const config = {
  AI_ENABLED: true,
  AI_PROVIDER: "mock" as const,
  AI_MODEL: "mock-model",
  AI_API_KEY: undefined,
  AI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta",
  AI_TIMEOUT_MS: 1_000,
  AI_MAX_RETRIES: 1,
  AI_MAX_OUTPUT_TOKENS: 512,
  AI_REQUESTS_PER_MINUTE: 5,
  AI_EMBEDDING_MODEL: "gemini-embedding-001",
  AI_EMBEDDING_DIMENSIONS: 768 as const,
  AI_RAG_TOP_K: 5,
  AI_RAG_MIN_SIMILARITY: 0.3, AI_DISABLED_WORKFLOWS: "", AI_MONTHLY_TOKEN_BUDGET: 0, AI_LOG_RETENTION_DAYS: 90, AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: 0,
};

const input = {
  ticketId: "ticket_1",
  subject: "Invoice shows the wrong company name",
  description: "The invoice I downloaded shows an old company name.",
  categories: ["Account access", "Billing"],
  tags: ["urgent", "follow-up"],
};

describe("classify-ticket workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
    createSuggestion.mockResolvedValue({
      id: "suggestion_1",
      createdAt: new Date("2026-12-25T00:00:00Z"),
    });
  });

  it("canonicalizes category and tags against the allowed lists", async () => {
    createLlmProvider.mockReturnValue(
      new MockLLMProvider({
        structuredValue: {
          categoryName: "billing",
          priority: "MEDIUM",
          tagNames: ["URGENT", "invented-tag"],
          reason: "The customer is asking about their invoice.",
          confidence: 0.9,
        },
      }),
    );

    const result = await runClassifyTicketWorkflow("agent_1", input, config);

    expect(result.payload).toEqual({
      categoryName: "Billing",
      priority: "MEDIUM",
      tagNames: ["urgent"],
      reason: "The customer is asking about their invoice.",
      confidence: 0.9,
    });
    expect(createSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ticketId: "ticket_1",
          workflow: "classify-ticket",
          status: "PENDING",
          payload: result.payload,
        }),
      }),
    );
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "SUCCEEDED" }),
      }),
    );
  });

  it("rejects a category the model invented and records the failure", async () => {
    createLlmProvider.mockReturnValue(
      new MockLLMProvider({
        structuredValue: {
          categoryName: "Shipping",
          priority: "LOW",
          tagNames: [],
          reason: "Made up.",
          confidence: 0.5,
        },
      }),
    );

    await expect(
      runClassifyTicketWorkflow("agent_1", input, config),
    ).rejects.toMatchObject({ category: "INVALID_OUTPUT" });
    expect(createSuggestion).not.toHaveBeenCalled();
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          errorCategory: "INVALID_OUTPUT",
        }),
      }),
    );
  });

  it("starts no execution while the kill switch is off", async () => {
    await expect(
      runClassifyTicketWorkflow("agent_1", input, { ...config, AI_ENABLED: false }),
    ).rejects.toMatchObject({ category: "DISABLED" });
    expect(createExecution).not.toHaveBeenCalled();
    expect(createLlmProvider).not.toHaveBeenCalled();
  });
});
