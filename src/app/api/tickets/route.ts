import { apiErrors, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/guards";
import { parseJsonBody, parseQuery } from "@/lib/http";
import { createTicket, listTickets } from "@/lib/services/tickets";
import { createTicketSchema, ticketQuerySchema } from "@/lib/validation";

const queryKeys = [
  "q",
  "status",
  "priority",
  "categoryId",
  "assigneeId",
  "tagId",
  "queue",
  "from",
  "to",
  "page",
  "pageSize",
] as const;

export async function GET(request: Request): Promise<Response> {
  try {
    const user = await requireUser();
    const filters = parseQuery(
      new URL(request.url).searchParams,
      ticketQuerySchema,
      queryKeys,
    );
    const result = await listTickets(user, filters);

    return Response.json(result);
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
