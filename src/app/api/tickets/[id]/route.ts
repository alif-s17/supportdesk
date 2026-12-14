import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { getTicketDetail } from "@/lib/services/tickets";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    const ticket = await getTicketDetail(user, id);

    return Response.json({ ticket });
  } catch (error) {
    return errorResponse(error);
  }
}
