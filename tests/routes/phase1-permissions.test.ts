import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/guards", () => ({
  requireAdmin: vi.fn(),
  requireStaff: vi.fn(),
  requireUser: vi.fn(),
}));

vi.mock("@/lib/services/admin", () => ({ updateUserRole: vi.fn() }));
vi.mock("@/lib/services/notifications", () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}));
vi.mock("@/lib/services/ticket-notes", () => ({
  addTicketNote: vi.fn(),
  listTicketNotes: vi.fn(),
}));
vi.mock("@/lib/services/tickets", () => ({ listTicketActivity: vi.fn() }));

import { PATCH as patchUserRole } from "@/app/api/admin/users/[id]/route";
import { PATCH as markRead } from "@/app/api/notifications/[id]/route";
import { GET as getActivity } from "@/app/api/tickets/[id]/activity/route";
import {
  GET as getNotes,
  POST as postNote,
} from "@/app/api/tickets/[id]/notes/route";
import { apiErrors } from "@/lib/errors";
import { requireAdmin, requireStaff, requireUser } from "@/lib/guards";
import { markNotificationRead } from "@/lib/services/notifications";
import { addTicketNote, listTicketNotes } from "@/lib/services/ticket-notes";
import { listTicketActivity } from "@/lib/services/tickets";
import { updateUserRole } from "@/lib/services/admin";

const requireAdminMock = requireAdmin as unknown as ReturnType<typeof vi.fn>;
const requireStaffMock = requireStaff as unknown as ReturnType<typeof vi.fn>;
const requireUserMock = requireUser as unknown as ReturnType<typeof vi.fn>;
const markNotificationReadMock = markNotificationRead as unknown as ReturnType<
  typeof vi.fn
>;
const addTicketNoteMock = addTicketNote as unknown as ReturnType<typeof vi.fn>;
const listTicketNotesMock = listTicketNotes as unknown as ReturnType<
  typeof vi.fn
>;
const listTicketActivityMock = listTicketActivity as unknown as ReturnType<
  typeof vi.fn
>;
const updateUserRoleMock = updateUserRole as unknown as ReturnType<
  typeof vi.fn
>;

const customer = {
  id: "customer_1",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
};

const context = { params: Promise.resolve({ id: "ticket_1" }) };

function jsonRequest(url: string, method: string, body: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Phase 1 permission routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks customers from reading or writing notes and ticket activity", async () => {
    requireStaffMock.mockRejectedValue(apiErrors.forbidden());

    const notesResponse = await getNotes(new Request("http://localhost"), context);
    const noteResponse = await postNote(
      jsonRequest("http://localhost", "POST", { message: "Private" }),
      context,
    );
    const activityResponse = await getActivity(
      new Request("http://localhost"),
      context,
    );

    expect(notesResponse.status).toBe(403);
    expect(noteResponse.status).toBe(403);
    expect(activityResponse.status).toBe(403);
    expect(listTicketNotesMock).not.toHaveBeenCalled();
    expect(addTicketNoteMock).not.toHaveBeenCalled();
    expect(listTicketActivityMock).not.toHaveBeenCalled();
  });

  it("blocks non-admins from changing user roles", async () => {
    requireAdminMock.mockRejectedValue(apiErrors.forbidden());

    const response = await patchUserRole(
      jsonRequest(
        "http://localhost/api/admin/users/user_2",
        "PATCH",
        { role: "AGENT" },
      ),
      context,
    );

    expect(response.status).toBe(403);
    expect(updateUserRoleMock).not.toHaveBeenCalled();
  });

  it("marks a notification for the authenticated user", async () => {
    requireUserMock.mockResolvedValue(customer);
    markNotificationReadMock.mockResolvedValue(undefined);

    const response = await markRead(new Request("http://localhost"), {
      params: Promise.resolve({ id: "notification_1" }),
    });

    expect(response.status).toBe(200);
    expect(markNotificationReadMock).toHaveBeenCalledWith(
      customer,
      "notification_1",
    );
  });
});
