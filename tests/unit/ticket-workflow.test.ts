import { describe, expect, it } from "vitest";

import {
  allowedTicketStatuses,
  canTransitionTicket,
} from "@/lib/services/ticket-workflow";

describe("ticket status workflow", () => {
  it("allows only defined transitions while allowing the current status", () => {
    expect(allowedTicketStatuses("OPEN")).toEqual([
      "OPEN",
      "IN_PROGRESS",
      "CLOSED",
    ]);
    expect(canTransitionTicket("OPEN", "IN_PROGRESS")).toBe(true);
    expect(canTransitionTicket("OPEN", "RESOLVED")).toBe(false);
  });

  it("allows explicit reopening from resolved and closed tickets", () => {
    expect(canTransitionTicket("RESOLVED", "OPEN")).toBe(true);
    expect(canTransitionTicket("CLOSED", "OPEN")).toBe(true);
    expect(canTransitionTicket("CLOSED", "IN_PROGRESS")).toBe(false);
  });
});
