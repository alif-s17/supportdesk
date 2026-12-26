import type { TicketStatus } from "../../generated/prisma/enums";

const transitions: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ["IN_PROGRESS", "CLOSED"],
  IN_PROGRESS: ["OPEN", "RESOLVED", "CLOSED"],
  RESOLVED: ["OPEN", "CLOSED"],
  CLOSED: ["OPEN"],
};

export function canTransitionTicket(
  current: TicketStatus,
  next: TicketStatus,
): boolean {
  return current === next || transitions[current].includes(next);
}

export function allowedTicketStatuses(current: TicketStatus): TicketStatus[] {
  return [current, ...transitions[current]];
}
