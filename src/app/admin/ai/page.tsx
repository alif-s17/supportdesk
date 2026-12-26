import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/guards";
import { getAiMetricsOverview } from "@/lib/services/ai-metrics";

export const metadata: Metadata = { title: "AI observability" };

function pct(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)} ms`;
}

export default async function AiDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/tickets");

  const metrics = await getAiMetricsOverview();

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-7 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="mb-2 text-sm font-semibold text-indigo-600">WORKSPACE / ADMIN / AI</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">AI observability</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">
          Measured from recorded executions, staff feedback, and tool calls
          (latest {metrics.executionsSampled} executions sampled). Token cost
          is shown only when a price is configured — it is never estimated
          from invented pricing.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Tokens (sampled)</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">
            {metrics.tokens.total.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            in {metrics.tokens.input.toLocaleString()} · out{" "}
            {metrics.tokens.output.toLocaleString()}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {metrics.tokens.costConfigured && metrics.tokens.estimatedCostMicroUsd !== null
              ? `Estimated cost: $${(metrics.tokens.estimatedCostMicroUsd / 1_000_000).toFixed(4)} (operator-configured price)`
              : "Cost: not configured (set AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS)"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Workflows</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">{metrics.workflows.length}</p>
          <p className="mt-1 text-xs text-slate-500">with recorded executions</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Evaluations recorded</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">{metrics.evaluationRuns.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            latest runs listed below; details in their metrics payloads
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Workflow health</h2>
        {metrics.workflows.length ? (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-3">Workflow</th>
                <th className="py-2 pr-3">Runs</th>
                <th className="py-2 pr-3">Success</th>
                <th className="py-2 pr-3">p50</th>
                <th className="py-2">p95</th>
              </tr>
            </thead>
            <tbody>
              {metrics.workflows.map((row) => (
                <tr key={row.workflow} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-medium text-slate-800">{row.workflow}</td>
                  <td className="py-2 pr-3 text-slate-600">{row.total}</td>
                  <td className="py-2 pr-3 text-slate-600">
                    {Math.round(row.successRate * 100)}% ({row.failed} failed)
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{pct(row.p50Ms)}</td>
                  <td className="py-2 text-slate-600">{pct(row.p95Ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No AI executions recorded yet.</p>
        )}
        {metrics.errorCategories.length ? (
          <p className="mt-3 text-xs text-slate-500">
            Errors:{" "}
            {metrics.errorCategories
              .map((row) => `${row.category} ×${row.count}`)
              .join(" · ")}
          </p>
        ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Staff feedback (suggestions)</h2>
          {metrics.feedback.length ? (
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Workflow</th>
                  <th className="py-2 pr-3">Accepted</th>
                  <th className="py-2 pr-3">Edited</th>
                  <th className="py-2 pr-3">Rejected</th>
                  <th className="py-2">Correction rate</th>
                </tr>
              </thead>
              <tbody>
                {metrics.feedback.map((row) => (
                  <tr key={row.workflow} className="border-t border-slate-100">
                    <td className="py-2 pr-3 font-medium text-slate-800">{row.workflow}</td>
                    <td className="py-2 pr-3 text-slate-600">{row.accepted}</td>
                    <td className="py-2 pr-3 text-slate-600">{row.edited}</td>
                    <td className="py-2 pr-3 text-slate-600">{row.rejected}</td>
                    <td className="py-2 text-slate-600">
                      {Math.round(row.correctionRate * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No reviewed suggestions yet.</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Agent tool calls</h2>
          {metrics.toolCalls.length ? (
            <ul className="mt-3 flex flex-col gap-1 text-sm text-slate-600">
              {metrics.toolCalls.map((row) => (
                <li key={`${row.toolName}-${row.status}`} className="flex justify-between">
                  <span>
                    {row.toolName} · {row.status.toLowerCase()}
                  </span>
                  <span>{row.count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No tool calls recorded yet.</p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Recent evaluation runs</h2>
        {metrics.evaluationRuns.length ? (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {metrics.evaluationRuns.map((run) => (
              <li key={run.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-slate-700">
                  <span className="font-medium">{run.workflow}</span> · {run.dataset} ·{" "}
                  {run.model} · prompt v{run.promptVersion}
                </span>
                <span className="text-xs text-slate-500">
                  {run.status.toLowerCase()} ·{" "}
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(run.startedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            Run <code>npm run eval:rag</code>, <code>npm run eval:classify</code>, or{" "}
            <code>npm run eval:agent</code> to record measured baselines here.
          </p>
        )}
        <p className="mt-4 text-xs text-slate-500">
          <Link href="/admin" className="font-semibold text-indigo-700 underline-offset-2 hover:underline">
            ← Back to administration
          </Link>
        </p>
      </section>
    </main>
  );
}
