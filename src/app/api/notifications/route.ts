import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { listNotifications } from "@/lib/services/notifications";

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    return Response.json(await listNotifications(user));
  } catch (error) {
    return errorResponse(error);
  }
}
