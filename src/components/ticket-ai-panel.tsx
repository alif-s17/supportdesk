"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Priority } from "@/generated/prisma/enums";

export type AiSuggestionView = {
  id: string;
  workflow: string;
  promptVersion: string;
  model: string;
  status: "PENDING" | "APPLIED" | "REJECTED";
  payload: unknown;
  createdAt: string;
  feedback: { action: string } | null;
};

type ClassificationPayload = {
  categoryName: string | null;
  priority: Priority;
  tagNames: string[];
  reason: string;
  confidence: number;
};

type SummaryPayload = {
  summary: string;
  issue: string;
  attemptedSteps: string[];
  unresolvedQuestions: string[];
  sourceTruncated?: boolean;
};

const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH"];

function isClassification(payload: unknown): payload is ClassificationPayload {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "categoryName" in payload &&
    "priority" in payload
  );
}

function isSummary(payload: unknown): payload is SummaryPayload {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "summary" in payload &&
    "issue" in payload
  );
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
    throw new Error(data?.error?.message ?? "The AI request failed.");
  }
  return data;
}

export function TicketAiPanel({
  ticketId,
  categories,
  tags,
  initialSuggestions,
}: {
  ticketId: string;
  categories: Array<{ id: string; name: string }>;
  tags: Array<{ id: string; name: string }>;
  initialSuggestions: AiSuggestionView[];
}) {
  const router = useRouter();
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingClassification = suggestions.find(
    (s) => s.status === "PENDING" && s.workflow === "classify-ticket",
  );
  const pendingSummary = suggestions.find(
    (s) => s.status === "PENDING" && s.workflow === "summarize-ticket",
  );

  // Editable copies of the pending suggestions, keyed by suggestion id so a
  // newly generated suggestion starts from its own payload (derived state,
  // no effect needed).
  const [classEditsState, setClassEditsState] = useState<{
    suggestionId: string;
    categoryName: string;
    priority: Priority;
    tagNames: string[];
  } | null>(null);
  const classPayload =
    pendingClassification && isClassification(pendingClassification.payload)
      ? pendingClassification.payload
      : null;
  const classEdits =
    pendingClassification && classEditsState?.suggestionId === pendingClassification.id
      ? classEditsState
      : classPayload
        ? {
            suggestionId: pendingClassification!.id,
            categoryName: classPayload.categoryName ?? "",
            priority: classPayload.priority,
            tagNames: classPayload.tagNames,
          }
        : null;
  const setClassEdits = (
    next: Omit<NonNullable<typeof classEditsState>, "suggestionId">,
  ) => {
    if (!pendingClassification) return;
    setClassEditsState({ suggestionId: pendingClassification.id, ...next });
  };

  const [summaryEditState, setSummaryEditState] = useState<{
    suggestionId: string;
    text: string;
  } | null>(null);
  const summaryPayloadDirect =
    pendingSummary && isSummary(pendingSummary.payload)
      ? pendingSummary.payload
      : null;
  const summaryEdit =
    pendingSummary && summaryEditState?.suggestionId === pendingSummary.id
      ? summaryEditState.text
      : (summaryPayloadDirect?.summary ?? null);
  const setSummaryEdit = (text: string) => {
    if (!pendingSummary) return;
    setSummaryEditState({ suggestionId: pendingSummary.id, text });
  };

  async function generate(kind: "classify" | "summarize") {
    setPending(kind);
    setError(null);
    try {
      const data = (await postJson(
        `/api/tickets/${ticketId}/ai/${kind}`,
      )) as {
        suggestion: {
          suggestionId: string;
          workflow: string;
          payload: unknown;
          model?: string;
          createdAt: string;
        };
      };
      const created: AiSuggestionView = {
        id: data.suggestion.suggestionId,
        workflow: data.suggestion.workflow,
        promptVersion: "1",
        model: data.suggestion.model ?? "",
        status: "PENDING",
        payload: data.suggestion.payload,
        createdAt: data.suggestion.createdAt,
        feedback: null,
      };
      setSuggestions((current) => [created, ...current]);
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not generate a suggestion.",
      );
    } finally {
      setPending(null);
    }
  }

  async function decide(
    suggestion: AiSuggestionView,
    body: { action: string; finalPayload?: unknown },
  ) {
    setPending(suggestion.id);
    setError(null);
    try {
      const data = (await postJson(
        `/api/tickets/${ticketId}/ai/suggestions/${suggestion.id}/feedback`,
        body,
      )) as { suggestion: AiSuggestionView };
      setSuggestions((current) =>
        current.map((s) => (s.id === suggestion.id ? data.suggestion : s)),
      );
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not save your review.",
      );
    } finally {
      setPending(null);
    }
  }

  const classificationPayload =
    pendingClassification && isClassification(pendingClassification.payload)
      ? pendingClassification.payload
      : null;

  function applyClassification() {
    if (!pendingClassification || !classEdits) return;
    const edited = {
      categoryName: classEdits.categoryName || null,
      priority: classEdits.priority,
      tagNames: classEdits.tagNames,
    };
    const unchanged =
      classificationPayload !== null &&
      edited.categoryName === classificationPayload.categoryName &&
      edited.priority === classificationPayload.priority &&
      JSON.stringify([...edited.tagNames].sort()) ===
        JSON.stringify([...classificationPayload.tagNames].sort());
    void decide(
      pendingClassification,
      unchanged
        ? { action: "ACCEPTED" }
        : { action: "EDITED", finalPayload: edited },
    );
  }

  const summaryPayload =
    pendingSummary && isSummary(pendingSummary.payload)
      ? pendingSummary.payload
      : null;

  function saveSummary() {
    if (!pendingSummary || !summaryPayload || summaryEdit === null) return;
    if (unchangedSummary(summaryEdit, summaryPayload)) {
      void decide(pendingSummary, { action: "ACCEPTED" });
    } else {
      void decide(pendingSummary, {
        action: "EDITED",
        finalPayload: {
          summary: summaryEdit,
          issue: summaryPayload.issue,
          attemptedSteps: summaryPayload.attemptedSteps,
          unresolvedQuestions: summaryPayload.unresolvedQuestions,
        },
      });
    }
  }

  const decided = suggestions.filter((s) => s.status !== "PENDING");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void generate("classify")}
          disabled={pending !== null}
          className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending === "classify" ? "Classifying…" : "Suggest classification"}
        </button>
        <button
          type="button"
          onClick={() => void generate("summarize")}
          disabled={pending !== null}
          className="rounded-full border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
        >
          {pending === "summarize" ? "Summarizing…" : "Summarize ticket"}
        </button>
        <span className="text-xs text-slate-500">
          AI suggestions are proposals only — nothing changes until you apply them.
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      {pendingClassification && classificationPayload ? (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            AI classification · prompt v{pendingClassification.promptVersion} ·{" "}
            {Math.round(classificationPayload.confidence * 100)}% confidence
          </p>
          <p className="mt-1 text-sm text-slate-600">{classificationPayload.reason}</p>
          {classEdits ? (
            <div className="mt-3 flex flex-wrap gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                Category
                <select
                  value={classEdits.categoryName}
                  onChange={(e) =>
                    setClassEdits({ ...classEdits, categoryName: e.target.value })
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                Priority
                <select
                  value={classEdits.priority}
                  onChange={(e) =>
                    setClassEdits({
                      ...classEdits,
                      priority: e.target.value as Priority,
                    })
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-900"
                >
                  {priorities.map((p) => (
                    <option key={p} value={p}>
                      {p.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              {tags.length ? (
                <fieldset className="flex flex-col gap-1">
                  <legend className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Tags
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <label
                        key={tag.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700"
                      >
                        <input
                          type="checkbox"
                          checked={classEdits.tagNames.includes(tag.name)}
                          onChange={(e) =>
                            setClassEdits({
                              ...classEdits,
                              tagNames: e.target.checked
                                ? [...classEdits.tagNames, tag.name]
                                : classEdits.tagNames.filter((n) => n !== tag.name),
                            })
                          }
                          className="accent-indigo-600"
                        />
                        {tag.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
            </div>
          ) : null}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={applyClassification}
              disabled={pending !== null}
              className="rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Apply classification
            </button>
            <button
              type="button"
              onClick={() =>
                void decide(pendingClassification, { action: "REJECTED" })
              }
              disabled={pending !== null}
              className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      ) : null}

      {pendingSummary && summaryPayload ? (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            AI summary · prompt v{pendingSummary.promptVersion}
            {summaryPayload.sourceTruncated
              ? " · based on a truncated conversation"
              : ""}
          </p>
          <textarea
            value={summaryEdit ?? ""}
            onChange={(e) => setSummaryEdit(e.target.value)}
            rows={4}
            maxLength={2000}
            aria-label="Edit AI summary"
            className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm leading-6 text-slate-800"
          />
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            <div>
              <dt className="font-semibold text-slate-700">Issue</dt>
              <dd className="text-slate-600">{summaryPayload.issue}</dd>
            </div>
            {summaryPayload.attemptedSteps.length ? (
              <div>
                <dt className="font-semibold text-slate-700">Already attempted</dt>
                <dd>
                  <ul className="list-disc pl-5 text-slate-600">
                    {summaryPayload.attemptedSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
            {summaryPayload.unresolvedQuestions.length ? (
              <div>
                <dt className="font-semibold text-slate-700">Unresolved</dt>
                <dd>
                  <ul className="list-disc pl-5 text-slate-600">
                    {summaryPayload.unresolvedQuestions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={saveSummary}
              disabled={pending !== null}
              className="rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Mark reviewed
            </button>
            <button
              type="button"
              onClick={() => void decide(pendingSummary, { action: "REJECTED" })}
              disabled={pending !== null}
              className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      ) : null}

      {decided.length ? (
        <ul className="flex flex-col gap-1 text-xs text-slate-500">
          {decided.map((s) => (
            <li key={s.id}>
              {s.workflow === "classify-ticket" ? "Classification" : "Summary"} ·{" "}
              {s.feedback?.action.toLowerCase() ?? s.status.toLowerCase()} ·{" "}
              {new Date(s.createdAt).toLocaleDateString("en")}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function unchangedSummary(edit: string, payload: SummaryPayload): boolean {
  return edit.trim() === payload.summary;
}
