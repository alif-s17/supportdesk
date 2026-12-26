import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { listAgentConversations } from "@/lib/services/support-agent";

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    const conversations = await listAgentConversations(user);
    return Response.json({ conversations });
  } catch (error) {
    return errorResponse(error);
  }
}
