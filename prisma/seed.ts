import "dotenv/config";

import { hash } from "bcryptjs";

import { prisma } from "../src/lib/prisma";
import { getAiConfig } from "../src/lib/ai/config";
import { createEmbeddingProvider } from "../src/lib/ai/provider-factory";
import { ingestArticle } from "../src/lib/services/knowledge-ingestion";

const knowledgeArticles = [
  {
    slug: "reset-your-password",
    title: "Reset your password",
    content: `## Request a reset link
Open the sign-in page and choose "Forgot password", then enter the email address on your account. We send a reset link that expires after 60 minutes. Requesting a second link invalidates the first one.

## The reset email never arrives
First check your spam or junk folder, including blocked senders. Make sure you entered the address you registered with — a reset link can only be sent to the account email. If you requested two links, only the most recent one works; earlier links stop working immediately. Wait a few minutes between requests, because rapid repeated requests are rate-limited.

## The link has expired
Reset links expire after 60 minutes for your security. If yours expired, request a new one from the sign-in page and use it straight away. If you keep landing back on the sign-in page after choosing a reset link, clear your browser cookies for this site and try again.`,
  },
  {
    slug: "account-locked",
    title: "Your account is locked",
    content: `## Why accounts get locked
After several failed sign-in attempts we temporarily lock the account to protect it from guessing attacks. A lock usually clears on its own within 30 minutes.

## What to do while locked
Wait 30 minutes, then use the password reset flow instead of retrying your password — repeated failed attempts extend the lock. If you still cannot sign in after 30 minutes and a password reset, open a ticket and tell us the email address on the account so we can check the lock status.

## Locked out on the day you need access
Mention the deadline in your ticket subject. Locked-account tickets are triaged at high priority when the customer cannot access their account at all.`,
  },
  {
    slug: "billing-and-invoices",
    title: "Billing and invoices",
    content: `## Download an invoice
Invoices are available from your billing settings. Each invoice shows the company name and billing address on your account at the time it was issued.

## The company name on an invoice is wrong
Update your company name and billing details in billing settings, then download the invoice again — documents issued after the change use the new details. Invoices already issued keep the details from when they were created; if you need a corrected copy of an older invoice, open a billing ticket quoting the invoice date.

## Billing questions
For charges you do not recognize, include the invoice date and the amount charged in your ticket so billing can trace the payment quickly.`,
  },
  {
    slug: "update-payment-method",
    title: "Update your payment method",
    content: `## Change the card on file
Go to billing settings and choose "Update payment method". The new card replaces the old one for the next billing cycle; the change takes effect immediately and you will not be charged twice.

## A payment failed
If a payment fails, we retry automatically for up to three days while sending email reminders. Updating your card during that window stops further retries on the old card. If the account was suspended after a failed payment, updating the card and confirming payment restores access.

## Billing details vs card details
Your company name and address are separate from the card itself. Update both in billing settings if either has changed.`,
  },
  {
    slug: "ticket-status-and-priority",
    title: "How ticket status and priority work",
    content: `## Ticket statuses
Open means nobody is working on it yet. In progress means the support team has picked it up. Resolved means we believe the issue is fixed — reply to reopen it if it is not. Closed tickets are resolved tickets that need no further action.

## Priorities
Low priority tickets are questions and feature requests. Medium is the default for standard problems. High priority is for customers who cannot access their account or are blocked from their main workflow — say so clearly in your ticket so we can triage correctly.

## Who can see my ticket
Only you and the support team member assigned to it can see your ticket. Other customers never see your conversations.`,
  },
  {
    slug: "response-and-resolution-targets",
    title: "Our response and resolution targets",
    content: `## First response target
We aim to send a first response within 4 business hours of your ticket being opened. High priority tickets are triaged first.

## Resolution target
We aim to resolve tickets within 48 hours. Complex issues may take longer; if that happens we will tell you what we are blocked on and when we will update you next.

## What speeds things up
Replying with the exact error message, when it started, and anything you already tried helps us skip guesswork. Screenshots of error messages are especially useful.`,
  },
];

const BCRYPT_COST = 10;

const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@supportdesk.test";
const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin123!";
const customerEmail =
  process.env.SEED_CUSTOMER_EMAIL ?? "customer@supportdesk.test";
const customerPassword = process.env.SEED_CUSTOMER_PASSWORD ?? "Customer123!";

async function upsertUser(input: {
  name: string;
  email: string;
  password: string;
  role: "CUSTOMER" | "ADMIN";
}) {
  const passwordHash = await hash(input.password, BCRYPT_COST);

  return prisma.user.upsert({
    where: { email: input.email },
    update: { name: input.name, role: input.role, passwordHash },
    create: {
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash,
    },
  });
}

async function main() {
  const admin = await upsertUser({
    name: "Avery Admin",
    email: adminEmail,
    password: adminPassword,
    role: "ADMIN",
  });

  const customer = await upsertUser({
    name: "Casey Customer",
    email: customerEmail,
    password: customerPassword,
    role: "CUSTOMER",
  });

  const secondCustomer = await upsertUser({
    name: "Robin Rivers",
    email: "robin@supportdesk.test",
    password: customerPassword,
    role: "CUSTOMER",
  });

  const categoryNames = [
    "Account access",
    "Billing",
    "Technical issue",
    "General question",
  ];
  const categories = await Promise.all(
    categoryNames.map((name) =>
      prisma.category.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  );
  const tagNames = ["urgent", "customer-impact", "follow-up"];
  const tags = await Promise.all(
    tagNames.map((name) =>
      prisma.tag.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  );
  await prisma.slaPolicy.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  // Knowledge articles (Phase 2): published content is the RAG corpus.
  // Upserted by slug so re-running the seed refreshes the sample articles.
  for (const article of knowledgeArticles) {
    await prisma.knowledgeArticle.upsert({
      where: { slug: article.slug },
      update: { title: article.title, content: article.content, status: "PUBLISHED" },
      create: { ...article, status: "PUBLISHED", authorId: admin.id },
    });
  }

  // Index the articles with the configured embedding provider. Skipped
  // (with a warning) when no provider key is configured — run the
  // "Re-index" action on an article once AI is configured. Note: chunks
  // embedded by one provider must not be queried with another.
  try {
    const embeddingProvider = createEmbeddingProvider(getAiConfig());
    for (const article of knowledgeArticles) {
      const saved = await prisma.knowledgeArticle.findUnique({
        where: { slug: article.slug },
        select: { id: true },
      });
      if (saved) {
        const { chunkCount } = await ingestArticle(saved.id, embeddingProvider);
        console.log(`Indexed "${article.title}" into ${chunkCount} chunks.`);
      }
    }
  } catch (error) {
    console.warn(
      "Skipped knowledge indexing (no usable embedding provider configured):",
      error instanceof Error ? error.message : error,
    );
  }

  // Demo tickets are only created on a fresh database so re-running the seed
  // never duplicates (or deletes) real work.
  const existingTickets = await prisma.ticket.count({
    where: { customerId: { in: [customer.id, secondCustomer.id] } },
  });

  if (existingTickets === 0) {
    const loginTicket = await prisma.ticket.create({
      data: {
        subject: "Cannot reset my password",
        description:
          "I requested a password reset twice but the email never arrives. My account is locked out and I need to get back in today.",
        status: "IN_PROGRESS",
        priority: "HIGH",
        customerId: customer.id,
        assignedToId: admin.id,
        categoryId: categories[0].id,
        replies: {
          create: [
            {
              authorId: admin.id,
              message:
                "Thanks for reporting this. Could you confirm the email address on the account so I can check the delivery log?",
            },
            {
              authorId: customer.id,
              message:
                "It is the same address I am writing from. I also checked the spam folder.",
            },
          ],
        },
        tags: {
          create: [
            { tag: { connect: { id: tags[0].id } } },
            { tag: { connect: { id: tags[1].id } } },
          ],
        },
        events: {
          create: [
            {
              actorId: customer.id,
              type: "CREATED",
              details: { subject: "Cannot reset my password", priority: "HIGH" },
            },
            {
              actorId: admin.id,
              type: "REPLY_ADDED",
              details: { authorRole: "ADMIN", seeded: true },
            },
            {
              actorId: customer.id,
              type: "REPLY_ADDED",
              details: { authorRole: "CUSTOMER", seeded: true },
            },
          ],
        },
      },
    });

    await prisma.ticket.create({
      data: {
        subject: "Invoice shows the wrong company name",
        description:
          "The invoice I downloaded today shows an old company name. Please update the billing details before the next cycle.",
        status: "OPEN",
        priority: "MEDIUM",
        customerId: customer.id,
        categoryId: categories[1].id,
        tags: { create: { tag: { connect: { id: tags[2].id } } } },
        events: {
          create: {
            actorId: customer.id,
            type: "CREATED",
            details: { subject: "Invoice shows the wrong company name", priority: "MEDIUM" },
          },
        },
      },
    });

    await prisma.ticket.create({
      data: {
        subject: "Feature request: export tickets to CSV",
        description:
          "It would help my monthly reporting a lot if I could export the ticket list as a CSV file.",
        status: "RESOLVED",
        priority: "LOW",
        customerId: secondCustomer.id,
        assignedToId: admin.id,
        categoryId: categories[2].id,
        events: {
          create: {
            actorId: secondCustomer.id,
            type: "CREATED",
            details: { subject: "Feature request: export tickets to CSV", priority: "LOW" },
          },
        },
      },
    });

    console.log(`Seed created demo tickets (including "${loginTicket.subject}").`);
  }

  console.log("Seed complete:");
  console.log(`  admin:    ${admin.email} / ${adminPassword}`);
  console.log(`  customer: ${customer.email} / ${customerPassword}`);
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
