import { errorResponse } from "@/lib/errors";
import { requireAdmin } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { updateUserRole } from "@/lib/services/admin";
import { updateUserRoleSchema } from "@/lib/validation";

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const input = await parseJsonBody(request, updateUserRoleSchema);
    const user = await updateUserRole(admin, id, input.role);
    return Response.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
