import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { getAgentConversation } from "@/lib/services/support-agent";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    const conversation = await getAgentConversation(user, id);
    return Response.json({ conversation });
  } catch (error) {
    return errorResponse(error);
  }
}
