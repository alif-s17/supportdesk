import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    notification: { findFirst: vi.fn(), updateMany: vi.fn() },
  },
}));

import { markNotificationRead } from "@/lib/services/notifications";
import { prisma } from "@/lib/prisma";

const findFirstMock = prisma.notification.findFirst as unknown as ReturnType<
  typeof vi.fn
>;
const updateManyMock = prisma.notification.updateMany as unknown as ReturnType<
  typeof vi.fn
>;

const user = {
  id: "user_1",
  name: "Casey",
  email: "casey@example.com",
  role: "CUSTOMER" as const,
};

describe("markNotificationRead", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates only an unread notification owned by the current user", async () => {
    updateManyMock.mockResolvedValue({ count: 1 });

    await markNotificationRead(user, "notification_1");

    expect(updateManyMock).toHaveBeenCalledWith({
      where: { id: "notification_1", userId: "user_1", readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(findFirstMock).not.toHaveBeenCalled();
  });

  it("hides notifications owned by another user", async () => {
    updateManyMock.mockResolvedValue({ count: 0 });
    findFirstMock.mockResolvedValue(null);

    await expect(
      markNotificationRead(user, "notification_2"),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    expect(updateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "notification_2", userId: "user_1", readAt: null },
      }),
    );
    expect(findFirstMock).toHaveBeenCalledWith({
      where: { id: "notification_2", userId: "user_1" },
      select: { id: true },
    });
  });

  it("treats an already-read notification owned by the user as success", async () => {
    updateManyMock.mockResolvedValue({ count: 0 });
    findFirstMock.mockResolvedValue({ id: "notification_1" });

    await expect(
      markNotificationRead(user, "notification_1"),
    ).resolves.toBeUndefined();
  });
});
