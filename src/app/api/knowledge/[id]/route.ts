import { errorResponse } from "@/lib/errors";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import {
  deleteKnowledgeArticle,
  getKnowledgeArticle,
  updateKnowledgeArticle,
} from "@/lib/services/knowledge";
import { updateKnowledgeArticleSchema } from "@/lib/validation";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    const article = await getKnowledgeArticle(user, id);
    return Response.json({ article });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const user = await requireUser();
    const { id } = await params;
    const input = await parseJsonBody(request, updateKnowledgeArticleSchema);
    const article = await updateKnowledgeArticle(user, id, input);
    return Response.json({ article });
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const user = await requireUser();
    const { id } = await params;
    await deleteKnowledgeArticle(user, id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
