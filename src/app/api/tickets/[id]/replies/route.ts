import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { addReply, listReplies } from "@/lib/services/replies";
import { createReplySchema } from "@/lib/validation";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    const replies = await listReplies(user, id);

    return Response.json({ replies });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJsonBody(request, createReplySchema);
    const reply = await addReply(user, id, input.message);

    return Response.json({ reply }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
