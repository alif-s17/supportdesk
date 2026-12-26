import { z } from "zod";

import { assertAiEnabled, getAiConfig, type AiConfig } from "./config";
import { AiError } from "./errors";
import {
  failAiExecution,
  startAiExecution,
  succeedAiExecution,
} from "./execution-recording";
import { createLlmProvider } from "./provider-factory";

export const aiSmokeResultSchema = z.strictObject({
  message: z.string().trim().min(1).max(240),
});

const aiSmokeProviderSchema = z.strictObject({
  message: z.string(),
});

const promptVersion = "1";
const workflow = "provider-smoke-test";

export async function runProviderSmokeWorkflow(
  actorId: string,
  config: AiConfig = getAiConfig(),
) {
  assertAiEnabled(config);

  const execution = await startAiExecution({
    actorId,
    provider: config.AI_PROVIDER,
    model: config.AI_MODEL,
    workflow,
    promptVersion,
  });

  try {
    const provider = createLlmProvider(config);
    const generated = await provider.generateStructured({
      schemaName: "supportdesk_smoke_result",
      schema: aiSmokeProviderSchema,
      systemPrompt:
        "You are a provider connectivity check. Return one brief, friendly confirmation that the AI provider is connected. Do not provide support advice.",
      userPrompt: "Confirm that the provider smoke test succeeded.",
      maxOutputTokens: config.AI_MAX_OUTPUT_TOKENS,
    });
    const validated = aiSmokeResultSchema.safeParse(generated.value);
    if (!validated.success) {
      throw new AiError(
        "INVALID_OUTPUT",
        "The AI provider returned a message outside the allowed length.",
        { cause: validated.error },
      );
    }
    const result = validated.data;

    await succeedAiExecution(execution.id, execution.startedAt, {
      model: generated.model,
      usage: generated.usage,
    });

    return {
      executionId: execution.id,
      provider: provider.name,
      model: generated.model,
      result,
      usage: generated.usage,
    };
  } catch (error) {
    await failAiExecution(execution.id, execution.startedAt, error);
    throw error;
  }
}
