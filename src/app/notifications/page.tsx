import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NotificationsList } from "@/components/notifications-list";
import { getSessionUser } from "@/lib/guards";
import { listNotifications } from "@/lib/services/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { notifications, unreadCount } = await listNotifications(user);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="mb-2 text-sm font-semibold text-indigo-600">YOUR WORKSPACE</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">Notifications</h1>
            <p className="mt-2 text-sm text-slate-500">Ticket replies, assignments, and important status updates.</p>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
            {unreadCount} unread
          </span>
        </div>
      </header>
      <NotificationsList notifications={notifications} />
    </main>
  );
}
