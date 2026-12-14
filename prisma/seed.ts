import "dotenv/config";

import { hash } from "bcryptjs";

import { prisma } from "../src/lib/prisma";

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
