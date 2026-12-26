import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireStaff,
  getAiConfig,
  assertAiEnabled,
  consume,
  generateClassification,
  generateSummary,
  decide,
} = vi.hoisted(() => ({
  requireStaff: vi.fn(),
  getAiConfig: vi.fn(),
  assertAiEnabled: vi.fn(),
  consume: vi.fn(),
  generateClassification: vi.fn(),
  generateSummary: vi.fn(),
  decide: vi.fn(),
}));

vi.mock("@/lib/guards", () => ({ requireStaff }));
vi.mock("@/lib/ai/config", () => ({ getAiConfig, assertAiEnabled }));
vi.mock("@/lib/ai/rate-limit", () => ({
  aiRateLimiter: { consume },
}));
vi.mock("@/lib/services/ai-suggestions", () => ({
  generateClassificationSuggestion: generateClassification,
  generateSummarySuggestion: generateSummary,
  decideAiSuggestion: decide,
  listAiSuggestions: vi.fn(),
}));

import { POST as classify } from "@/app/api/tickets/[id]/ai/classify/route";
import { POST as feedback } from "@/app/api/tickets/[id]/ai/suggestions/[suggestionId]/feedback/route";
import { AiError } from "@/lib/ai/errors";
import { apiErrors } from "@/lib/errors";

const params = <T extends Record<string, string>>(value: T) => ({
  params: Promise.resolve(value),
});

const postRequest = (body?: unknown) =>
  new Request("http://localhost/api/tickets/ticket_1/ai/classify", {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

describe("ticket AI routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireStaff.mockResolvedValue({ id: "agent_1", role: "AGENT" });
    getAiConfig.mockReturnValue({ AI_REQUESTS_PER_MINUTE: 4 });
    assertAiEnabled.mockImplementation(() => undefined);
    generateClassification.mockResolvedValue({
      suggestionId: "suggestion_1",
      payload: { categoryName: "Billing" },
    });
    decide.mockResolvedValue({ id: "suggestion_1", status: "REJECTED" });
  });

  it("runs classification for staff after the kill switch and rate limit", async () => {
    const response = await classify(postRequest(), params({ id: "ticket_1" }));

    expect(response.status).toBe(200);
    expect(consume).toHaveBeenCalledWith("agent_1:classify-ticket", 4);
    expect(generateClassification).toHaveBeenCalledWith(
      expect.objectContaining({ id: "agent_1" }),
      "ticket_1",
      getAiConfig.mock.results[0].value,
    );
  });

  it("returns 503 from the kill switch without spending a provider call", async () => {
    assertAiEnabled.mockImplementation(() => {
      throw new AiError("DISABLED", "AI features are currently disabled.");
    });

    const response = await classify(postRequest(), params({ id: "ticket_1" }));

    expect(response.status).toBe(503);
    expect(consume).not.toHaveBeenCalled();
    expect(generateClassification).not.toHaveBeenCalled();
  });

  it("keeps customers out before any AI work", async () => {
    requireStaff.mockRejectedValue(
      apiErrors.forbidden("Only support staff can do that."),
    );

    const response = await classify(postRequest(), params({ id: "ticket_1" }));

    expect(response.status).toBe(403);
    expect(generateClassification).not.toHaveBeenCalled();
  });

  it("records a rejection via the feedback route even though generation is gated", async () => {
    const response = await feedback(
      postRequest({ action: "REJECTED" }),
      params({ id: "ticket_1", suggestionId: "suggestion_1" }),
    );

    expect(response.status).toBe(200);
    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({ id: "agent_1" }),
      "ticket_1",
      "suggestion_1",
      { action: "REJECTED" },
    );
  });

  it("requires final values for an EDITED decision", async () => {
    const response = await feedback(
      postRequest({ action: "EDITED" }),
      params({ id: "ticket_1", suggestionId: "suggestion_1" }),
    );

    expect(response.status).toBe(400);
    expect(decide).not.toHaveBeenCalled();
  });
});
