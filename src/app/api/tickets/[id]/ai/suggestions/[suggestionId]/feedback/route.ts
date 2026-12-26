import { errorResponse } from "@/lib/errors";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { requireStaff } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { decideAiSuggestion } from "@/lib/services/ai-suggestions";
import { aiSuggestionDecisionSchema } from "@/lib/validation";

type RouteParams = { params: Promise<{ id: string; suggestionId: string }> };

/**
 * Records a staff decision on a suggestion. Deliberately not gated on
 * AI_ENABLED: pending suggestions must stay reviewable while AI is off.
 */
export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const staff = await requireStaff();
    const { id, suggestionId } = await params;
    const input = await parseJsonBody(request, aiSuggestionDecisionSchema);
    const suggestion = await decideAiSuggestion(staff, id, suggestionId, input);
    return Response.json({ suggestion });
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
