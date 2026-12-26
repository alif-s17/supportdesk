"use client";

import { useState, type ReactNode } from "react";

type Tab = "conversation" | "notes" | "activity";

export function TicketTabs({
  conversation,
  notes,
  activity,
}: {
  conversation: ReactNode;
  notes?: ReactNode;
  activity?: ReactNode;
}) {
  const [active, setActive] = useState<Tab>("conversation");
  const tabs: Array<{ id: Tab; label: string; content: ReactNode }> = [
    { id: "conversation", label: "Conversation", content: conversation },
    ...(notes ? [{ id: "notes" as const, label: "Internal notes", content: notes }] : []),
    ...(activity ? [{ id: "activity" as const, label: "Activity", content: activity }] : []),
  ];
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div role="tablist" aria-label="Ticket details" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3 pt-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`ticket-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            aria-controls="ticket-tab-panel"
            onClick={() => setActive(tab.id)}
            className={`whitespace-nowrap rounded-t-xl border-b-2 px-4 py-3 text-sm font-semibold transition ${
              active === tab.id
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        id="ticket-tab-panel"
        role="tabpanel"
        aria-labelledby={`ticket-tab-${current.id}`}
        className="p-4 sm:p-6"
      >
        {current.content}
      </div>
    </section>
  );
}
