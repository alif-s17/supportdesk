import { ApiError, apiErrors } from "../errors";

export type AiErrorCategory =
  | "CONFIGURATION"
  | "DISABLED"
  | "TIMEOUT"
  | "NETWORK"
  | "RATE_LIMIT"
  | "PROVIDER"
  | "INVALID_RESPONSE"
  | "INVALID_OUTPUT";

function toApiError(category: AiErrorCategory, message: string): ApiError {
  if (category === "RATE_LIMIT") {
    return apiErrors.rateLimited(message);
  }
  if (category === "DISABLED" || category === "CONFIGURATION") {
    return apiErrors.unavailable(message);
  }
  return apiErrors.upstream(message);
}

export class AiError extends Error {
  readonly category: AiErrorCategory;
  readonly retryable: boolean;
  readonly apiError: ApiError;

  constructor(
    category: AiErrorCategory,
    message: string,
    options: { retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AiError";
    this.category = category;
    this.retryable = options.retryable ?? false;
    this.apiError = toApiError(category, message);
  }
}

export function aiErrorResponse(error: unknown): Response | null {
  if (!(error instanceof AiError)) return null;

  return Response.json(
    {
      error: {
        code: error.apiError.code,
        message: error.apiError.message,
      },
    },
    { status: error.apiError.status },
  );
}
