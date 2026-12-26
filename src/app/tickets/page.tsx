import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { TicketFilters } from "@/components/ticket-filters";
import { getSessionUser } from "@/lib/guards";
import {
  getTicketQueueSummary,
  listTickets,
} from "@/lib/services/tickets";
import { listSupportAgents } from "@/lib/services/users";
import { listTicketMetadata } from "@/lib/services/ticket-metadata";
import { ticketQuerySchema } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Ticket queue",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export default async function TicketsPage({ searchParams }: PageProps) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const rawFilters = Object.fromEntries(
    [
      "q", "status", "priority", "categoryId", "assigneeId", "tagId",
      "queue", "from", "to", "page", "pageSize",
    ].map((key) => [key, firstValue(params[key])]),
  );
  const parsed = ticketQuerySchema.safeParse(rawFilters);
  const filters = parsed.success ? parsed.data : ticketQuerySchema.parse({});
  const [result, summary, metadata, agents] = await Promise.all([
    listTickets(user, filters),
    getTicketQueueSummary(user),
    listTicketMetadata(),
    user.role === "CUSTOMER" ? Promise.resolve([]) : listSupportAgents(),
  ]);
  const staff = user.role !== "CUSTOMER";

  const hrefFor = (updates: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    const current: Record<string, string | undefined> = {
      q: filters.q,
      status: filters.status,
      priority: filters.priority,
      categoryId: filters.categoryId,
      assigneeId: filters.assigneeId,
      tagId: filters.tagId,
      from: filters.from,
      to: filters.to,
      queue: filters.queue ?? "all",
      page: String(filters.page),
    };
    for (const [key, value] of Object.entries({ ...current, ...updates })) {
      if (value) query.set(key, value);
    }
    return `/tickets?${query.toString()}`;
  };

  const queueTabs = staff
    ? [
        ["all", "All tickets"],
        ["open", "Open"],
        ...(user.role === "ADMIN" ? [["unassigned", "Unassigned"]] : []),
        ...(user.role === "ADMIN" ? [["mine", "Assigned to me"]] : []),
        ["overdue", "Overdue"],
        ["closed", "Resolved / closed"],
      ]
    : [
        ["all", "All tickets"],
        ["open", "Open"],
        ["closed", "Resolved / closed"],
      ];

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-7 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-sm font-semibold text-indigo-600">
            {staff ? "WORKSPACE / TICKETS" : "CUSTOMER PORTAL"}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">
            {user.role === "ADMIN"
              ? "Support queue"
              : user.role === "AGENT"
                ? "My assigned tickets"
                : "Your tickets"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {staff
              ? "Triage requests, collaborate with your team, and keep every ticket moving."
              : "Track support requests and continue the conversation with our team."}
          </p>
        </div>
        {user.role === "CUSTOMER" ? (
          <Link
            href="/tickets/new"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <span aria-hidden="true">＋</span> New ticket
          </Link>
        ) : null}
      </header>

      {staff ? (
        <section
          aria-label="Queue summary"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          {[
            { label: "Open work", value: summary.open, note: "Open or in progress", tone: "text-indigo-700 bg-indigo-50" },
            ...(user.role === "ADMIN" ? [{ label: "Unassigned", value: summary.unassigned, note: "Needs an owner", tone: "text-amber-700 bg-amber-50" }] : []),
            { label: "Overdue", value: summary.overdue, note: "Outside SLA target", tone: "text-rose-700 bg-rose-50" },
            { label: "Assigned to me", value: summary.assignedToMe, note: "Your current queue", tone: "text-emerald-700 bg-emerald-50" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <div className="mt-3 flex items-end justify-between">
                <span className="text-3xl font-bold tracking-tight text-slate-950">{item.value}</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.tone}`}>{item.note}</span>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <nav
        aria-label="Ticket views"
        className="flex gap-1 overflow-x-auto border-b border-slate-200"
      >
        {queueTabs.map(([queue, label]) => {
          const active = (filters.queue ?? "all") === queue;
          return (
            <Link
              key={queue}
              href={hrefFor({ queue, page: "1" })}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
                active
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {label}
              {queue === "overdue" && summary.overdue > 0 ? (
                <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-700">
                  {summary.overdue}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <TicketFilters
        q={filters.q ?? ""}
        status={filters.status ?? ""}
        priority={filters.priority ?? ""}
        categoryId={filters.categoryId ?? ""}
        assigneeId={filters.assigneeId ?? ""}
        tagId={filters.tagId ?? ""}
        from={filters.from ?? ""}
        to={filters.to ?? ""}
        queue={filters.queue ?? "all"}
        categories={metadata.categories}
        agents={agents}
        tags={metadata.tags}
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">
              {result.total} ticket{result.total === 1 ? "" : "s"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {result.totalPages > 1
                ? `Page ${result.page} of ${result.totalPages}`
                : "Updated tickets appear first"}
            </p>
          </div>
          {user.role === "ADMIN" ? (
            <Link className="text-sm font-semibold text-indigo-700 hover:text-indigo-900" href="/admin">
              Manage team &amp; settings →
            </Link>
          ) : null}
        </div>

        {result.tickets.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-slate-100 text-xl text-slate-500" aria-hidden="true">◇</span>
            <h3 className="font-semibold text-slate-900">Nothing here yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              {user.role === "CUSTOMER"
                ? "Open a ticket and our support team will be in touch."
                : "Try another view or adjust the filters."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {result.tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/tickets/${ticket.id}`}
                  className="group flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-semibold text-slate-900 group-hover:text-indigo-700">
                        {ticket.subject}
                      </h3>
                      <StatusBadge status={ticket.status} />
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{ticket.category?.name ?? "Uncategorized"}</span>
                      {staff ? <span>Customer: {ticket.customer.name}</span> : null}
                      <span>{ticket.replyCount} {ticket.replyCount === 1 ? "reply" : "replies"}</span>
                      <span>Updated {dateLabel(ticket.updatedAt)}</span>
                      {staff ? <span>{ticket.assignedTo ? `Assigned: ${ticket.assignedTo.name}` : "Unassigned"}</span> : null}
                    </div>
                    {ticket.tags.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ticket.tags.map((tag) => (
                          <span key={tag.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{tag.name}</span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    {staff ? (
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        ticket.slaState === "ON_TRACK"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}>
                        {ticket.slaState === "ON_TRACK"
                          ? "Within SLA"
                          : ticket.slaState === "RESPONSE_OVERDUE"
                            ? "Response overdue"
                            : "Resolution overdue"}
                      </span>
                    ) : null}
                    <span className="text-sm font-semibold text-indigo-700">Open →</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {result.totalPages > 1 ? (
          <footer className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm">
            <span className="text-slate-500">
              Showing {(result.page - 1) * result.pageSize + 1}–
              {Math.min(result.page * result.pageSize, result.total)} of {result.total}
            </span>
            <div className="flex gap-2">
              {result.page > 1 ? (
                <Link className="rounded-lg border border-slate-200 px-3 py-2 font-medium hover:bg-slate-50" href={hrefFor({ page: String(result.page - 1) })}>Previous</Link>
              ) : null}
              {result.page < result.totalPages ? (
                <Link className="rounded-lg border border-slate-200 px-3 py-2 font-medium hover:bg-slate-50" href={hrefFor({ page: String(result.page + 1) })}>Next</Link>
              ) : null}
            </div>
          </footer>
        ) : null}
      </section>
    </main>
  );
}
