import { errorResponse } from "@/lib/errors";
import { requireAdmin } from "@/lib/guards";
import { getAiMetricsOverview } from "@/lib/services/ai-metrics";

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    const metrics = await getAiMetricsOverview();
    return Response.json({ metrics });
  } catch (error) {
    return errorResponse(error);
  }
}
