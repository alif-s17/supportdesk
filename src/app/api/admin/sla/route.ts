import { errorResponse } from "@/lib/errors";
import { requireAdmin } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { getSlaPolicy, updateSlaPolicy } from "@/lib/services/admin";
import { slaPolicySchema } from "@/lib/validation";

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    return Response.json({ policy: await getSlaPolicy() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, slaPolicySchema);
    const policy = await updateSlaPolicy(input);
    return Response.json({ policy });
  } catch (error) {
    return errorResponse(error);
  }
}
