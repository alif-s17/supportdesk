import type { Priority, TicketStatus } from "@/generated/prisma/enums";

const statusStyles: Record<TicketStatus, string> = {
  OPEN: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  IN_PROGRESS:
    "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  RESOLVED:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  CLOSED: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
};

const priorityStyles: Record<Priority, string> = {
  LOW: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  MEDIUM:
    "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  HIGH: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
};

export const statusLabels: Record<TicketStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const priorityLabels: Record<Priority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${priorityStyles[priority]}`}
    >
      {priorityLabels[priority]}
    </span>
  );
}
