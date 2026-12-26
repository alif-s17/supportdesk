import type { Prisma } from "../../generated/prisma/client";
import type { NotificationType, TicketEventType } from "../../generated/prisma/enums";

type Transaction = Prisma.TransactionClient;

export async function recordTicketEvent(
  tx: Transaction,
  input: {
    ticketId: string;
    actorId: string | null;
    type: TicketEventType;
    details: Prisma.InputJsonObject;
  },
) {
  return tx.ticketEvent.create({
    data: {
      ...input,
      details: input.details,
    },
  });
}

export async function createNotifications(
  tx: Transaction,
  notifications: Array<{
    userId: string;
    ticketId: string;
    type: NotificationType;
    message: string;
  }>,
) {
  const unique = new Map(
    notifications.map((notification) => [
      `${notification.userId}:${notification.type}:${notification.ticketId}`,
      notification,
    ]),
  );
  const data = [...unique.values()];

  if (data.length === 0) return;

  await tx.notification.createMany({ data });
}
