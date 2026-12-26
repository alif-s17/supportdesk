import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  ticketFindFirst,
  categoryFindFirst,
  categoryFindMany,
  tagFindMany,
  suggestionFindFirst,
  suggestionUpdate,
  suggestionFindUniqueOrThrow,
  feedbackCreate,
  transaction,
  updateTicket,
} = vi.hoisted(() => ({
  ticketFindFirst: vi.fn(),
  categoryFindFirst: vi.fn(),
  categoryFindMany: vi.fn(),
  tagFindMany: vi.fn(),
  suggestionFindFirst: vi.fn(),
  suggestionUpdate: vi.fn(),
  suggestionFindUniqueOrThrow: vi.fn(),
  feedbackCreate: vi.fn(),
  transaction: vi.fn(),
  updateTicket: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: { findFirst: ticketFindFirst },
    category: { findFirst: categoryFindFirst, findMany: categoryFindMany },
    tag: { findMany: tagFindMany },
    aiSuggestion: {
      findFirst: suggestionFindFirst,
      update: suggestionUpdate,
      findUniqueOrThrow: suggestionFindUniqueOrThrow,
    },
    aiFeedback: { create: feedbackCreate },
    $transaction: transaction,
  },
}));

vi.mock("@/lib/services/tickets", () => ({ updateTicket }));

import {
  decideAiSuggestion,
  generateClassificationSuggestion,
} from "@/lib/services/ai-suggestions";

const agent = { id: "agent_1", name: "A", email: "a@test", role: "AGENT" as const };
const customer = {
  id: "cust_1",
  name: "C",
  email: "c@test",
  role: "CUSTOMER" as const,
};

const classificationPayload = {
  categoryName: "Billing",
  priority: "HIGH" as const,
  tagNames: ["urgent"],
  reason: "Invoice question.",
  confidence: 0.8,
};

function pendingSuggestion(overrides: Record<string, unknown> = {}) {
  return {
    id: "suggestion_1",
    workflow: "classify-ticket",
    status: "PENDING",
    payload: classificationPayload,
    ...overrides,
  };
}

describe("AI suggestion service decisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ticketFindFirst.mockResolvedValue({
      id: "ticket_1",
      subject: "Invoice",
      description: "Wrong company name.",
    });
    suggestionUpdate.mockResolvedValue({});
    feedbackCreate.mockResolvedValue({});
    transaction.mockImplementation((ops: unknown[]) => Promise.all(ops));
    suggestionFindUniqueOrThrow.mockResolvedValue({ id: "suggestion_1" });
    updateTicket.mockResolvedValue({ id: "ticket_1" });
  });

  it("never generates suggestions for customers and does not touch the ticket lookup", async () => {
    await expect(
      generateClassificationSuggestion(customer, "ticket_1"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(ticketFindFirst).not.toHaveBeenCalled();
  });

  it("applies an accepted classification through updateTicket and records ACCEPTED feedback", async () => {
    suggestionFindFirst.mockResolvedValue(pendingSuggestion());
    categoryFindFirst.mockResolvedValue({ id: "cat_billing", name: "Billing" });
    tagFindMany.mockResolvedValue([{ id: "tag_urgent", name: "urgent" }]);

    await decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
      action: "ACCEPTED",
    });

    expect(updateTicket).toHaveBeenCalledWith(agent, "ticket_1", {
      priority: "HIGH",
      categoryId: "cat_billing",
      tagIds: ["tag_urgent"],
    });
    expect(feedbackCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "ACCEPTED",
          finalPayload: {
            categoryName: "Billing",
            priority: "HIGH",
            tagNames: ["urgent"],
          },
        }),
      }),
    );
    expect(suggestionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "APPLIED" }),
      }),
    );
  });

  it("records REJECTED without applying anything to the ticket", async () => {
    suggestionFindFirst.mockResolvedValue(pendingSuggestion());

    await decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
      action: "REJECTED",
    });

    expect(updateTicket).not.toHaveBeenCalled();
    expect(feedbackCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "REJECTED" }),
      }),
    );
  });

  it("rejects an edited classification naming a category that does not exist", async () => {
    suggestionFindFirst.mockResolvedValue(pendingSuggestion());
    categoryFindFirst.mockResolvedValue(null);
    tagFindMany.mockResolvedValue([]);

    await expect(
      decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
        action: "EDITED",
        finalPayload: {
          categoryName: "Shipping",
          priority: "LOW",
          tagNames: [],
        },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(updateTicket).not.toHaveBeenCalled();
    expect(feedbackCreate).not.toHaveBeenCalled();
  });

  it("accepts a summary review without mutating the ticket", async () => {
    suggestionFindFirst.mockResolvedValue(
      pendingSuggestion({
        workflow: "summarize-ticket",
        payload: {
          summary: "Customer cannot log in.",
          issue: "Password reset email missing.",
          attemptedSteps: [],
          unresolvedQuestions: [],
          sourceTruncated: false,
        },
      }),
    );

    await decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
      action: "ACCEPTED",
    });

    expect(updateTicket).not.toHaveBeenCalled();
    expect(feedbackCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "ACCEPTED",
          finalPayload: {
            summary: "Customer cannot log in.",
            issue: "Password reset email missing.",
            attemptedSteps: [],
            unresolvedQuestions: [],
          },
        }),
      }),
    );
  });

  it("refuses to decide a suggestion that was already reviewed", async () => {
    suggestionFindFirst.mockResolvedValue(
      pendingSuggestion({ status: "APPLIED" }),
    );

    await expect(
      decideAiSuggestion(agent, "ticket_1", "suggestion_1", {
        action: "ACCEPTED",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(updateTicket).not.toHaveBeenCalled();
    expect(feedbackCreate).not.toHaveBeenCalled();
  });
});
