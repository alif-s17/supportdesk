import { errorResponse } from "@/lib/errors";
import { requireAdmin } from "@/lib/guards";
import { listManageableUsers } from "@/lib/services/admin";

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    const users = await listManageableUsers();
    return Response.json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}
