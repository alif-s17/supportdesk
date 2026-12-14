import type { Metadata } from "next";
import Link from "next/link";

import { RegisterForm } from "@/components/register-form";

export const metadata: Metadata = {
  title: "Create account",
};

export default function RegisterPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Create your account
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          You will be able to open support tickets straight away.
        </p>
      </div>

      <RegisterForm />

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Already registered?{" "}
        <Link className="font-medium underline" href="/login">
          Sign in
        </Link>
        .
      </p>
    </main>
  );
}
