"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Status = "DRAFT" | "PUBLISHED" | "ARCHIVED";

const statuses: Status[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

export function KnowledgeEditor({
  articleId,
  initialTitle,
  initialContent,
  initialStatus,
  canDelete,
}: {
  articleId?: string;
  initialTitle?: string;
  initialContent?: string;
  initialStatus?: Status;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const editing = Boolean(articleId);
  const [title, setTitle] = useState(initialTitle ?? "");
  const [content, setContent] = useState(initialContent ?? "");
  const [status, setStatus] = useState<Status>(initialStatus ?? "DRAFT");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function request(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (method === "DELETE" && response.ok) return null;
    const data = (await response.json().catch(() => null)) as
      | { error?: { message?: string }; article?: { id: string }; chunkCount?: number }
      | null;
    if (!response.ok) {
      throw new Error(data?.error?.message ?? "The request failed.");
    }
    return data;
  }

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    setSaved(null);
    try {
      await action();
    } catch (actionError) {
      setError(
        actionError instanceof Error ? actionError.message : "Something went wrong.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleSave() {
    await run(async () => {
      if (editing) {
        await request(`/api/knowledge/${articleId}`, "PATCH", {
          title: title.trim(),
          content: content.trim(),
          status,
        });
        setSaved("Article saved and re-indexed if published.");
        router.refresh();
      } else {
        const data = await request("/api/knowledge", "POST", {
          title: title.trim(),
          content: content.trim(),
          status,
        });
        if (data?.article?.id) {
          router.push(`/knowledge/${data.article.id}`);
        } else {
          router.refresh();
        }
      }
    });
  }

  async function handleReindex() {
    await run(async () => {
      const data = await request(`/api/knowledge/${articleId}/reindex`, "POST");
      setSaved(`Re-indexed into ${data?.chunkCount ?? 0} chunks.`);
      router.refresh();
    });
  }

  async function handleDelete() {
    await run(async () => {
      await request(`/api/knowledge/${articleId}`, "DELETE");
      router.push("/knowledge");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={160}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Status
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
          className="w-48 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900"
        >
          {statuses.map((value) => (
            <option key={value} value={value}>
              {value.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Content (markdown headings `##` become chunk sections)
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={14}
          maxLength={20_000}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-zinc-900"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {saved ? <p className="text-sm text-emerald-700">{saved}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={pending}
          className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
        >
          {pending ? "Saving…" : editing ? "Save changes" : "Create article"}
        </button>
        {editing ? (
          <button
            type="button"
            onClick={() => void handleReindex()}
            disabled={pending}
            className="rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50"
          >
            Re-index
          </button>
        ) : null}
        {editing && canDelete ? (
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={pending}
            className="rounded-full border border-rose-200 px-5 py-2.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
          >
            Delete
          </button>
        ) : null}
      </div>
    </div>
  );
}
