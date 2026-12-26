import { priorityLabels, statusLabels } from "@/components/ticket-badges";

type Option = { id: string; name: string };

export function TicketFilters({
  q,
  status,
  priority,
  categoryId,
  assigneeId,
  tagId,
  from,
  to,
  queue,
  categories,
  agents,
  tags,
}: {
  q: string;
  status: string;
  priority: string;
  categoryId: string;
  assigneeId: string;
  tagId: string;
  from: string;
  to: string;
  queue: string;
  categories: Option[];
  agents: Option[];
  tags: Option[];
}) {
  const inputClass =
    "min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

  return (
    <form
      method="get"
      action="/tickets"
      className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
    >
      <input type="hidden" name="queue" value={queue} />
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500 sm:col-span-2">
        Search tickets
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Subject, description, or reply"
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Status
        <select name="status" defaultValue={status} className={inputClass}>
          <option value="">Any status</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Priority
        <select name="priority" defaultValue={priority} className={inputClass}>
          <option value="">Any priority</option>
          {Object.entries(priorityLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Category
        <select name="categoryId" defaultValue={categoryId} className={inputClass}>
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Assignee
        <select name="assigneeId" defaultValue={assigneeId} className={inputClass}>
          <option value="">Anyone</option>
          <option value="unassigned">Unassigned</option>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>{agent.name}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Tag
        <select name="tagId" defaultValue={tagId} className={inputClass}>
          <option value="">Any tag</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>{tag.name}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        From
        <input type="date" name="from" defaultValue={from} className={inputClass} />
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
        Through
        <input type="date" name="to" defaultValue={to} className={inputClass} />
      </label>

      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
        <button
          type="submit"
          className="min-h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          Apply filters
        </button>
        <a
          href={`/tickets?queue=${encodeURIComponent(queue)}`}
          className="inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
        >
          Clear
        </a>
      </div>
    </form>
  );
}
