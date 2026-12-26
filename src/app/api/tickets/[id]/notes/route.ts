import { errorResponse } from "@/lib/errors";
import { requireStaff } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { addTicketNote, listTicketNotes } from "@/lib/services/ticket-notes";
import { createNoteSchema } from "@/lib/validation";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const notes = await listTicketNotes(user, id);

    return Response.json({ notes });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const input = await parseJsonBody(request, createNoteSchema);
    const note = await addTicketNote(user, id, input.message);

    return Response.json({ note }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
