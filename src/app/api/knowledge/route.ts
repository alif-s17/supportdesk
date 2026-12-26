import { errorResponse } from "@/lib/errors";
import { aiErrorResponse } from "@/lib/ai/errors";
import { crossOriginResponse } from "@/lib/ai/http";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import {
  createKnowledgeArticle,
  listKnowledgeArticles,
} from "@/lib/services/knowledge";
import { createKnowledgeArticleSchema } from "@/lib/validation";

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    const articles = await listKnowledgeArticles(user);
    return Response.json({ articles });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const crossOrigin = crossOriginResponse(request);
    if (crossOrigin) return crossOrigin;

    const user = await requireUser();
    const input = await parseJsonBody(request, createKnowledgeArticleSchema);
    const article = await createKnowledgeArticle(user, input);
    return Response.json({ article }, { status: 201 });
  } catch (error) {
    return aiErrorResponse(error) ?? errorResponse(error);
  }
}
