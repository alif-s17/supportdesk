import { errorResponse } from "@/lib/errors";
import { requireStaff } from "@/lib/guards";
import { listTicketActivity } from "@/lib/services/tickets";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const activity = await listTicketActivity(user, id);

    return Response.json({ activity });
  } catch (error) {
    return errorResponse(error);
  }
}
