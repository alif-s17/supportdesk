import { errorResponse } from "@/lib/errors";
import { enforceMonthlyTokenBudget } from "@/lib/ai/budget";
import { assertAiEnabled, getAiConfig } from "@/lib/ai/config";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { aiRateLimiter } from "@/lib/ai/rate-limit";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { sendAgentChatMessage } from "@/lib/services/support-agent";
import { agentChatSchema } from "@/lib/validation";

export async function POST(request: Request): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const user = await requireUser();
    const config = getAiConfig();
    assertAiEnabled(config, "support-agent");
    aiRateLimiter.consume(`${user.id}:support-agent`, config.AI_REQUESTS_PER_MINUTE);
    await enforceMonthlyTokenBudget(user.id, config);

    const input = await parseJsonBody(request, agentChatSchema);
    const result = await sendAgentChatMessage(user, input, config);
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
