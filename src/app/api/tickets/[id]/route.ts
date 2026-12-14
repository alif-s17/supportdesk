import { errorResponse } from "@/lib/errors";
import { requireAdmin, requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { getTicketDetail, updateTicket } from "@/lib/services/tickets";
import { updateTicketSchema } from "@/lib/validation";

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

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const input = await parseJsonBody(request, updateTicketSchema);
    const ticket = await updateTicket(user, id, input);

    return Response.json({ ticket });
  } catch (error) {
    return errorResponse(error);
  }
}
