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
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.priority !== undefined ||
      value.assignedToId !== undefined,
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
export const ticketQuerySchema = z.object({
  q: z.string().trim().max(120, "Search must be 120 characters or fewer.").optional(),
  status: ticketStatusSchema.optional(),
  priority: ticketPrioritySchema.optional(),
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
});

export type TicketQuery = z.infer<typeof ticketQuerySchema>;
