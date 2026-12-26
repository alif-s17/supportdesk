import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUser, getAiConfig, assertAiEnabled, consume, runRag } = vi.hoisted(
  () => ({
    requireUser: vi.fn(),
    getAiConfig: vi.fn(),
    assertAiEnabled: vi.fn(),
    consume: vi.fn(),
    runRag: vi.fn(),
  }),
);

vi.mock("@/lib/guards", () => ({ requireUser }));
vi.mock("@/lib/ai/config", () => ({ getAiConfig, assertAiEnabled }));
vi.mock("@/lib/ai/rate-limit", () => ({ aiRateLimiter: { consume } }));
vi.mock("@/lib/ai/rag-answer", () => ({ runRagAnswerWorkflow: runRag }));

import { POST } from "@/app/api/knowledge/ask/route";
import { AiError } from "@/lib/ai/errors";
import { apiErrors } from "@/lib/errors";

const request = (body: unknown) =>
  new Request("http://localhost/api/knowledge/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /api/knowledge/ask", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireUser.mockResolvedValue({ id: "cust_1", role: "CUSTOMER" });
    getAiConfig.mockReturnValue({ AI_REQUESTS_PER_MINUTE: 4 });
    runRag.mockResolvedValue({
      abstained: false,
      answer: "Check spam.",
      sources: [{ slug: "reset-your-password", chunkId: "c1" }],
    });
  });

  it("answers for signed-in customers after kill switch and rate limit", async () => {
    const response = await POST(request({ question: "Where is my reset email?" }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ abstained: false });
    expect(consume).toHaveBeenCalledWith("cust_1:rag-answer", 4);
    expect(runRag).toHaveBeenCalledWith(
      "cust_1",
      "Where is my reset email?",
      getAiConfig.mock.results[0].value,
    );
  });

  it("returns 503 while AI is disabled without calling the workflow", async () => {
    assertAiEnabled.mockImplementation(() => {
      throw new AiError("DISABLED", "AI features are currently disabled.");
    });

    const response = await POST(request({ question: "Where is my reset email?" }));

    expect(response.status).toBe(503);
    expect(runRag).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    requireUser.mockRejectedValue(apiErrors.unauthenticated());

    const response = await POST(request({ question: "Where is my reset email?" }));

    expect(response.status).toBe(401);
    expect(runRag).not.toHaveBeenCalled();
  });

  it("validates the question shape", async () => {
    const response = await POST(request({ question: "hi" }));

    expect(response.status).toBe(400);
    expect(runRag).not.toHaveBeenCalled();
  });
});
