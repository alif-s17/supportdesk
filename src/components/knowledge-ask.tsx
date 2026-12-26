"use client";

import Link from "next/link";
import { useState } from "react";

type RagResponse = {
  abstained: boolean;
  answer: string | null;
  sources: Array<{
    chunkId: string;
    articleId: string;
    slug: string;
    title: string;
    heading: string | null;
    similarity: number;
  }>;
};

export function KnowledgeAsk() {
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RagResponse | null>(null);

  async function handleSubmit() {
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/knowledge/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim() }),
      });
      const data = (await response.json().catch(() => null)) as
        | (RagResponse & { error?: { message?: string } })
        | null;
      if (!response.ok) {
        throw new Error(data?.error?.message ?? "Could not answer that question.");
      }
      setResult(data as RagResponse);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not connect to SupportDesk.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && question.trim().length >= 3) {
              void handleSubmit();
            }
          }}
          placeholder="Ask about password resets, billing, tickets…"
          maxLength={500}
          aria-label="Ask the knowledge base"
          className="min-w-64 flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm text-zinc-900"
        />
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={pending || question.trim().length < 3}
          className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending ? "Searching…" : "Ask"}
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {result ? (
        result.abstained ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">The knowledge base does not cover this yet.</p>
            <p className="mt-1">
              No published article matches your question closely enough, so no
              answer was generated. Try rephrasing, or{" "}
              <Link href="/tickets/new" className="font-semibold underline">
                open a ticket
              </Link>{" "}
              and support will help directly.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-800">
              {result.answer}
            </p>
            {result.sources.length ? (
              <div className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                  Sources
                </p>
                <ul className="mt-1 flex flex-col gap-1">
                  {result.sources.map((source) => (
                    <li key={source.chunkId} className="text-sm">
                      <Link
                        href={`/knowledge/${source.articleId}`}
                        className="font-medium text-indigo-700 underline-offset-2 hover:underline"
                      >
                        {source.title}
                        {source.heading ? ` — ${source.heading}` : ""}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
