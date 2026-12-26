import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SupportAgentChat } from "@/components/support-agent-chat";
import { getSessionUser } from "@/lib/guards";
import { getAgentConversation, listAgentConversations } from "@/lib/services/support-agent";

export const metadata: Metadata = { title: "Support assistant" };

export default async function SupportAssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ conversation?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { conversation: conversationId } = await searchParams;
  const conversations = await listAgentConversations(user);
  const activeId = conversationId ?? conversations[0]?.id;

  let messages: Array<{ role: string; content: string }> = [];
  if (activeId) {
    try {
      const conversation = await getAgentConversation(user, activeId);
      messages = conversation.messages;
    } catch {
      messages = [];
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">Support assistant</h1>
        <p className="mt-2 text-sm text-slate-500">
          A bounded assistant: it can search published knowledge and your own
          tickets through approved tools, and it escalates to a human instead
          of guessing. Creating a ticket always asks for your confirmation first.
        </p>
      </header>

      {conversations.length > 1 ? (
        <nav aria-label="Previous conversations" className="flex flex-wrap gap-2">
          {conversations.map((conversation) => (
            <Link
              key={conversation.id}
              href={`/assistant?conversation=${conversation.id}`}
              className={
                conversation.id === activeId
                  ? "rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-indigo-200"
              }
            >
              {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(
                conversation.updatedAt,
              )}
            </Link>
          ))}
        </nav>
      ) : null}

      <SupportAgentChat
        initialMessages={messages}
        initialConversationId={activeId}
      />
    </main>
  );
}
