import type {
  LLMProvider,
  ProviderUsage,
  StructuredGenerationRequest,
  StructuredGenerationResult,
  TextGenerationResult,
} from "./provider";

export type MockProviderOptions = {
  model?: string;
  text?: string;
  structuredValue?: unknown;
};

export class MockLLMProvider implements LLMProvider {
  readonly name = "mock";
  private readonly model: string;
  private readonly text: string;
  private readonly structuredValue: unknown;
  private readonly usage: ProviderUsage = {
    inputTokens: null,
    outputTokens: null,
  };

  constructor(options: MockProviderOptions = {}) {
    this.model = options.model ?? "supportdesk-deterministic-mock";
    this.text = options.text ?? "This is a deterministic mock response.";
    this.structuredValue = options.structuredValue ?? {
      message: "The mock provider is ready.",
    };
  }

  async generateText(): Promise<TextGenerationResult> {
    return { text: this.text, model: this.model, usage: this.usage };
  }

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>,
  ): Promise<StructuredGenerationResult<T>> {
    return {
      value: request.schema.parse(this.structuredValue),
      model: this.model,
      usage: this.usage,
    };
  }
}
