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

import { AiError } from "@/lib/ai/errors";
import {
  buildConversationContext,
  runSummarizeTicketWorkflow,
} from "@/lib/ai/summarize-ticket";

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

const reply = (message: string, index: number) => ({
  authorRole: index % 2 ? "CUSTOMER" : "ADMIN",
  message,
  createdAt: new Date(Date.UTC(2026, 0, index + 1)),
});

describe("summarize-ticket workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
    createSuggestion.mockResolvedValue({
      id: "suggestion_1",
      createdAt: new Date("2026-12-25T00:00:00Z"),
    });
  });

  it("compacts long conversations and reports truncation instead of hiding it", () => {
    const input = {
      ticketId: "ticket_1",
      subject: "Login broken",
      description: "Cannot log in.",
      replies: Array.from({ length: 30 }, (_, i) =>
        reply(`Message ${i} ${"x".repeat(600)}`, i),
      ),
    };

    const { context, isTruncated } = buildConversationContext(input);

    expect(isTruncated).toBe(true);
    expect(context.length).toBeLessThanOrEqual(12_000);
    expect(context).toContain("Cannot log in.");
    expect(context).toContain("Message 29");
    expect(context).not.toContain("Message 0 ");
  });

  it("stores a pending summary suggestion and marks sourceTruncated", async () => {
    createLlmProvider.mockReturnValue({
      name: "mock",
      generateStructured: vi.fn().mockResolvedValue({
        value: {
          summary: "Customer cannot reset their password.",
          issue: "Password reset emails never arrive.",
          attemptedSteps: ["Checked spam folder"],
          unresolvedQuestions: ["Is the account locked?"],
        },
        model: "mock-model",
        usage: { inputTokens: null, outputTokens: null },
      }),
    });

    const result = await runSummarizeTicketWorkflow(
      "agent_1",
      {
        ticketId: "ticket_1",
        subject: "Cannot reset my password",
        description: "The reset email never arrives.",
        replies: [reply("I checked spam.", 0)],
      },
      config,
    );

    expect(result.payload).toMatchObject({ sourceTruncated: false });
    expect(createSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workflow: "summarize-ticket",
          status: "PENDING",
        }),
      }),
    );
  });

  it("records provider failures without creating a suggestion", async () => {
    createLlmProvider.mockReturnValue({
      name: "mock",
      generateStructured: vi
        .fn()
        .mockRejectedValue(new AiError("TIMEOUT", "Provider timed out.")),
    });

    await expect(
      runSummarizeTicketWorkflow(
        "agent_1",
        {
          ticketId: "ticket_1",
          subject: "s",
          description: "d",
          replies: [],
        },
        config,
      ),
    ).rejects.toMatchObject({ category: "TIMEOUT" });
    expect(createSuggestion).not.toHaveBeenCalled();
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          errorCategory: "TIMEOUT",
        }),
      }),
    );
  });
});
