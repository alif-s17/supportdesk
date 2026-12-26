import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireAdmin, getAiConfig, assertAiEnabled, consume, runWorkflow } =
  vi.hoisted(() => ({
    requireAdmin: vi.fn(),
    getAiConfig: vi.fn(),
    assertAiEnabled: vi.fn(),
    consume: vi.fn(),
    runWorkflow: vi.fn(),
  }));

vi.mock("@/lib/guards", () => ({ requireAdmin }));
vi.mock("@/lib/ai/config", () => ({ getAiConfig, assertAiEnabled }));
vi.mock("@/lib/ai/rate-limit", () => ({
  aiRateLimiter: { consume },
}));
vi.mock("@/lib/ai/smoke-workflow", () => ({
  runProviderSmokeWorkflow: runWorkflow,
}));

import { POST } from "@/app/api/admin/ai/smoke/route";
import { AiError } from "@/lib/ai/errors";
import { apiErrors } from "@/lib/errors";

describe("POST /api/admin/ai/smoke", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAdmin.mockResolvedValue({ id: "admin_1", role: "ADMIN" });
    getAiConfig.mockReturnValue({
      AI_ENABLED: true,
      AI_REQUESTS_PER_MINUTE: 4,
    });
    runWorkflow.mockResolvedValue({
      executionId: "execution_1",
      result: { message: "Connected" },
    });
  });

  it("requires an administrator before spending provider calls", async () => {
    requireAdmin.mockRejectedValue(apiErrors.forbidden());

    const response = await POST(new Request("http://localhost/api/admin/ai/smoke", {
      method: "POST",
    }));

    expect(response.status).toBe(403);
    expect(consume).not.toHaveBeenCalled();
    expect(runWorkflow).not.toHaveBeenCalled();
  });

  it("rejects cross-origin calls", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/ai/smoke", {
        method: "POST",
        headers: { Origin: "https://attacker.example" },
      }),
    );

    expect(response.status).toBe(403);
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("rate-limits before calling the workflow", async () => {
    consume.mockImplementation(() => {
      throw apiErrors.rateLimited("Slow down.");
    });

    const response = await POST(
      new Request("http://localhost/api/admin/ai/smoke", { method: "POST" }),
    );

    expect(response.status).toBe(429);
    expect(runWorkflow).not.toHaveBeenCalled();
  });

  it("keeps the kill switch response explicit and never calls the workflow", async () => {
    assertAiEnabled.mockImplementation(() => {
      throw new AiError("DISABLED", "AI features are currently disabled.");
    });

    const response = await POST(
      new Request("http://localhost/api/admin/ai/smoke", { method: "POST" }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "SERVICE_UNAVAILABLE" },
    });
    expect(consume).not.toHaveBeenCalled();
    expect(runWorkflow).not.toHaveBeenCalled();
  });

  it("runs the workflow for an enabled administrator", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/ai/smoke", { method: "POST" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      executionId: "execution_1",
      result: { message: "Connected" },
    });
    expect(assertAiEnabled).toHaveBeenCalledWith(getAiConfig.mock.results[0].value);
    expect(consume).toHaveBeenCalledWith("admin_1", 4);
    expect(runWorkflow).toHaveBeenCalledWith(
      "admin_1",
      getAiConfig.mock.results[0].value,
    );
  });
});
