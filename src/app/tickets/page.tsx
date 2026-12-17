import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { TicketFilters } from "@/components/ticket-filters";
import { getSessionUser } from "@/lib/guards";
import { listTickets } from "@/lib/services/tickets";
import { ticketQuerySchema } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Tickets",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export default async function TicketsPage({ searchParams }: PageProps) {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const parsed = ticketQuerySchema.safeParse({
    q: firstValue(params.q) ?? undefined,
    status: firstValue(params.status) ?? undefined,
    priority: firstValue(params.priority) ?? undefined,
    page: firstValue(params.page) ?? undefined,
    pageSize: firstValue(params.pageSize) ?? undefined,
  });
  const filters = parsed.success ? parsed.data : ticketQuerySchema.parse({});

  const result = await listTickets(user, filters);
  const { tickets } = result;

  const pageParam = (page: number): string => {
    const next = new URLSearchParams();
    if (filters.q) next.set("q", filters.q);
    if (filters.status) next.set("status", filters.status);
    if (filters.priority) next.set("priority", filters.priority);
    next.set("page", String(page));
    return `/tickets?${next.toString()}`;
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {user.role === "ADMIN" ? "Ticket queue" : "Your tickets"}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {result.total} ticket{result.total === 1 ? "" : "s"}
            {result.totalPages > 1
              ? ` · page ${result.page} of ${result.totalPages}`
              : ""}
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

      <TicketFilters
        q={filters.q ?? ""}
        status={filters.status ?? ""}
        priority={filters.priority ?? ""}
      />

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

      {result.totalPages > 1 ? (
        <nav className="flex items-center justify-between text-sm">
          <span className="text-zinc-500">
            Showing {(result.page - 1) * result.pageSize + 1}–
            {Math.min(result.page * result.pageSize, result.total)} of{" "}
            {result.total}
          </span>
          <div className="flex gap-3">
            {result.page > 1 ? (
              <Link className="underline" href={pageParam(result.page - 1)}>
                Previous
              </Link>
            ) : null}
            {result.page < result.totalPages ? (
              <Link className="underline" href={pageParam(result.page + 1)}>
                Next
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </main>
  );
}
