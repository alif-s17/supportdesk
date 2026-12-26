import { errorResponse } from "@/lib/errors";
import { enforceMonthlyTokenBudget } from "@/lib/ai/budget";
import { assertAiEnabled, getAiConfig } from "@/lib/ai/config";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { runRagAnswerWorkflow } from "@/lib/ai/rag-answer";
import { aiRateLimiter } from "@/lib/ai/rate-limit";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { ragQuestionSchema } from "@/lib/validation";

export async function POST(request: Request): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const user = await requireUser();
    const config = getAiConfig();
    assertAiEnabled(config, "rag-answer");
    aiRateLimiter.consume(`${user.id}:rag-answer`, config.AI_REQUESTS_PER_MINUTE);
    await enforceMonthlyTokenBudget(user.id, config);

    const { question } = await parseJsonBody(request, ragQuestionSchema);
    const result = await runRagAnswerWorkflow(user.id, question, config);
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
