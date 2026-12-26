import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { TicketCreateForm } from "@/components/ticket-create-form";
import { getSessionUser } from "@/lib/guards";
import { listTicketMetadata } from "@/lib/services/ticket-metadata";

export const metadata: Metadata = {
  title: "New ticket",
};

export default async function NewTicketPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== "CUSTOMER") {
    redirect("/tickets");
  }
  const { categories, tags } = await listTicketMetadata();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <div className="flex flex-col gap-3">
        <Link
          href="/tickets"
          className="text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
        >
          ← Back to tickets
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Open a support ticket
        </h1>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
        <TicketCreateForm categories={categories} tags={tags} />
      </section>
    </main>
  );
}
