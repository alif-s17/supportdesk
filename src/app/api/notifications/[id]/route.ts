import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { markNotificationRead } from "@/lib/services/notifications";

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireUser();
    const { id } = await params;
    await markNotificationRead(user, id);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
