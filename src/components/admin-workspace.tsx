"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "AGENT" | "ADMIN";
  createdAt: Date;
};
type NamedItem = { id: string; name: string };
type Panel = "team" | "taxonomy" | "sla";

export function AdminWorkspace({
  users,
  categories,
  tags,
  policy,
}: {
  users: UserRow[];
  categories: NamedItem[];
  tags: NamedItem[];
  policy: { firstResponseHours: number; resolutionHours: number };
}) {
  const [panel, setPanel] = useState<Panel>("team");

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Administration" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {([
          ["team", "Team & access"],
          ["taxonomy", "Categories & tags"],
          ["sla", "SLA policy"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={panel === id}
            onClick={() => setPanel(id)}
            className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              panel === id ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {panel === "team" ? <TeamPanel users={users} /> : null}
      {panel === "taxonomy" ? <TaxonomyPanel categories={categories} tags={tags} /> : null}
      {panel === "sla" ? (
        <SlaPanel
          key={`${policy.firstResponseHours}:${policy.resolutionHours}`}
          policy={policy}
        />
      ) : null}
    </div>
  );
}

function TeamPanel({ users }: { users: UserRow[] }) {
  const router = useRouter();
  const [roles, setRoles] = useState<Record<string, UserRow["role"]>>(
    Object.fromEntries(users.map((user) => [user.id, user.role])),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error?: string; success?: string } | null>(null);

  async function saveRole(user: UserRow) {
    setBusy(user.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: roles[user.id] }),
      });
      const body = (await response.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      if (!response.ok) {
        setMessage({ error: body?.error?.message ?? "Could not update access." });
        return;
      }
      setMessage({ success: `Access updated for ${user.name}.` });
      router.refresh();
    } catch (requestError) {
      setMessage({ error: requestError instanceof Error ? requestError.message : "Request failed." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">Team and account access</h2>
        <p className="mt-1 text-sm text-slate-500">Promote registered users to agents or administrators. Role changes take effect immediately.</p>
      </div>
      {message?.error ? <p role="alert" className="bg-rose-50 px-5 py-3 text-sm text-rose-700">{message.error}</p> : null}
      {message?.success ? <p role="status" className="bg-emerald-50 px-5 py-3 text-sm text-emerald-700">{message.success}</p> : null}
      <div className="divide-y divide-slate-100">
        {users.map((user) => (
          <div key={user.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label={`Role for ${user.name}`}
                value={roles[user.id] ?? user.role}
                onChange={(event) =>
                  setRoles((current) => ({ ...current, [user.id]: event.target.value as UserRow["role"] }))
                }
                className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="AGENT">Agent</option>
                <option value="ADMIN">Admin</option>
              </select>
              <button
                type="button"
                onClick={() => void saveRole(user)}
                disabled={busy === user.id || roles[user.id] === user.role}
                className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy === user.id ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function TaxonomyPanel({
  categories,
  tags,
}: {
  categories: NamedItem[];
  tags: NamedItem[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"category" | "tag">("category");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string } | null>(null);

  async function createItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const response = await fetch("/api/ticket-metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, name: String(formData.get("name") ?? "") }),
      });
      const body = (await response.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      if (!response.ok) {
        setMessage({ error: body?.error?.message ?? "Could not create item." });
        return;
      }
      form.reset();
      setMessage({ success: `${kind === "category" ? "Category" : "Tag"} created.` });
      router.refresh();
    } catch (requestError) {
      setMessage({ error: requestError instanceof Error ? requestError.message : "Request failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r">
        <h2 className="font-semibold text-slate-900">Ticket taxonomy</h2>
        <p className="mt-1 text-sm text-slate-500">Keep queue filters useful with concise categories and labels.</p>
        {message?.error ? <p role="alert" className="mt-4 text-sm text-rose-700">{message.error}</p> : null}
        {message?.success ? <p role="status" className="mt-4 text-sm text-emerald-700">{message.success}</p> : null}
        <form onSubmit={createItem} className="mt-5 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
            Type
            <select value={kind} onChange={(event) => setKind(event.target.value as "category" | "tag")} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">
              <option value="category">Category</option>
              <option value="tag">Tag</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
            Name
            <input name="name" required minLength={2} maxLength={40} className="min-h-10 rounded-xl border border-slate-200 px-3 text-sm text-slate-800 outline-none focus:border-indigo-400" placeholder="e.g. Billing" />
          </label>
          <button disabled={busy} className="min-h-10 self-start rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {busy ? "Creating…" : "Add item"}
          </button>
        </form>
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-2">
        <NamedList title="Categories" items={categories} />
        <NamedList title="Tags" items={tags} />
      </div>
    </section>
  );
}

function NamedList({ title, items }: { title: string; items: NamedItem[] }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title} <span className="text-slate-400">({items.length})</span></h3>
      {items.length ? (
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => <li key={item.id} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">{item.name}</li>)}
        </ul>
      ) : <p className="text-sm text-slate-400">No {title.toLowerCase()} added yet.</p>}
    </div>
  );
}

function SlaPanel({
  policy,
}: {
  policy: { firstResponseHours: number; resolutionHours: number };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string } | null>(null);

  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/sla", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstResponseHours: Number(formData.get("firstResponseHours")),
          resolutionHours: Number(formData.get("resolutionHours")),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      if (!response.ok) {
        setMessage({ error: body?.error?.message ?? "Could not update SLA policy." });
        return;
      }
      setMessage({ success: "SLA policy updated. New tickets will use these targets." });
      router.refresh();
    } catch (requestError) {
      setMessage({ error: requestError instanceof Error ? requestError.message : "Request failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="max-w-2xl">
        <h2 className="font-semibold text-slate-900">Basic service targets</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">Deadlines are measured in elapsed hours from ticket creation. Business-hour calendars are intentionally not included in this phase.</p>
        {message?.error ? <p role="alert" className="mt-4 text-sm text-rose-700">{message.error}</p> : null}
        {message?.success ? <p role="status" className="mt-4 text-sm text-emerald-700">{message.success}</p> : null}
        <form onSubmit={savePolicy} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
            First response target (hours)
            <input name="firstResponseHours" type="number" min={1} max={720} defaultValue={policy.firstResponseHours} required className="min-h-11 rounded-xl border border-slate-200 px-3 text-sm text-slate-800" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">
            Resolution target (hours)
            <input name="resolutionHours" type="number" min={1} max={720} defaultValue={policy.resolutionHours} required className="min-h-11 rounded-xl border border-slate-200 px-3 text-sm text-slate-800" />
          </label>
          <button disabled={busy} className="min-h-11 self-start rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:col-span-2">
            {busy ? "Saving…" : "Save SLA policy"}
          </button>
        </form>
      </div>
    </section>
  );
}
