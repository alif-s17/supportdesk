"use client";

import Link from "next/link";
import { useState } from "react";

type ChatMessage = { role: "USER" | "ASSISTANT" | "SYSTEM" | string; content: string };

export function SupportAgentChat({
  initialMessages,
  initialConversationId,
}: {
  initialMessages: ChatMessage[];
  initialConversationId?: string;
}) {
  const [conversationId, setConversationId] = useState<string | undefined>(
    initialConversationId,
  );
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [escalated, setEscalated] = useState(false);

  async function send() {
    const message = draft.trim();
    if (!message || pending) return;
    setPending(true);
    setError(null);
    setDraft("");
    setMessages((current) => [...current, { role: "USER", content: message }]);
    try {
      const response = await fetch("/api/ai/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message }),
      });
      const data = (await response.json().catch(() => null)) as
        | {
            conversationId?: string;
            message?: string;
            escalated?: boolean;
            error?: { message?: string };
          }
        | null;
      if (!response.ok || !data?.message) {
        throw new Error(data?.error?.message ?? "The assistant could not reply.");
      }
      setConversationId(data.conversationId);
      setEscalated(Boolean(data.escalated));
      setMessages((current) => [
        ...current,
        { role: "ASSISTANT", content: data.message as string },
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not reach the assistant.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-72 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {messages.length ? (
          messages
            .filter((m) => m.role !== "SYSTEM")
            .map((message, index) => (
              <div
                key={`${index}-${message.role}`}
                className={
                  message.role === "USER"
                    ? "self-end rounded-2xl bg-indigo-600 px-4 py-2.5 text-sm leading-6 text-white"
                    : "self-start rounded-2xl bg-slate-100 px-4 py-2.5 text-sm leading-6 text-slate-800"
                }
              >
                <span className="whitespace-pre-wrap">{message.content}</span>
              </div>
            ))
        ) : (
          <p className="text-sm text-slate-500">
            Ask a support question, check a ticket you own, or search past
            tickets. The assistant can use approved tools, but a human takes
            over whenever it is unsure or not allowed.
          </p>
        )}
        {pending ? <p className="text-sm text-slate-400">Assistant is working…</p> : null}
      </div>

      {escalated ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          This conversation was escalated toward a human. If you still need
          help right away,{" "}
          <Link href="/tickets/new" className="font-semibold underline">
            open a ticket
          </Link>
          .
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
          placeholder="Type a message…"
          maxLength={2000}
          aria-label="Message the support assistant"
          className="min-w-64 flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm text-zinc-900"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={pending || !draft.trim()}
          className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
