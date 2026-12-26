import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { KnowledgeEditor } from "@/components/knowledge-editor";
import { ApiError } from "@/lib/errors";
import { getSessionUser } from "@/lib/guards";
import { getKnowledgeArticle } from "@/lib/services/knowledge";

export const metadata: Metadata = { title: "Knowledge article" };

type PageParams = { params: Promise<{ id: string }> };

export default async function KnowledgeArticlePage({ params }: PageParams) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;
  let article;
  try {
    article = await getKnowledgeArticle(user, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const staff = user.role !== "CUSTOMER";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/knowledge"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-indigo-700"
      >
        <span aria-hidden="true">←</span> Back to knowledge base
      </Link>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          {article.status !== "PUBLISHED" ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
              {article.status.toLowerCase()}
            </span>
          ) : null}
          <span className="text-xs text-slate-500">
            v{article.version} · {article.chunkCount} indexed chunk
            {article.chunkCount === 1 ? "" : "s"} · updated{" "}
            {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(article.updatedAt)}
          </span>
        </div>
        <h1 className="mt-2 break-words text-3xl font-bold tracking-tight text-slate-950">
          {article.title}
        </h1>
      </header>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
          {article.content}
        </div>
      </article>

      {staff ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Edit article</h2>
          <KnowledgeEditor
            articleId={article.id}
            initialTitle={article.title}
            initialContent={article.content}
            initialStatus={article.status}
            canDelete={user.role === "ADMIN"}
          />
        </section>
      ) : null}
    </main>
  );
}
