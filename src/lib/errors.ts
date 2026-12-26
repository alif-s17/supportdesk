/**
 * Every API route answers failures with the same envelope:
 *   { "error": { "code": "...", "message": "...", "details"?: [...] } }
 */
export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "UPSTREAM_ERROR"
  | "INTERNAL_ERROR";

export type ValidationDetail = {
  path: string;
  message: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: ValidationDetail[];

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: ValidationDetail[],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const apiErrors = {
  unauthenticated: (message = "You must be signed in to do that.") =>
    new ApiError(401, "UNAUTHENTICATED", message),

  forbidden: (message = "You do not have permission to do that.") =>
    new ApiError(403, "FORBIDDEN", message),

  notFound: (message = "That resource could not be found.") =>
    new ApiError(404, "NOT_FOUND", message),

  validation: (
    details: ValidationDetail[],
    message = "Some of the submitted values are invalid.",
  ) => new ApiError(400, "VALIDATION_ERROR", message, details),

  conflict: (message: string) => new ApiError(409, "CONFLICT", message),

  rateLimited: (message: string) =>
    new ApiError(429, "RATE_LIMITED", message),

  unavailable: (message: string) =>
    new ApiError(503, "SERVICE_UNAVAILABLE", message),

  upstream: (message: string) =>
    new ApiError(502, "UPSTREAM_ERROR", message),

  internal: (message = "Something went wrong. Please try again.") =>
    new ApiError(500, "INTERNAL_ERROR", message),
};

/** Turns any thrown value into the JSON error envelope. */
export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.status },
    );
  }

  console.error("Unhandled API error:", error);

  const fallback = apiErrors.internal();
  return Response.json(
    { error: { code: fallback.code, message: fallback.message } },
    { status: fallback.status },
  );
}

/** Prisma reports unique-constraint violations with the P2002 code. */
export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
