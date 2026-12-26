import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Email is required.")
  .max(200, "Email must be 200 characters or fewer.")
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be 72 characters or fewer.")
  .regex(/[a-zA-Z]/, "Password must contain at least one letter.")
  .regex(/[0-9]/, "Password must contain at least one number.");

export const registerSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name must be 80 characters or fewer."),
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Sign-in only checks shape: an invalid credential pair must look like any other
 * wrong password, so the format checks stay on registration.
 */
// Auth.js hands the provider the raw form payload, which also carries
// "csrfToken" and "callbackUrl", so unknown keys are stripped rather than rejected.
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});

export const ticketStatusSchema = z.enum([
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
]);

export const ticketPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export const roleSchema = z.enum(["CUSTOMER", "AGENT", "ADMIN"]);

const optionalIdSchema = z
  .string()
  .trim()
  .min(1, "Choose a valid item.")
  .nullable()
  .optional();

const tagIdsSchema = z
  .array(z.string().trim().min(1))
  .max(10, "Choose no more than 10 tags.")
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "Each tag can only be selected once.",
  });

export const createTicketSchema = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters.")
    .max(120, "Subject must be 120 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(5000, "Description must be 5000 characters or fewer."),
  priority: ticketPrioritySchema.default("MEDIUM"),
  categoryId: optionalIdSchema,
  tagIds: tagIdsSchema.default([]),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const createReplySchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1, "Write a message before sending.")
    .max(5000, "Message must be 5000 characters or fewer."),
});

export type CreateReplyInput = z.infer<typeof createReplySchema>;

/**
 * Staff-only update. Every field is optional, but an empty body is a mistake,
 * and unknown keys (customerId, subject, ...) are rejected so the ticket's
 * ownership and history cannot be rewritten.
 */
export const updateTicketSchema = z
  .strictObject({
    status: ticketStatusSchema.optional(),
    priority: ticketPrioritySchema.optional(),
    assignedToId: z
      .string()
      .trim()
      .min(1, "Pick an agent to assign, or send null to unassign.")
      .nullable()
      .optional(),
    categoryId: optionalIdSchema,
    tagIds: tagIdsSchema.optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.priority !== undefined ||
      value.assignedToId !== undefined ||
      value.categoryId !== undefined ||
      value.tagIds !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * Query-string filters for the ticket list. Values arrive as strings, so the
 * numbers are coerced; anything that is not a positive integer is rejected
 * rather than silently ignored.
 */
export const ticketQuerySchema = z
  .object({
  q: z.string().trim().max(120, "Search must be 120 characters or fewer.").optional(),
  status: ticketStatusSchema.optional(),
  priority: ticketPrioritySchema.optional(),
  categoryId: z.string().trim().min(1).optional(),
  assigneeId: z.string().trim().min(1).optional(),
  tagId: z.string().trim().min(1).optional(),
  queue: z
    .enum(["all", "open", "closed", "unassigned", "overdue", "mine"])
    .optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce
    .number()
    .int("Page must be a whole number.")
    .min(1, "Page must be 1 or greater.")
    .default(1),
    pageSize: z.coerce
      .number()
      .int("Page size must be a whole number.")
      .min(1, "Page size must be 1 or greater.")
      .max(MAX_PAGE_SIZE, `Page size must be ${MAX_PAGE_SIZE} or fewer.`)
      .default(DEFAULT_PAGE_SIZE),
  })
  .refine((filters) => !filters.from || !filters.to || filters.from <= filters.to, {
    path: ["to"],
    message: "End date must be on or after the start date.",
  });

export type TicketQuery = z.infer<typeof ticketQuerySchema>;

export const createNoteSchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1, "Write a note before saving.")
    .max(5000, "Note must be 5000 characters or fewer."),
});

export const createMetadataSchema = z.strictObject({
  kind: z.enum(["category", "tag"]),
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(40, "Name must be 40 characters or fewer.")
    .regex(/^[\p{L}\p{N} &_-]+$/u, "Use letters, numbers, spaces, & _ or - only."),
});

export const updateUserRoleSchema = z.strictObject({
  role: roleSchema,
});

/**
 * Staff decision on an AI suggestion. `finalPayload` is validated against the
 * workflow-specific schema in the service (an edit to a classification looks
 * different from an edit to a summary) and is required for EDITED.
 */
export const aiSuggestionDecisionSchema = z
  .strictObject({
    action: z.enum(["ACCEPTED", "EDITED", "REJECTED"]),
    finalPayload: z.unknown().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(
    (value) => value.action !== "EDITED" || value.finalPayload !== undefined,
    {
      path: ["finalPayload"],
      message: "An edited decision must include the final values.",
    },
  );

export type AiSuggestionDecisionInput = z.infer<
  typeof aiSuggestionDecisionSchema
>;

export const knowledgeArticleStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

export const createKnowledgeArticleSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters.")
    .max(160, "Title must be 160 characters or fewer."),
  content: z
    .string()
    .trim()
    .min(10, "Content must be at least 10 characters.")
    .max(20_000, "Content must be 20,000 characters or fewer."),
  status: knowledgeArticleStatusSchema.default("DRAFT"),
});

export type CreateKnowledgeArticleInput = z.infer<
  typeof createKnowledgeArticleSchema
>;

export const updateKnowledgeArticleSchema = z
  .strictObject({
    title: createKnowledgeArticleSchema.shape.title.optional(),
    content: createKnowledgeArticleSchema.shape.content.optional(),
    status: knowledgeArticleStatusSchema.optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.content !== undefined ||
      value.status !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateKnowledgeArticleInput = z.infer<
  typeof updateKnowledgeArticleSchema
>;

export const ragQuestionSchema = z.strictObject({
  question: z
    .string()
    .trim()
    .min(3, "Ask a question first.")
    .max(500, "Question must be 500 characters or fewer."),
});

export type RagQuestionInput = z.infer<typeof ragQuestionSchema>;

export const agentChatSchema = z.strictObject({
  conversationId: z.string().trim().min(1).max(60).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Write a message first.")
    .max(2_000, "Message must be 2,000 characters or fewer."),
});

export type AgentChatInput = z.infer<typeof agentChatSchema>;

export const slaPolicySchema = z.strictObject({
  firstResponseHours: z.coerce
    .number()
    .int()
    .min(1, "First response target must be at least 1 hour.")
    .max(720, "SLA targets cannot exceed 30 days."),
  resolutionHours: z.coerce
    .number()
    .int()
    .min(1, "Resolution target must be at least 1 hour.")
    .max(720, "SLA targets cannot exceed 30 days."),
});
