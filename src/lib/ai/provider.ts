import type { z } from "zod";

export type ProviderUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
};

type GenerationRequest = {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
};

export type TextGenerationResult = {
  text: string;
  model: string;
  usage: ProviderUsage;
};

export type StructuredGenerationResult<T> = {
  value: T;
  model: string;
  usage: ProviderUsage;
};

export type StructuredGenerationRequest<T> = GenerationRequest & {
  schemaName: string;
  schema: z.ZodType<T>;
};

export interface LLMProvider {
  readonly name: string;
  generateText(request: GenerationRequest): Promise<TextGenerationResult>;
  generateStructured<T>(
    request: StructuredGenerationRequest<T>,
  ): Promise<StructuredGenerationResult<T>>;
}
