import {
  priorityLabels,
  statusLabels,
} from "@/components/ticket-badges";

/**
 * A plain GET form so filtering works without JavaScript. The page reads the
 * same query parameters and renders the filtered list on the server.
 */
export function TicketFilters({
  q,
  status,
  priority,
}: {
  q: string;
  status: string;
  priority: string;
}) {
  return (
    <form
      method="get"
      action="/tickets"
      className="flex flex-wrap items-end gap-3"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Search subjects
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="e.g. password"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-300"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Status
        <select
          name="status"
          defaultValue={status}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Any</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Priority
        <select
          name="priority"
          defaultValue={priority}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Any</option>
          {Object.entries(priorityLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="submit"
        className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
      >
        Filter
      </button>
    </form>
  );
}
