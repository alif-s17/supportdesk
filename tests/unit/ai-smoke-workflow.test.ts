import { beforeEach, describe, expect, it, vi } from "vitest";

const { createExecution, updateExecution, createLlmProvider } = vi.hoisted(() => ({
  createExecution: vi.fn(),
  updateExecution: vi.fn(),
  createLlmProvider: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    aiExecution: {
      create: createExecution,
      update: updateExecution,
    },
  },
}));

vi.mock("@/lib/ai/provider-factory", () => ({ createLlmProvider }));

import { AiError } from "@/lib/ai/errors";
import { runProviderSmokeWorkflow } from "@/lib/ai/smoke-workflow";

const config = {
  AI_ENABLED: true,
  AI_PROVIDER: "mock" as const,
  AI_MODEL: "mock-model",
  AI_API_KEY: undefined,
  AI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta",
  AI_TIMEOUT_MS: 1_000,
  AI_MAX_RETRIES: 1,
  AI_MAX_OUTPUT_TOKENS: 128,
  AI_REQUESTS_PER_MINUTE: 5,
  AI_EMBEDDING_MODEL: "gemini-embedding-001",
  AI_EMBEDDING_DIMENSIONS: 768 as const,
  AI_RAG_TOP_K: 5,
  AI_RAG_MIN_SIMILARITY: 0.3, AI_DISABLED_WORKFLOWS: "", AI_MONTHLY_TOKEN_BUDGET: 0, AI_LOG_RETENTION_DAYS: 90, AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: 0,
};

describe("provider smoke workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
  });

  it("records success metadata without including prompt or response content", async () => {
    createLlmProvider.mockReturnValue({
      name: "mock",
      generateStructured: vi.fn().mockResolvedValue({
        value: { message: "Connected" },
        model: "deterministic-model",
        usage: { inputTokens: null, outputTokens: null },
      }),
    });

    await expect(
      runProviderSmokeWorkflow("admin_1", config),
    ).resolves.toMatchObject({
      executionId: "execution_1",
      provider: "mock",
      result: { message: "Connected" },
    });
    expect(createExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: "admin_1",
          workflow: "provider-smoke-test",
          promptVersion: "1",
          status: "PENDING",
        }),
        select: { id: true },
      }),
    );
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "execution_1" },
        data: expect.objectContaining({ status: "SUCCEEDED" }),
      }),
    );
    const storedMetadata = JSON.stringify([
      createExecution.mock.calls,
      updateExecution.mock.calls,
    ]);
    expect(storedMetadata).not.toContain("systemPrompt");
    expect(storedMetadata).not.toContain("userPrompt");
    expect(storedMetadata).not.toContain("Connected");
  });

  it("records provider errors and rethrows them for an explicit failure response", async () => {
    const providerError = new AiError("TIMEOUT", "Provider timed out.");
    createLlmProvider.mockReturnValue({
      name: "mock",
      generateStructured: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      runProviderSmokeWorkflow("admin_1", config),
    ).rejects.toBe(providerError);
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          errorCategory: "TIMEOUT",
        }),
      }),
    );
  });

  it("rejects output outside the smoke workflow's size limit", async () => {
    createLlmProvider.mockReturnValue({
      name: "mock",
      generateStructured: vi.fn().mockResolvedValue({
        value: { message: "x".repeat(241) },
        model: "deterministic-model",
        usage: { inputTokens: null, outputTokens: null },
      }),
    });

    await expect(
      runProviderSmokeWorkflow("admin_1", config),
    ).rejects.toMatchObject({ category: "INVALID_OUTPUT" });
    expect(updateExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          errorCategory: "INVALID_OUTPUT",
        }),
      }),
    );
  });

  it("does not start an execution when the global kill switch is off", async () => {
    await expect(
      runProviderSmokeWorkflow("admin_1", { ...config, AI_ENABLED: false }),
    ).rejects.toMatchObject({ category: "DISABLED" });
    expect(createExecution).not.toHaveBeenCalled();
    expect(createLlmProvider).not.toHaveBeenCalled();
  });
});
