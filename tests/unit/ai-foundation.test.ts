import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { getAiConfig } from "@/lib/ai/config";
import { AiError } from "@/lib/ai/errors";
import { GeminiProvider } from "@/lib/ai/gemini-provider";
import { MockLLMProvider } from "@/lib/ai/mock-provider";
import { InMemoryAiRateLimiter } from "@/lib/ai/rate-limit";

const config = {
  AI_ENABLED: true,
  AI_PROVIDER: "gemini" as const,
  AI_MODEL: "gemini-3.5-flash-lite",
  AI_API_KEY: "test-key-not-used",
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

const response = (content: string, status = 200) =>
  new Response(
    JSON.stringify({
      modelVersion: "gemini-test-response",
      candidates: [{ content: { parts: [{ text: content }] } }],
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 6 },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );

describe("AI Phase 0 foundation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to disabled Gemini mode and rejects invalid settings", () => {
    expect(getAiConfig({})).toMatchObject({
      AI_ENABLED: false,
      AI_PROVIDER: "gemini",
      AI_MODEL: "gemini-3.5-flash-lite",
      AI_MAX_RETRIES: 1,
    });

    expect(() => getAiConfig({ AI_MAX_RETRIES: "3" })).toThrowError(
      expect.objectContaining({ category: "CONFIGURATION" }),
    );
    expect(() =>
      getAiConfig({ AI_BASE_URL: "http://provider.example/v1" }),
    ).toThrowError(expect.objectContaining({ category: "CONFIGURATION" }));
    expect(
      getAiConfig({ AI_BASE_URL: "http://localhost:9000/v1" }).AI_BASE_URL,
    ).toBe("http://localhost:9000/v1");
  });

  it("validates deterministic mock output with the requested schema", async () => {
    const schema = z.strictObject({ message: z.string() });
    const provider = new MockLLMProvider({
      structuredValue: { message: "Ready", ignored: true },
    });

    await expect(
      provider.generateStructured({
        schemaName: "smoke",
        schema,
        systemPrompt: "system",
        userPrompt: "user",
        maxOutputTokens: 32,
      }),
    ).rejects.toThrow();

    const validProvider = new MockLLMProvider({
      structuredValue: { message: "Ready" },
    });
    await expect(
      validProvider.generateStructured({
        schemaName: "smoke",
        schema,
        systemPrompt: "system",
        userPrompt: "user",
        maxOutputTokens: 32,
      }),
    ).resolves.toMatchObject({
      value: { message: "Ready" },
      model: "supportdesk-deterministic-mock",
    });
  });

  it("sends a structured Gemini request and reports usage metadata", async () => {
    let requestBody: Record<string, unknown> | undefined;
    let apiKey: string | null | undefined;
    let requestUrl: string | undefined;
    const testFetch: typeof fetch = async (_input, init) => {
      requestUrl = String(_input);
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      apiKey = new Headers(init?.headers).get("x-goog-api-key");
      return response('{"message":"Connected"}');
    };
    const provider = new GeminiProvider(config, testFetch);
    const schema = z.strictObject({ message: z.string() });

    const result = await provider.generateStructured({
      schemaName: "smoke",
      schema,
      systemPrompt: "system prompt",
      userPrompt: "user prompt",
      maxOutputTokens: 96,
    });

    expect(result).toEqual({
      value: { message: "Connected" },
      model: "gemini-test-response",
      usage: { inputTokens: 12, outputTokens: 6 },
    });
    expect(apiKey).toBe("test-key-not-used");
    expect(requestUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(requestBody).toMatchObject({
      systemInstruction: { parts: [{ text: "system prompt" }] },
      contents: [{ role: "user", parts: [{ text: "user prompt" }] }],
      generationConfig: {
        maxOutputTokens: 96,
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          properties: { message: { type: "string" } },
          required: ["message"],
          additionalProperties: false,
        },
      },
    });
  });

  it("rejects Gemini output that fails the Zod schema", async () => {
    const provider = new GeminiProvider(config, async () =>
      response('{"message":12}'),
    );

    await expect(
      provider.generateStructured({
        schemaName: "smoke",
        schema: z.strictObject({ message: z.string() }),
        systemPrompt: "system",
        userPrompt: "user",
        maxOutputTokens: 32,
      }),
    ).rejects.toMatchObject({
      category: "INVALID_OUTPUT",
      retryable: false,
    });
  });

  it("retries a transient Gemini API failure within the configured bound", async () => {
    let calls = 0;
    const delays: number[] = [];
    const testFetch: typeof fetch = async () => {
      calls += 1;
      return calls === 1 ? response("temporary", 503) : response("ok");
    };
    const provider = new GeminiProvider(config, testFetch, async (ms) => {
      delays.push(ms);
    });

    await expect(
      provider.generateText({
        systemPrompt: "system",
        userPrompt: "user",
        maxOutputTokens: 32,
      }),
    ).resolves.toMatchObject({ text: "ok" });
    expect(calls).toBe(2);
    expect(delays).toEqual([100]);
  });

  it("does not retry non-transient provider errors", async () => {
    let calls = 0;
    const provider = new GeminiProvider(
      config,
      async () => {
        calls += 1;
        return response("unauthorized", 401);
      },
      async () => undefined,
    );

    await expect(
      provider.generateText({
        systemPrompt: "system",
        userPrompt: "user",
        maxOutputTokens: 32,
      }),
    ).rejects.toBeInstanceOf(AiError);
    expect(calls).toBe(1);
  });

  it("enforces independent sliding-window limits per user", () => {
    let now = 1_000;
    const limiter = new InMemoryAiRateLimiter(() => now);
    limiter.consume("admin_1", 1);
    expect(() => limiter.consume("admin_1", 1)).toThrowError(
      expect.objectContaining({ category: "RATE_LIMIT" }),
    );
    expect(() => limiter.consume("admin_2", 1)).not.toThrow();

    now += 60_001;
    expect(() => limiter.consume("admin_1", 1)).not.toThrow();
  });
});
