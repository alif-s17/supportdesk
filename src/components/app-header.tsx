import Link from "next/link";

import { getSessionUser } from "@/lib/guards";
import { getUnreadNotificationCount } from "@/lib/services/notifications";
import { SignOutButton } from "./sign-out-button";

export async function AppHeader() {
  const user = await getSessionUser();
  const unread = user ? await getUnreadNotificationCount(user.id) : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white shadow-sm">
            S
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-950 sm:text-base">
            SupportDesk
          </span>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-1">
          {user ? (
            <>
              <Link
                href="/tickets"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                Tickets
              </Link>
              <Link
                href="/knowledge"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                Knowledge
              </Link>
              <Link
                href="/assistant"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                Assistant
              </Link>
              {user.role === "ADMIN" ? (
                <Link
                  href="/admin"
                  className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                >
                  Admin
                </Link>
              ) : null}
              <Link
                href="/notifications"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
                className="relative grid size-10 place-items-center rounded-xl text-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                <span aria-hidden="true">♧</span>
                {unread ? (
                  <span className="absolute right-1 top-1 grid size-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-4 text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </Link>
              <span className="ml-1 hidden border-l border-slate-200 pl-3 text-right sm:block">
                <span className="block max-w-36 truncate text-xs font-semibold text-slate-800">
                  {user.name ?? user.email}
                </span>
                <span className="block text-[10px] uppercase tracking-wide text-slate-500">
                  {user.role.toLowerCase()}
                </span>
              </span>
              <div className="ml-1 hidden sm:block">
                <SignOutButton />
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Sign in</Link>
              <Link href="/register" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Get started</Link>
            </>
          )}
        </nav>
      </div>
      {user ? (
        <div className="border-t border-slate-100 px-4 py-2 sm:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <span className="truncate text-xs text-slate-500">{user.name ?? user.email}</span>
            <SignOutButton />
          </div>
        </div>
      ) : null}
    </header>
  );
}
