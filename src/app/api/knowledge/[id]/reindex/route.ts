import { errorResponse } from "@/lib/errors";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { requireStaff } from "@/lib/guards";
import { reindexKnowledgeArticle } from "@/lib/services/knowledge";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const staff = await requireStaff();
    void staff;
    const { id } = await params;
    const result = await reindexKnowledgeArticle(staff, id);
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
