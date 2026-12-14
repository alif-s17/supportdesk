import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { getSessionUser } from "@/lib/guards";
import { listTickets } from "@/lib/services/tickets";

export const metadata: Metadata = {
  title: "Tickets",
};

export default async function TicketsPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  const tickets = await listTickets(user);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {user.role === "ADMIN" ? "Ticket queue" : "Your tickets"}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {tickets.length} ticket{tickets.length === 1 ? "" : "s"}
          </p>
        </div>

        {user.role === "CUSTOMER" ? (
          <Link
            className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            href="/tickets/new"
          >
            New ticket
          </Link>
        ) : null}
      </div>

      {tickets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-10 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          No tickets yet.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link
                href={`/tickets/${ticket.id}`}
                className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {ticket.subject}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <StatusBadge status={ticket.status} />
                  <PriorityBadge priority={ticket.priority} />
                  {user.role === "ADMIN" ? (
                    <span>{ticket.customer.email}</span>
                  ) : null}
                  <span>
                    {ticket.replyCount} repl
                    {ticket.replyCount === 1 ? "y" : "ies"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
