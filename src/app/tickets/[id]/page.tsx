import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { ReplyForm } from "@/components/reply-form";
import { TicketAdminControls } from "@/components/ticket-admin-controls";
import { ApiError } from "@/lib/errors";
import { getSessionUser } from "@/lib/guards";
import { getTicketDetail, type TicketDetail } from "@/lib/services/tickets";
import { listSupportAgents } from "@/lib/services/users";

export const metadata: Metadata = {
  title: "Ticket",
};

type PageParams = { params: Promise<{ id: string }> };

export default async function TicketDetailPage({ params }: PageParams) {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;

  let ticket: TicketDetail;
  try {
    ticket = await getTicketDetail(user, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const agents = user.role === "ADMIN" ? await listSupportAgents() : [];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <div className="flex flex-col gap-3">
        <Link
          href="/tickets"
          className="text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
        >
          ← Back to tickets
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          {ticket.subject}
        </h1>

        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <span>
            Opened {ticket.createdAt.toISOString().slice(0, 10)} by{" "}
            {ticket.customer.name}
          </span>
        </div>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="sr-only">Description</h2>
        <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
          {ticket.description}
        </p>
      </section>

      {user.role === "ADMIN" ? (
        <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Manage ticket
          </h2>
          <TicketAdminControls
            ticketId={ticket.id}
            status={ticket.status}
            priority={ticket.priority}
            assignedToId={ticket.assignedTo?.id ?? null}
            agents={agents}
          />
        </section>
      ) : null}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          Replies ({ticket.replies.length})
        </h2>

        {ticket.replies.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            No replies yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ticket.replies.map((reply) => (
              <li
                key={reply.id}
                className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {reply.author.name}
                  </span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
                    {reply.author.role === "ADMIN" ? "Support" : "Customer"}
                  </span>
                  <time dateTime={reply.createdAt.toISOString()}>
                    {reply.createdAt.toISOString().replace("T", " ").slice(0, 16)}
                  </time>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                  {reply.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <ReplyForm ticketId={ticket.id} />
      </section>
    </main>
  );
}
