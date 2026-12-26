import { errorResponse } from "@/lib/errors";
import { aiErrorResponse } from "@/lib/ai/errors";
import { assertAiEnabled, getAiConfig } from "@/lib/ai/config";
import { aiRateLimiter } from "@/lib/ai/rate-limit";
import { runProviderSmokeWorkflow } from "@/lib/ai/smoke-workflow";
import { requireAdmin } from "@/lib/guards";

export async function POST(request: Request): Promise<Response> {
  try {
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).origin !== new URL(request.url).origin) {
      return Response.json(
        { error: { code: "FORBIDDEN", message: "Cross-origin requests are not allowed." } },
        { status: 403 },
      );
    }

    const admin = await requireAdmin();
    const config = getAiConfig();
    assertAiEnabled(config);
    aiRateLimiter.consume(admin.id, config.AI_REQUESTS_PER_MINUTE);

    const result = await runProviderSmokeWorkflow(admin.id, config);
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
