import {
  apiErrors,
  errorResponse,
  isUniqueConstraintError,
} from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import { registerCustomer } from "@/lib/services/users";
import { registerSchema } from "@/lib/validation";

export async function POST(request: Request): Promise<Response> {
  try {
    const input = await parseJsonBody(request, registerSchema);
    const user = await registerCustomer(input);

    return Response.json({ user }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return errorResponse(
        apiErrors.conflict("An account with that email already exists."),
      );
    }

    return errorResponse(error);
  }
}
