import type { z } from "zod";

import { apiErrors, type ValidationDetail } from "./errors";

export function formatZodIssues(error: z.ZodError): ValidationDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

/** Reads and validates a JSON request body, throwing the shared 400 error shape. */
export async function parseJsonBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.infer<Schema>> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    throw apiErrors.validation([
      { path: "", message: "Request body must be valid JSON." },
    ]);
  }

  const result = schema.safeParse(body);

  if (!result.success) {
    throw apiErrors.validation(formatZodIssues(result.error));
  }

  return result.data;
}

/**
 * Reads the named query-string keys, skipping blanks, and validates them.
 * Blank filters mean "no filter" rather than "empty value".
 */
export function parseQuery<Schema extends z.ZodType>(
  searchParams: URLSearchParams,
  schema: Schema,
  keys: readonly string[],
): z.infer<Schema> {
  const raw: Record<string, string> = {};

  for (const key of keys) {
    const value = searchParams.get(key);
    if (value !== null && value.trim() !== "") {
      raw[key] = value.trim();
    }
  }

  const result = schema.safeParse(raw);

  if (!result.success) {
    throw apiErrors.validation(formatZodIssues(result.error));
  }

  return result.data;
}
