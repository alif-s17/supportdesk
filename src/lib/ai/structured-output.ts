import type { z } from "zod";

import { AiError } from "./errors";

export function parseStructuredOutput<T>(
  schema: z.ZodType<T>,
  text: string,
): T {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new AiError("INVALID_OUTPUT", "The AI provider returned invalid JSON.", {
      cause: error,
    });
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new AiError(
      "INVALID_OUTPUT",
      "The AI provider returned output that did not match the required schema.",
      { cause: parsed.error },
    );
  }

  return parsed.data;
}
