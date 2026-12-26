import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ReplyForm } from "@/components/reply-form";
import { TicketAiPanel } from "@/components/ticket-ai-panel";
import { TicketCopilotPanel } from "@/components/ticket-copilot-panel";
import { TicketAdminControls } from "@/components/ticket-admin-controls";
import { TicketNoteForm } from "@/components/ticket-note-form";
import { TicketTabs } from "@/components/ticket-tabs";
import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { ApiError } from "@/lib/errors";
import { getSessionUser } from "@/lib/guards";
import { listTicketActivity, getTicketDetail, type TicketDetail } from "@/lib/services/tickets";
import { listTicketNotes } from "@/lib/services/ticket-notes";
import { listSupportAgents } from "@/lib/services/users";
import { listTicketMetadata } from "@/lib/services/ticket-metadata";
import { listAiSuggestions } from "@/lib/services/ai-suggestions";

export const metadata: Metadata = { title: "Ticket details" };

type PageParams = { params: Promise<{ id: string }> };

const eventLabels: Record<string, string> = {
  CREATED: "Ticket created",
  STATUS_CHANGED: "Status updated",
  PRIORITY_CHANGED: "Priority updated",
  ASSIGNMENT_CHANGED: "Assignment updated",
  CATEGORY_CHANGED: "Category updated",
  TAGS_CHANGED: "Tags updated",
  REPLY_ADDED: "Public reply added",
  NOTE_ADDED: "Internal note added",
};

type AiSuggestionRow = Awaited<ReturnType<typeof listAiSuggestions>>[number];

function serializedSuggestions(rows: AiSuggestionRow[]) {
  return rows.map((suggestion) => ({
    id: suggestion.id,
    workflow: suggestion.workflow,
    promptVersion: suggestion.promptVersion,
    model: suggestion.model,
    status: suggestion.status,
    payload: suggestion.payload,
    createdAt: suggestion.createdAt.toISOString(),
    feedback: suggestion.feedback
      ? { action: suggestion.feedback.action }
      : null,
  }));
}

function readableValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "None";
  if (Array.isArray(value)) return value.length ? `${value.length} tag(s)` : "No tags";
  if (typeof value === "string") return value.replaceAll("_", " ").toLowerCase();
  return String(value);
}

export default async function TicketDetailPage({ params }: PageParams) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;
  let ticket: TicketDetail;
  try {
    ticket = await getTicketDetail(user, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const staff = user.role !== "CUSTOMER";
  const [agents, metadata, notes, activity, aiSuggestions] = staff
    ? await Promise.all([
        user.role === "ADMIN" ? listSupportAgents() : Promise.resolve([]),
        listTicketMetadata(),
        listTicketNotes(user, id),
        listTicketActivity(user, id),
        listAiSuggestions(user, id),
      ])
    : [[], { categories: [], tags: [] }, [], [], []];

  const conversation = (
    <div className="flex flex-col gap-5">
      <article className="rounded-2xl bg-slate-50 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800">{ticket.customer.name}</span>
          <time className="text-xs text-slate-500" dateTime={ticket.createdAt.toISOString()}>
            {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(ticket.createdAt)}
          </time>
        </div>
        <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{ticket.description}</p>
      </article>

      {ticket.replies.map((reply) => (
        <article key={reply.id} className={`rounded-2xl border p-4 sm:p-5 ${
          reply.author.role !== "CUSTOMER"
            ? "border-indigo-100 bg-indigo-50/60"
            : "border-slate-200 bg-white"
        }`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800">{reply.author.name}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                reply.author.role !== "CUSTOMER" ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600"
              }`}>
                {reply.author.role === "CUSTOMER" ? "Customer" : "Support"}
              </span>
            </div>
            <time className="text-xs text-slate-500" dateTime={reply.createdAt.toISOString()}>
              {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(reply.createdAt)}
            </time>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{reply.message}</p>
        </article>
      ))}

      <div className="rounded-2xl border border-slate-200 p-4 sm:p-5">
        <ReplyForm ticketId={ticket.id} />
      </div>
    </div>
  );

  const privateNotes = staff ? (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Private workspace: customers never receive or see internal notes.
      </div>
      {notes.length ? (
        <ul className="flex flex-col gap-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-950">{note.author.name} · Internal note</span>
                <time dateTime={note.createdAt.toISOString()} className="text-amber-800/70">
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(note.createdAt)}
                </time>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-6 text-amber-950">{note.message}</p>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-500">No internal notes yet.</p>}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
        <TicketNoteForm ticketId={ticket.id} />
      </div>
    </div>
  ) : undefined;

  const activityTimeline = staff ? (
    activity.length ? (
      <ol className="relative ml-2 flex flex-col gap-0 border-l border-slate-200 pl-6">
        {activity.map((event) => {
          const details = event.details as Record<string, unknown>;
          return (
            <li key={event.id} className="relative pb-6 last:pb-0">
              <span className="absolute -left-[31px] top-1 grid size-3 place-items-center rounded-full border-2 border-indigo-500 bg-white" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">{eventLabels[event.type] ?? "Ticket updated"}</p>
                <time dateTime={event.createdAt.toISOString()} className="text-xs text-slate-500">
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(event.createdAt)}
                </time>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {event.actor?.name ?? "System"}{event.actor?.role ? ` · ${event.actor.role.toLowerCase()}` : ""}
              </p>
              {Object.keys(details).length ? (
                <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {Object.entries(details).map(([key, value]) => (
                    <div key={key} className="flex gap-1 text-xs">
                      <dt className="capitalize text-slate-400">{key.replaceAll(/([A-Z])/g, " $1")}:</dt>
                      <dd className="text-slate-600">{readableValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </li>
          );
        })}
      </ol>
    ) : <p className="text-sm text-slate-500">No activity recorded yet.</p>
  ) : undefined;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/tickets" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-indigo-700">
        <span aria-hidden="true">←</span> Back to {staff ? "queue" : "your tickets"}
      </Link>

      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.category ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{ticket.category.name}</span> : null}
            {ticket.tags.map((tag) => <span key={tag.id} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{tag.name}</span>)}
          </div>
          <h1 className="break-words text-3xl font-bold tracking-tight text-slate-950">{ticket.subject}</h1>
          <p className="mt-2 text-sm text-slate-500">
            Opened by {ticket.customer.name} · {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(ticket.createdAt)}
            {staff ? ` · ${ticket.assignedTo ? `Assigned to ${ticket.assignedTo.name}` : "Unassigned"}` : ""}
          </p>
        </div>
        {staff ? (
          <span className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold ${
            ticket.slaState === "ON_TRACK" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}>
            {ticket.slaState === "ON_TRACK" ? "Within SLA" : ticket.slaState === "RESPONSE_OVERDUE" ? "First response overdue" : "Resolution overdue"}
          </span>
        ) : null}
      </header>

      {staff ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-900">Ticket controls</h2>
              <p className="mt-1 text-xs text-slate-500">Changes are recorded in the activity timeline.</p>
            </div>
            {ticket.resolutionDueAt ? (
              <span className="text-xs text-slate-500">
                Resolution due {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(ticket.resolutionDueAt)}
              </span>
            ) : null}
          </div>
          <TicketAdminControls
            ticketId={ticket.id}
            status={ticket.status}
            priority={ticket.priority}
            assignedToId={ticket.assignedTo?.id ?? null}
            agents={agents}
            categoryId={ticket.category?.id ?? null}
            categories={metadata.categories}
            tagIds={ticket.tags.map(({ id: tagId }) => tagId)}
            tags={metadata.tags}
            canAssign={user.role === "ADMIN"}
          />
        </section>
      ) : null}

      {staff ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">AI assistance</h2>
            <p className="mt-1 text-xs text-slate-500">
              Suggestions are labeled AI-generated and require staff review before anything is applied.
            </p>
          </div>
          <TicketAiPanel
            ticketId={ticket.id}
            categories={metadata.categories}
            tags={metadata.tags}
            initialSuggestions={serializedSuggestions(aiSuggestions)}
          />
        </section>
      ) : null}

      {staff ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Reply copilot</h2>
            <p className="mt-1 text-xs text-slate-500">
              The AI drafts a reply from the conversation and retrieved knowledge. You review, edit, and send it yourself.
            </p>
          </div>
          <TicketCopilotPanel
            ticketId={ticket.id}
            initialSuggestions={serializedSuggestions(aiSuggestions)}
          />
        </section>
      ) : null}

      <TicketTabs
        conversation={conversation}
        notes={privateNotes}
        activity={activityTimeline}
      />
    </main>
  );
}
