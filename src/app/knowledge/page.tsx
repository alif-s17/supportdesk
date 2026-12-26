import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { KnowledgeAsk } from "@/components/knowledge-ask";
import { KnowledgeEditor } from "@/components/knowledge-editor";
import { getSessionUser } from "@/lib/guards";
import { listKnowledgeArticles } from "@/lib/services/knowledge";

export const metadata: Metadata = { title: "Knowledge base" };

export default async function KnowledgePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const staff = user.role !== "CUSTOMER";
  const articles = await listKnowledgeArticles(user);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">Knowledge base</h1>
        <p className="mt-2 text-sm text-slate-500">
          Approved support articles. Answers below are generated only from
          published articles and link to their sources — when nothing matches,
          the assistant says so instead of guessing.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="mb-3 font-semibold text-slate-900">Ask the knowledge base</h2>
        <KnowledgeAsk />
      </section>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">
          Articles {staff ? "(including drafts)" : ""}
        </h2>
        {articles.length ? (
          <ul className="flex flex-col gap-2">
            {articles.map((article) => (
              <li key={article.id}>
                <Link
                  href={`/knowledge/${article.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition hover:border-indigo-200"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">
                      {article.title}
                    </span>
                    <span className="block text-xs text-slate-500">
                      v{article.version} · {article.chunkCount} indexed chunk
                      {article.chunkCount === 1 ? "" : "s"}
                    </span>
                  </span>
                  {article.status !== "PUBLISHED" ? (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                      {article.status.toLowerCase()}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">
            No published articles yet. {staff ? "Create the first one below." : ""}
          </p>
        )}
      </section>

      {staff ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-1 font-semibold text-slate-900">New article</h2>
          <p className="mb-4 text-xs text-slate-500">
            Publishing indexes the article for AI answers; drafts are never
            retrieved.
          </p>
          <KnowledgeEditor />
        </section>
      ) : null}
    </main>
  );
}
