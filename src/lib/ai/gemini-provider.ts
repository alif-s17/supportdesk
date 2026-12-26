import { z } from "zod";

import type { AiConfig } from "./config";
import { AiError } from "./errors";
import type {
  LLMProvider,
  ProviderUsage,
  StructuredGenerationRequest,
  StructuredGenerationResult,
  TextGenerationResult,
} from "./provider";
import { withProviderRetry } from "./retry";
import { parseStructuredOutput } from "./structured-output";

const generationResponseSchema = z.object({
  modelVersion: z.string().optional(),
  candidates: z.array(
    z.object({
      content: z
        .object({
          parts: z.array(z.object({ text: z.string().optional() })),
        })
        .optional(),
    }),
  ),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().int().nonnegative().optional(),
      candidatesTokenCount: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

type GenerationOptions = {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  jsonSchema?: Record<string, unknown>;
};

export class GeminiProvider implements LLMProvider {
  readonly name = "gemini";
  private readonly apiKey: string;

  constructor(
    private readonly config: AiConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly delay?: (milliseconds: number) => Promise<void>,
  ) {
    if (!config.AI_API_KEY) {
      throw new AiError(
        "CONFIGURATION",
        "AI_API_KEY is required when AI_PROVIDER is gemini.",
      );
    }
    this.apiKey = config.AI_API_KEY;
  }

  async generateText(request: {
    systemPrompt: string;
    userPrompt: string;
    maxOutputTokens: number;
  }): Promise<TextGenerationResult> {
    return this.generate(request);
  }

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>,
  ): Promise<StructuredGenerationResult<T>> {
    const schema = { ...z.toJSONSchema(request.schema) };
    delete schema.$schema;
    const generated = await this.generate({
      ...request,
      jsonSchema: schema,
    });

    return {
      value: parseStructuredOutput(request.schema, generated.text),
      model: generated.model,
      usage: generated.usage,
    };
  }

  private async generate(options: GenerationOptions): Promise<{
    text: string;
    model: string;
    usage: ProviderUsage;
  }> {
    const baseUrl = this.config.AI_BASE_URL.replace(/\/+$/, "");
    const url = `${baseUrl}/models/${encodeURIComponent(this.config.AI_MODEL)}:generateContent`;

    return withProviderRetry(
      async () => {
        let response: Response;
        try {
          response = await this.fetchImpl(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": this.apiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: options.systemPrompt }],
              },
              contents: [
                { role: "user", parts: [{ text: options.userPrompt }] },
              ],
              generationConfig: {
                maxOutputTokens: options.maxOutputTokens,
                ...(options.jsonSchema
                  ? {
                      responseMimeType: "application/json",
                      responseJsonSchema: options.jsonSchema,
                    }
                  : {}),
              },
            }),
            signal: AbortSignal.timeout(this.config.AI_TIMEOUT_MS),
          });
        } catch (error) {
          const name =
            typeof error === "object" && error !== null && "name" in error
              ? error.name
              : undefined;
          if (name === "TimeoutError" || name === "AbortError") {
            throw new AiError("TIMEOUT", "The Gemini request timed out.", {
              retryable: true,
              cause: error,
            });
          }
          throw new AiError("NETWORK", "Could not reach the Gemini API.", {
            retryable: true,
            cause: error,
          });
        }

        if (!response.ok) {
          const retryable = response.status === 429 || response.status >= 500;
          throw new AiError(
            response.status === 429 ? "RATE_LIMIT" : "PROVIDER",
            "The Gemini API rejected or could not complete the request.",
            { retryable, cause: { status: response.status } },
          );
        }

        const body = await response.json().catch((error: unknown) => {
          throw new AiError(
            "INVALID_RESPONSE",
            "The Gemini API returned an unreadable response.",
            { cause: error },
          );
        });
        const parsed = generationResponseSchema.safeParse(body);
        const text = parsed.data?.candidates[0]?.content?.parts
          .map((part) => part.text ?? "")
          .join("");
        if (!parsed.success || !text) {
          throw new AiError(
            "INVALID_RESPONSE",
            "The Gemini response did not contain generated text.",
          );
        }

        return {
          text,
          model: parsed.data.modelVersion ?? this.config.AI_MODEL,
          usage: {
            inputTokens: parsed.data.usageMetadata?.promptTokenCount ?? null,
            outputTokens:
              parsed.data.usageMetadata?.candidatesTokenCount ?? null,
          },
        };
      },
      this.config.AI_MAX_RETRIES,
      this.delay,
    );
  }
}
