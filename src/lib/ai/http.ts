/** Rejects requests whose Origin header points at another site, if present. */
export function crossOriginResponse(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).origin !== new URL(request.url).origin) {
    return Response.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Cross-origin requests are not allowed.",
        },
      },
      { status: 403 },
    );
  }
  return null;
}
