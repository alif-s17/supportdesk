import { errorResponse } from "@/lib/errors";
import { requireAdmin, requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { createTicketMetadata, listTicketMetadata } from "@/lib/services/ticket-metadata";
import { createMetadataSchema } from "@/lib/validation";

export async function GET(): Promise<Response> {
  try {
    await requireUser();
    return Response.json(await listTicketMetadata());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const input = await parseJsonBody(request, createMetadataSchema);
    const item = await createTicketMetadata(input.kind, input.name);

    return Response.json({ item }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
