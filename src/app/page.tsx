import Link from "next/link";

import { SignOutButton } from "@/components/sign-out-button";
import { auth } from "@/lib/auth";

export default async function Home() {
  const session = await auth();
  const user = session?.user;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-24">
      <div className="flex flex-col gap-4">
        <p className="text-sm font-medium uppercase tracking-widest text-zinc-500">
          SupportDesk
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Support tickets, without the noise.
        </h1>
        <p className="max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          Customers open a request and follow it to resolution. Support agents
          triage the queue, reply, and keep every ticket moving. This
          application is being built feature by feature.
        </p>
      </div>
      {user ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Signed in as{" "}
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              {user.name ?? user.email}
            </span>{" "}
            ({user.role.toLowerCase()}).
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              href="/tickets"
            >
              View tickets
            </Link>
            <SignOutButton />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Link
            className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            href="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
            href="/register"
          >
            Create account
          </Link>
        </div>
      )}
    </main>
  );
}
