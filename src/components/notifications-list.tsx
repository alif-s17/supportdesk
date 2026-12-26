"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type NotificationItem = {
  id: string;
  type: string;
  message: string;
  readAt: Date | null;
  createdAt: Date;
  ticket: { id: string; subject: string } | null;
};

export function NotificationsList({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function markRead(id: string) {
    setPendingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setError(body?.error?.message ?? "Could not update notification.");
        return;
      }
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Request failed.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {error ? <p role="alert" className="border-b border-rose-100 bg-rose-50 px-5 py-3 text-sm text-rose-700">{error}</p> : null}
      {notifications.length === 0 ? (
        <p className="px-6 py-14 text-center text-sm text-slate-500">You are all caught up.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {notifications.map((notification) => (
            <li key={notification.id} className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between ${notification.readAt ? "" : "bg-indigo-50/50"}`}>
              <div className="flex min-w-0 gap-3">
                <span className={`mt-1 grid size-8 shrink-0 place-items-center rounded-xl text-sm ${notification.readAt ? "bg-slate-100 text-slate-500" : "bg-indigo-100 text-indigo-700"}`} aria-hidden="true">
                  {notification.type === "ASSIGNED" ? "↗" : notification.type === "STATUS_CHANGED" ? "✓" : "↩"}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">{notification.message}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notification.createdAt))}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3 pl-11 sm:pl-0">
                {notification.ticket ? (
                  <Link href={`/tickets/${notification.ticket.id}`} className="text-sm font-semibold text-indigo-700 hover:text-indigo-900">View ticket</Link>
                ) : null}
                {!notification.readAt ? (
                  <button
                    type="button"
                    onClick={() => void markRead(notification.id)}
                    disabled={pendingId === notification.id}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-white disabled:opacity-60"
                  >
                    {pendingId === notification.id ? "Updating…" : "Mark read"}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-400">Read</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
