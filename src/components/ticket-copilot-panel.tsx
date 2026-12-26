"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { AiSuggestionView } from "@/components/ticket-ai-panel";

type DraftPayload = {
  replyBody: string;
  suggestedSteps: string[];
  citationChunkIds: string[];
  confidence: number;
  hasEvidence: boolean;
  sources?: Array<{
    chunkId: string;
    articleId: string;
    slug: string;
    title: string;
    heading: string | null;
  }>;
};

function asDraft(payload: unknown): DraftPayload | null {
  if (typeof payload !== "object" || payload === null) return null;
  const candidate = payload as Partial<DraftPayload>;
  if (typeof candidate.replyBody !== "string") return null;
  return {
    replyBody: candidate.replyBody,
    suggestedSteps: candidate.suggestedSteps ?? [],
    citationChunkIds: candidate.citationChunkIds ?? [],
    confidence: candidate.confidence ?? 0,
    hasEvidence: candidate.hasEvidence ?? false,
    sources: candidate.sources ?? [],
  };
}

async function postJson(url: string, body?: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new Error(data?.error?.message ?? "The request failed.");
  }
  return data;
}

/**
 * Agent reply copilot panel. The AI only drafts; sending happens when the
 * agent explicitly clicks "Send as reply" with the (possibly edited) text,
 * through the normal replies endpoint as that agent.
 */
export function TicketCopilotPanel({
  ticketId,
  initialSuggestions,
}: {
  ticketId: string;
  initialSuggestions: AiSuggestionView[];
}) {
  const router = useRouter();
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editState, setEditState] = useState<{
    suggestionId: string;
    text: string;
  } | null>(null);

  const pendingDraft = suggestions.find(
    (s) => s.status === "PENDING" && s.workflow === "draft-reply",
  );
  const draft = pendingDraft ? asDraft(pendingDraft.payload) : null;
  const draftText =
    pendingDraft && editState?.suggestionId === pendingDraft.id
      ? editState.text
      : (draft?.replyBody ?? "");

  async function generate() {
    setPending("generate");
    setError(null);
    try {
      const data = (await postJson(
        `/api/tickets/${ticketId}/ai/draft-reply`,
      )) as {
        suggestion: {
          suggestionId: string;
          workflow: string;
          payload: unknown;
          model?: string;
          createdAt: string;
        };
      };
      setSuggestions((current) => [
        {
          id: data.suggestion.suggestionId,
          workflow: data.suggestion.workflow,
          promptVersion: "1",
          model: data.suggestion.model ?? "",
          status: "PENDING",
          payload: data.suggestion.payload,
          createdAt: data.suggestion.createdAt,
          feedback: null,
        },
        ...current,
      ]);
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Draft failed.",
      );
    } finally {
      setPending(null);
    }
  }

  async function recordDecision(
    suggestionId: string,
    action: "ACCEPTED" | "EDITED" | "REJECTED",
    finalPayload?: unknown,
  ) {
    const data = (await postJson(
      `/api/tickets/${ticketId}/ai/suggestions/${suggestionId}/feedback`,
      finalPayload ? { action, finalPayload } : { action },
    )) as { suggestion: AiSuggestionView };
    setSuggestions((current) =>
      current.map((s) => (s.id === suggestionId ? data.suggestion : s)),
    );
  }

  async function sendReply() {
    if (!pendingDraft || !draft) return;
    setPending("send");
    setError(null);
    try {
      // The explicit human send: same endpoint and identity as the manual
      // reply form. Feedback is recorded after a successful send so the
      // recorded final text is exactly what the customer received.
      await postJson(`/api/tickets/${ticketId}/replies`, {
        message: draftText.trim(),
      });
      const edited = draftText.trim() !== draft.replyBody.trim();
      await recordDecision(
        pendingDraft.id,
        edited ? "EDITED" : "ACCEPTED",
        edited
          ? {
              replyBody: draftText.trim(),
              suggestedSteps: draft.suggestedSteps,
              citationChunkIds: draft.citationChunkIds,
            }
          : undefined,
      );
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not send.",
      );
    } finally {
      setPending(null);
    }
  }

  async function reject() {
    if (!pendingDraft) return;
    setPending("reject");
    setError(null);
    try {
      await recordDecision(pendingDraft.id, "REJECTED");
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not reject.",
      );
    } finally {
      setPending(null);
    }
  }

  const decided = suggestions.filter((s) => s.status !== "PENDING");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void generate()}
          disabled={pending !== null}
          className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending === "generate" ? "Drafting…" : "Draft a reply with AI"}
        </button>
        <span className="text-xs text-slate-500">
          Drafts are grounded in retrieved knowledge articles when available
          and are never sent automatically.
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {pendingDraft && draft ? (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            AI reply draft · prompt v{pendingDraft.promptVersion} ·{" "}
            {Math.round(draft.confidence * 100)}% confidence
            {draft.hasEvidence ? "" : " · no knowledge evidence retrieved"}
          </p>
          <textarea
            value={draftText}
            onChange={(e) =>
              setEditState({ suggestionId: pendingDraft.id, text: e.target.value })
            }
            rows={7}
            maxLength={4000}
            aria-label="Edit AI reply draft"
            className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm leading-6 text-slate-800"
          />
          {draft.suggestedSteps.length ? (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Suggested steps for the customer
              </p>
              <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                {draft.suggestedSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {draft.sources?.length ? (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Evidence used
              </p>
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {draft.sources
                  .filter((s) => draft.citationChunkIds.includes(s.chunkId))
                  .map((source) => (
                    <li key={source.chunkId}>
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
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void sendReply()}
              disabled={pending !== null || !draftText.trim()}
              className="rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              {pending === "send" ? "Sending…" : "Send as reply (reviewed by you)"}
            </button>
            <button
              type="button"
              onClick={() => void reject()}
              disabled={pending !== null}
              className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50"
            >
              Reject draft
            </button>
          </div>
        </div>
      ) : null}

      {decided.length ? (
        <ul className="flex flex-col gap-1 text-xs text-slate-500">
          {decided.map((s) => (
            <li key={s.id}>
              Reply draft · {s.feedback?.action.toLowerCase() ?? s.status.toLowerCase()} ·{" "}
              {new Date(s.createdAt).toLocaleDateString("en")}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
