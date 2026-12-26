import Link from "next/link";

import { getSessionUser } from "@/lib/guards";

export default async function Home() {
  const user = await getSessionUser();

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
      <section className="grid w-full overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm lg:grid-cols-[1.1fr_0.9fr]">
        <div className="flex flex-col items-start justify-center p-7 sm:p-12 lg:p-16">
          <span className="rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700">
            Human-first customer support
          </span>
          <h1 className="mt-6 max-w-2xl text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Every request has a clear path to resolution.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
            SupportDesk brings customer conversations, team ownership, and ticket progress into one calm, organized workspace.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link href="/tickets" className="inline-flex min-h-12 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                Open your workspace <span className="ml-2" aria-hidden="true">→</span>
              </Link>
            ) : (
              <>
                <Link href="/register" className="inline-flex min-h-12 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                  Create an account <span className="ml-2" aria-hidden="true">→</span>
                </Link>
                <Link href="/login" className="inline-flex min-h-12 items-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                  Sign in
                </Link>
              </>
            )}
          </div>
          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-5 text-xs font-medium text-slate-500">
            <span>Private customer conversations</span>
            <span>Clear ownership</span>
            <span>Visible service targets</span>
          </div>
        </div>
        <div className="relative min-h-72 overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 p-7 text-white sm:p-10">
          <div className="absolute -right-16 -top-20 size-72 rounded-full border border-white/10" />
          <div className="absolute -right-4 -top-8 size-48 rounded-full border border-white/10" />
          <div className="relative flex h-full flex-col justify-between gap-10">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-indigo-100">Support overview</p>
                <p className="mt-1 text-xs text-white/60">One shared source of truth</p>
              </div>
              <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-lg" aria-hidden="true">✦</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["01", "Customer request", "Context stays with the ticket"],
                ["02", "Assigned owner", "Clear next step for the team"],
                ["03", "Private notes", "Staff collaborate securely"],
                ["04", "SLA tracking", "Deadlines stay visible"],
              ].map(([number, title, caption]) => (
                <div key={number} className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                  <span className="text-[11px] font-bold tracking-widest text-indigo-200">{number}</span>
                  <h2 className="mt-3 text-sm font-semibold">{title}</h2>
                  <p className="mt-1 text-xs leading-5 text-white/65">{caption}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
