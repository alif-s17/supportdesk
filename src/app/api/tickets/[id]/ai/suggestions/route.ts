import { errorResponse } from "@/lib/errors";
import { requireStaff } from "@/lib/guards";
import { listAiSuggestions } from "@/lib/services/ai-suggestions";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const staff = await requireStaff();
    const { id } = await params;
    const suggestions = await listAiSuggestions(staff, id);
    return Response.json({ suggestions });
  } catch (error) {
    return errorResponse(error);
  }
}
