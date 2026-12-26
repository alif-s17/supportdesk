import type { SessionUser } from "../guards";
import { apiErrors } from "../errors";
import { prisma } from "../prisma";

export async function getUnreadNotificationCount(userId: string) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function listNotifications(user: SessionUser) {
  const [notifications, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        type: true,
        message: true,
        readAt: true,
        createdAt: true,
        ticket: { select: { id: true, subject: true } },
      },
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);

  return { notifications, unreadCount };
}

export async function markNotificationRead(
  user: SessionUser,
  notificationId: string,
) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });

  if (result.count === 0) {
    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, userId: user.id },
      select: { id: true },
    });

    if (!existing) {
      throw apiErrors.notFound("That notification could not be found.");
    }
  }
}
