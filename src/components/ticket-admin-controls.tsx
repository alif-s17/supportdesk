"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  priorityLabels,
  statusLabels,
} from "@/components/ticket-badges";
import type { Priority, TicketStatus } from "@/generated/prisma/enums";

const statuses = Object.keys(statusLabels) as TicketStatus[];
const priorities = Object.keys(priorityLabels) as Priority[];

export function TicketAdminControls({
  ticketId,
  status,
  priority,
  assignedToId,
  agents,
}: {
  ticketId: string;
  status: TicketStatus;
  priority: Priority;
  assignedToId: string | null;
  agents: Array<{ id: string; name: string; email: string }>;
}) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState<TicketStatus>(status);
  const [nextPriority, setNextPriority] = useState<Priority>(priority);
  const [nextAssignedToId, setNextAssignedToId] = useState<string>(
    assignedToId ?? "",
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const unchanged =
    nextStatus === status &&
    nextPriority === priority &&
    (nextAssignedToId || null) === assignedToId;

  async function handleSubmit() {
    setPending(true);
    setError(null);
    setSaved(false);

    const response = await fetch(`/api/tickets/${ticketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus,
        priority: nextPriority,
        assignedToId: nextAssignedToId || null,
      }),
    });

    setPending(false);

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      setError(body?.error?.message ?? "Could not update the ticket.");
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Status
          <select
            value={nextStatus}
            onChange={(event) =>
              setNextStatus(event.target.value as TicketStatus)
            }
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {statuses.map((value) => (
              <option key={value} value={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Priority
          <select
            value={nextPriority}
            onChange={(event) =>
              setNextPriority(event.target.value as Priority)
            }
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {priorities.map((value) => (
              <option key={value} value={value}>
                {priorityLabels[value]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Assigned to
          <select
            value={nextAssignedToId}
            onChange={(event) => setNextAssignedToId(event.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Unassigned</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} ({agent.email})
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={pending || unchanged}
          className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        {saved && !unchanged ? (
          <span className="text-sm text-emerald-700 dark:text-emerald-400">
            Saved.
          </span>
        ) : null}
      </div>
    </div>
  );
}
