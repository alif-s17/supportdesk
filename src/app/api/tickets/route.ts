import { apiErrors, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { parseJsonBody } from "@/lib/http";
import { createTicket, listTickets } from "@/lib/services/tickets";
import { createTicketSchema } from "@/lib/validation";

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    const tickets = await listTickets(user);

    return Response.json({ tickets });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const user = await requireUser();

    if (user.role !== "CUSTOMER") {
      throw apiErrors.forbidden(
        "Only customers can open new tickets. Staff reply to existing ones.",
      );
    }

    const input = await parseJsonBody(request, createTicketSchema);
    const ticket = await createTicket(user.id, input);

    return Response.json({ ticket }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
