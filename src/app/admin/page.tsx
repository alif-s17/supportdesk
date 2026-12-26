import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminWorkspace } from "@/components/admin-workspace";
import { getSessionUser } from "@/lib/guards";
import { getSlaPolicy, listManageableUsers } from "@/lib/services/admin";
import { listTicketMetadata } from "@/lib/services/ticket-metadata";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/tickets");

  const [users, metadata, policy] = await Promise.all([
    listManageableUsers(),
    listTicketMetadata(),
    getSlaPolicy(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-7 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="mb-2 text-sm font-semibold text-indigo-600">WORKSPACE / ADMIN</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">Administration</h1>
        <p className="mt-2 text-sm text-slate-500">Manage staff access, ticket labels, and service targets.</p>
        <p className="mt-3">
          <Link href="/admin/ai" className="text-sm font-semibold text-indigo-700 underline-offset-2 hover:underline">
            View AI observability dashboard →
          </Link>
        </p>
      </header>
      <AdminWorkspace
        users={users}
        categories={metadata.categories}
        tags={metadata.tags}
        policy={policy}
      />
    </main>
  );
}
