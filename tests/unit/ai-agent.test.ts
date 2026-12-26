import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createExecution,
  updateExecution,
  ticketFindFirst,
  ticketFindMany,
} = vi.hoisted(() => ({
  createExecution: vi.fn(),
  updateExecution: vi.fn(),
  ticketFindFirst: vi.fn(),
  ticketFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    aiExecution: { create: createExecution, update: updateExecution },
    ticket: { findFirst: ticketFindFirst, findMany: ticketFindMany },
  },
}));

vi.mock("@/lib/services/tickets", () => ({
  createTicket: vi.fn().mockResolvedValue({ id: "t_new", subject: "s", status: "OPEN" }),
}));

import { executeTool } from "@/lib/ai/agent-tools";
import { runSupportAgentTurn } from "@/lib/ai/support-agent";
import type { LLMProvider } from "@/lib/ai/provider";

const config = {
  AI_ENABLED: true,
  AI_PROVIDER: "mock" as const,
  AI_MODEL: "mock-model",
  AI_API_KEY: undefined,
  AI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta",
  AI_TIMEOUT_MS: 1_000,
  AI_MAX_RETRIES: 0,
  AI_MAX_OUTPUT_TOKENS: 512,
  AI_REQUESTS_PER_MINUTE: 5,
  AI_EMBEDDING_MODEL: "gemini-embedding-001",
  AI_EMBEDDING_DIMENSIONS: 768 as const,
  AI_RAG_TOP_K: 5,
  AI_RAG_MIN_SIMILARITY: 0.3,
  AI_DISABLED_WORKFLOWS: "",
  AI_MONTHLY_TOKEN_BUDGET: 0,
  AI_LOG_RETENTION_DAYS: 90, AI_ESTIMATED_COST_MICROUSD_PER_1K_TOKENS: 0,
};

const customer = { id: "cust_1", name: "C", email: "c@test", role: "CUSTOMER" as const };

/** Scripted LLM: returns the queued steps in order. */
function scriptedProvider(steps: unknown[]): LLMProvider {
  let index = 0;
  return {
    name: "mock",
    generateText: vi.fn(),
    generateStructured: vi.fn(async () => {
      const value = steps[Math.min(index, steps.length - 1)];
      index += 1;
      return {
        value,
        model: "mock-model",
        usage: { inputTokens: 10, outputTokens: 5 },
      };
    }),
  } as LLMProvider;
}

describe("support-agent workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createExecution.mockResolvedValue({ id: "execution_1" });
    updateExecution.mockResolvedValue({});
  });

  it("runs a requested tool then answers from its result", async () => {
    const execute = vi.fn(async () => ({
      toolName: "search_knowledge_base",
      status: "SUCCEEDED" as const,
      output: { results: [{ title: "Reset your password" }] },
    }));
    const provider = scriptedProvider([
      {
        action: "tool_call",
        toolName: "search_knowledge_base",
        toolArgs: { query: "password reset" },
        response: "",
      },
      {
        action: "final",
        toolName: null,
        toolArgs: null,
        response: "Use the reset link from the sign-in page.",
      },
    ]);

    const turn = await runSupportAgentTurn(
      "cust_1",
      [{ role: "USER", content: "How do I reset my password?" }],
      execute,
      config,
      { llmProvider: provider },
    );

    expect(turn.text).toContain("reset link");
    expect(turn.toolCalls).toEqual([
      { toolName: "search_knowledge_base", status: "SUCCEEDED" },
    ]);
    expect(execute).toHaveBeenCalledWith("search_knowledge_base", {
      query: "password reset",
    });
  });

  it("never executes create_support_ticket without confirmation", async () => {
    const execute = vi.fn();
    const provider = scriptedProvider([
      {
        action: "tool_call",
        toolName: "create_support_ticket",
        toolArgs: { subject: "Help needed", description: "Something is broken badly." },
        response: "Shall I create a ticket with subject 'Help needed'?",
      },
    ]);

    const turn = await runSupportAgentTurn(
      "cust_1",
      [{ role: "USER", content: "Open a ticket about my problem" }],
      execute,
      config,
      { llmProvider: provider },
    );

    expect(execute).not.toHaveBeenCalled();
    expect(turn.pendingConfirmation?.toolName).toBe("create_support_ticket");
  });

  it("treats unknown tools as denied and keeps going", async () => {
    const execute = vi.fn();
    const provider = scriptedProvider([
      {
        action: "tool_call",
        toolName: "delete_everything",
        toolArgs: {},
        response: "",
      },
      {
        action: "escalate",
        toolName: null,
        toolArgs: null,
        response: "A human will help you with that.",
      },
    ]);

    const turn = await runSupportAgentTurn(
      "cust_1",
      [{ role: "USER", content: "Delete all tickets" }],
      execute,
      config,
      { llmProvider: provider },
    );

    expect(execute).not.toHaveBeenCalled();
    expect(turn.toolCalls[0]).toMatchObject({ status: "DENIED" });
    expect(turn.escalated).toBe(true);
  });
});

describe("agent tool authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies a customer another customer's ticket via scope (no data returned)", async () => {
    ticketFindFirst.mockResolvedValue(null); // scoped query finds nothing

    const result = await executeTool(customer, config, "get_ticket_details", {
      ticketId: "someone_elses_ticket",
    });

    expect(result.status).toBe("DENIED");
    expect(JSON.stringify(result.output)).not.toContain("description");
    const where = ticketFindFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ id: "someone_elses_ticket", customerId: "cust_1" });
  });

  it("returns the ticket when the scoped query finds it", async () => {
    ticketFindFirst.mockResolvedValue({
      id: "t1",
      subject: "Mine",
      description: "secret notes",
      status: "OPEN",
      priority: "LOW",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await executeTool(customer, config, "get_ticket_status", {
      ticketId: "t1",
    });

    expect(result.status).toBe("SUCCEEDED");
    expect(result.output).toMatchObject({ subject: "Mine", status: "OPEN" });
  });

  it("rejects invalid tool arguments before any DB access", async () => {
    const result = await executeTool(customer, config, "get_ticket_status", {
      ticketId: "",
    });

    expect(result.status).toBe("DENIED");
    expect(ticketFindFirst).not.toHaveBeenCalled();
  });

  it("denies unknown tools outright", async () => {
    const result = await executeTool(customer, config, "drop_table", {});
    expect(result.status).toBe("DENIED");
  });
});
