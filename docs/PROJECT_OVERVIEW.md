# SupportDesk --- Project Overview

## 1. Project Summary

**SupportDesk** is a lightweight customer support ticket management
system. Customers can submit support requests, track their progress, and
communicate with support staff. Support agents can review incoming
tickets, respond to customers, and update ticket statuses.

The first version will focus on the essential features of a real web
application. It should be small enough to build as a learning project
while demonstrating a complete frontend-to-backend workflow.

## Current status

The MVP and Phase 1 human-operated ticket workflow are implemented. See
[supdesk_phase_1.md](supdesk_phase_1.md) for Phase 1 scope and its completion
checklist. AI-assisted features remain future work.

## 2. Project Goals

-   Build and deploy a complete full-stack web application.
-   Learn how the frontend, backend, database, and APIs work together.
-   Implement authentication and role-based authorization.
-   Practice Git, GitHub, testing, debugging, and Docker.
-   Keep the initial scope manageable, with room for future
    improvements.

## 3. User Roles

### Customer

-   Register, log in, and log out.
-   Create a support ticket.
-   View their own tickets and ticket details.
-   Add replies to their tickets.
-   Track ticket status.

### Support Agent
-   View and manage tickets assigned to them.
-   Reply publicly and add private staff notes.
-   Update permitted ticket fields and follow ticket activity.

### Admin
-   View and manage all tickets, including assignment and reassignment.
-   Manage staff roles, categories, tags, and SLA targets.

## 4. MVP Features

  -----------------------------------------------------------------------
  Feature                             Description
  ----------------------------------- -----------------------------------
  Authentication                      User registration, login, and
                                      logout

  Role-based access                   Separate customer and staff
                                      permissions

  Ticket creation                     Submit a ticket with a subject,
                                      description, and priority

  Ticket list                         Display tickets the signed-in user
                                      is allowed to access

  Ticket details                      Show ticket information and its
                                      replies

  Replies                             Allow customers and staff to
                                      communicate in a ticket

  Status management                   Open, In Progress, Resolved, and
                                      Closed

  Priority management                 Low, Medium, and High

  Search and filters                  Filter tickets by status and
                                      priority; search by subject
  -----------------------------------------------------------------------

### Phase 1 additions

-   Separate `CUSTOMER`, `AGENT`, and `ADMIN` permissions enforced on the
    server.
-   Assignment, categories, tags, validated status transitions, and
    staff-only notes.
-   Ticket audit history, in-app notifications, and configurable
    first-response and resolution targets.
-   A staff queue with pagination, search, filters, and workload summaries.

### Out of Scope for Phase 1

Live chat or WebSockets, email notifications, file attachments,
AI-generated replies or automatic ticket classification, payment features,
and advanced analytics can be considered in later phases.

## 5. Recommended Tech Stack

  -----------------------------------------------------------------------
  Layer                   Technology              Purpose
  ----------------------- ----------------------- -----------------------
  Language                TypeScript              Type-safe application
                                                  development

  Frontend                Next.js (App Router)    Pages, layouts, and
                                                  user interface

  Styling                 Tailwind CSS            Responsive UI styling

  Backend                 Next.js Route Handlers  Server-side REST-style
                                                  API endpoints

  Database                PostgreSQL              Persistent application
                                                  data

  ORM                     Prisma                  Database schema,
                                                  queries, and migrations

  Authentication          Auth.js                 Login sessions and
                                                  authentication

  Validation              Zod                     Validate API inputs and
                                                  form data

  Testing                 Vitest                  Unit and integration
                                                  tests

  API testing             Bruno or Postman        Manually test API
                                                  endpoints

  Containerization        Docker                  Consistent local
                                                  development environment

  Version control         Git and GitHub          Source control and
                                                  project history

  Deployment              Vercel                  Deploy the Next.js
                                                  application

  Hosted database         Neon or Supabase        Managed PostgreSQL for
                          PostgreSQL              deployment
  -----------------------------------------------------------------------

**Stack note:** Use one Next.js application for both the frontend and
backend in Version 1. This avoids the overhead of maintaining a separate
backend service while still allowing you to learn API design and
server-side development.

## 6. Initial Data Model

The first database version can use three main models:

### User

-   `id`
-   `name`
-   `email` (unique)
-   `passwordHash` (only if using credentials-based authentication)
-   `role` (`CUSTOMER`, `AGENT`, or `ADMIN`)
-   `createdAt`
-   `updatedAt`

### Ticket

-   `id`
-   `subject`
-   `description`
-   `status` (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`)
-   `priority` (`LOW`, `MEDIUM`, `HIGH`)
-   `customerId` (references User)
-   `assignedToId` (optional reference to User)
-   `createdAt`
-   `updatedAt`

### TicketReply

-   `id`
-   `ticketId` (references Ticket)
-   `authorId` (references User)
-   `message`
-   `createdAt`

### Relationships

-   One customer can create many tickets.
-   One ticket belongs to one customer.
-   One ticket can have many replies.
-   One user can write many replies.
-   A ticket can optionally be assigned to a support agent.
-   Categories and tags organize tickets.
-   Private notes and audit events are separate from customer-visible replies.
-   Notifications belong to users; SLA policies define ticket deadlines.

## 7. Basic Application Flow

1.  A customer registers and logs in.
2.  The customer creates a ticket describing a problem.
3.  The ticket is saved in PostgreSQL with an initial `OPEN` status.
4.  A support agent logs in and views the ticket queue.
5.  The agent opens a ticket, replies, and updates its status.
6.  The customer logs in later and sees the reply and updated status.

## 8. Suggested API Endpoints

  Method    Endpoint                     Purpose
  --------- ---------------------------- ------------------------------------------
  `GET`     `/api/tickets`               List tickets visible to the current user
  `POST`    `/api/tickets`               Create a ticket
  `GET`     `/api/tickets/:id`           Get a ticket and its replies
  `PATCH`   `/api/tickets/:id`           Update permitted ticket fields
  `GET`     `/api/tickets/:id/replies`   List ticket replies
  `POST`    `/api/tickets/:id/replies`   Add a reply
  `GET`     `/api/tickets/:id/notes`     List staff-only notes
  `POST`    `/api/tickets/:id/notes`     Add a staff-only note
  `GET`     `/api/tickets/:id/activity`  List staff-visible ticket activity
  `GET`     `/api/notifications`         List the current user's notifications

All endpoints must verify the user's session and permissions on the
server. Hiding a button in the frontend is not authorization.

## 9. Security and Quality Basics

-   Hash passwords securely if implementing credentials-based login;
    never store plain-text passwords.
-   Enforce role and ticket ownership checks on the server.
-   Validate request bodies with Zod.
-   Use Prisma queries safely; do not build SQL from untrusted strings.
-   Keep secrets in environment variables and out of Git.
-   Add useful error responses and server-side logging.
-   Test access-control rules, not just successful requests.
-   Use database migrations and commit them to GitHub.

## 10. One-Day Learning MVP

A one-day target should be treated as a focused prototype, not a promise
of production readiness.

1.  **Project setup:** Create the Next.js app, configure TypeScript and
    Tailwind, and initialize Git.
2.  **Database:** Configure PostgreSQL and Prisma; create and migrate
    the initial schema.
3.  **Authentication:** Add sign-in and sign-out, then establish
    customer and admin roles.
4.  **Ticket workflow:** Implement ticket creation, listing, details,
    replies, and status updates.
5.  **UI:** Build a simple customer view and staff dashboard.
6.  **Verification:** Test the main flows and role restrictions; fix the
    most important bugs.
7.  **Delivery:** Add a Dockerfile or Docker Compose setup, document
    environment variables, push to GitHub, and deploy if time permits.

If time is limited, prioritize a working ticket workflow and correct
authorization over visual polish.

## 11. Future Improvements

After Phase 1, possible extensions include email notifications, file
attachments, advanced analytics, AI-based ticket categorization,
AI-generated reply suggestions with human approval, and knowledge-base
search with suggested help articles.

## 12. Definition of Done

The MVP is complete when: - A customer can register and sign in. - A
customer can create and view only their own tickets. - A staff user can
view and manage tickets. - Customers and staff can exchange replies. -
Ticket status and priority can be updated by authorized users. - Invalid
input and unauthorized access are handled safely. - Core flows have
automated tests. - The project runs locally from documented setup
instructions. - The code is pushed to GitHub with a useful README.

------------------------------------------------------------------------

**Project principle:** Build the simplest reliable support-ticket
workflow first. Understand each part, test it, and only then add AI
features.
