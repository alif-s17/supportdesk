import { errorResponse } from "@/lib/errors";
import { enforceMonthlyTokenBudget } from "@/lib/ai/budget";
import { assertAiEnabled, getAiConfig } from "@/lib/ai/config";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { aiRateLimiter } from "@/lib/ai/rate-limit";
import { requireStaff } from "@/lib/guards";
import { generateSummarySuggestion } from "@/lib/services/ai-suggestions";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const staff = await requireStaff();
    const config = getAiConfig();
    assertAiEnabled(config, "summarize-ticket");
    aiRateLimiter.consume(`${staff.id}:summarize-ticket`, config.AI_REQUESTS_PER_MINUTE);
    await enforceMonthlyTokenBudget(staff.id, config);

    const { id } = await params;
    const suggestion = await generateSummarySuggestion(staff, id, config);
    return Response.json({ suggestion });
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
