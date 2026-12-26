import { beforeEach, describe, expect, it, vi } from "vitest";

const { aggregate } = vi.hoisted(() => ({ aggregate: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { aiExecution: { aggregate } },
}));

import { enforceMonthlyTokenBudget } from "@/lib/ai/budget";
import { assertAiEnabled, getAiConfig } from "@/lib/ai/config";
import { percentile } from "@/lib/ai/evaluation";

const baseConfig = () =>
  getAiConfig({
    AI_ENABLED: "true",
    AI_PROVIDER: "mock",
    AI_DISABLED_WORKFLOWS: "rag-answer, draft-reply",
    AI_MONTHLY_TOKEN_BUDGET: "1000",
  });

describe("per-workflow kill switch", () => {
  it("blocks only the listed workflows", () => {
    const config = baseConfig();
    expect(() => assertAiEnabled(config, "rag-answer")).toThrowError(
      expect.objectContaining({ category: "DISABLED" }),
    );
    expect(() => assertAiEnabled(config, "classify-ticket")).not.toThrow();
    expect(() => assertAiEnabled(config)).not.toThrow();
  });

  it("still respects the global switch first", () => {
    const config = getAiConfig({ AI_ENABLED: "false" });
    expect(() => assertAiEnabled(config, "classify-ticket")).toThrowError(
      expect.objectContaining({ category: "DISABLED" }),
    );
  });
});

describe("percentile", () => {
  it("computes nearest-rank percentiles and handles empty samples", () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([10], 95)).toBe(10);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4], 95)).toBe(4);
    expect(percentile([40, 10, 30, 20], 50)).toBe(20);
  });
});

describe("monthly token budget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows usage under budget and blocks at/over it", async () => {
    const config = baseConfig(); // budget 1000
    aggregate.mockResolvedValue({ _sum: { inputTokens: 600, outputTokens: 300 } });
    await expect(enforceMonthlyTokenBudget("user_1", config)).resolves.toBeUndefined();

    aggregate.mockResolvedValue({ _sum: { inputTokens: 700, outputTokens: 300 } });
    await expect(enforceMonthlyTokenBudget("user_1", config)).rejects.toMatchObject({
      category: "RATE_LIMIT",
    });
  });

  it("is a no-op when the budget is unlimited (0)", async () => {
    const config = getAiConfig({ AI_ENABLED: "true", AI_MONTHLY_TOKEN_BUDGET: "0" });
    await expect(enforceMonthlyTokenBudget("user_1", config)).resolves.toBeUndefined();
    expect(aggregate).not.toHaveBeenCalled();
  });
});
