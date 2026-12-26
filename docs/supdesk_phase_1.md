# SupportDesk AI — Phase 1: Complete Ticket Platform

## Goal
Turn the existing SupportDesk MVP into a reliable support-ticket platform before adding AI. Customers should submit and track tickets; support staff should manage the complete workflow.

## Scope

### 1. Roles and permissions
- Keep the existing authentication system.
- Separate `CUSTOMER`, `AGENT` and `ADMIN` permissions where appropriate.
- Enforce permissions on the server, not only in the UI.
- Customers can access only their own tickets and public replies.
- Agents can manage tickets they are permitted to access.
- Admins can manage all tickets and staff.

### 2. Ticket workflow
- Create, view, update and search tickets.
- Statuses: `OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`.
- Priorities: `LOW`, `MEDIUM`, `HIGH`.
- Add categories and tags.
- Assign and reassign tickets to agents.
- Validate status transitions and record who changed them.

### 3. Conversations and internal notes
- Keep public replies separate from private staff notes.
- Allow customers and staff to reply according to permissions.
- Display conversation history chronologically.
- Customers must never read or create internal notes.

### 4. Activity and audit history
Record important events: ticket creation, status/priority changes, assignment changes, and category/tag changes. Store the actor, event type, timestamp and relevant change details. Show this history to authorized staff.

### 5. Staff dashboard
- Ticket queue with pagination.
- Filters for status, priority, category, assignee and date.
- Search by subject and relevant ticket fields.
- Queue summaries: open, unassigned, overdue and assigned-to-me.
- Responsive desktop and mobile layout.

### 6. Notifications
- In-app notifications for new replies, assignments and important status changes.
- Allow users to mark notifications as read.
- Keep email notifications optional for a later phase.

### 7. Basic SLA tracking
- Configure first-response and resolution targets.
- Track due dates and overdue tickets.
- Display SLA state to staff.
- Start with simple rules; leave complex business-hours calendars for later.

## Suggested data-model additions
Extend the existing `User`, `Ticket` and `TicketReply` models only as needed. Likely additions:
- `TicketNote` — private staff-only notes.
- `TicketEvent` — audit/activity history.
- `Category` — ticket categories.
- `Tag` and a ticket-tag relation — flexible labels.
- `Notification` — in-app notifications.
- Assignment fields or an assignment-history model.
- SLA target/due-date fields on `Ticket` or a dedicated SLA model.

Add models incrementally through migrations. Preserve existing data.

## Implementation order
1. Audit the current ticket, authentication, API and database implementation.
2. Define role permissions and test ownership/access rules.
3. Add assignment, category and tag support.
4. Add private internal notes and protect them from customer access.
5. Add ticket event/audit history.
6. Improve staff queue, filters, search and pagination.
7. Add in-app notifications.
8. Add basic SLA tracking.
9. Complete integration and end-to-end tests.
10. Update README and technical documentation.

## API areas to review or extend
- `GET/POST /api/tickets`
- `GET/PATCH /api/tickets/:id`
- `GET/POST /api/tickets/:id/replies`
- `GET/POST /api/tickets/:id/notes`
- Assignment, activity, category, tag and notification endpoints as needed.

Keep existing API conventions where practical. Validate inputs with Zod and enforce authorization in server-side services or route handlers.

## Testing requirements
- Customers cannot view or modify another customer's tickets.
- Customers cannot view or create internal notes.
- Agents cannot perform admin-only actions.
- Unauthorized users cannot assign tickets or change restricted fields.
- Valid and invalid status transitions are handled correctly.
- Assignment, replies, notes and activity history remain consistent.
- Filters, search and pagination return correct results.
- Notifications are created for intended events.
- SLA calculations correctly handle due and overdue tickets.

Use unit tests for business rules, integration tests for API/database behavior, and end-to-end tests for the main customer and staff journeys.

## Definition of done
- [x] Customers can create tickets and view only their own tickets.
- [x] Customers and staff can exchange public replies.
- [x] Staff can assign and manage tickets.
- [x] Staff can add private internal notes.
- [x] Categories and tags work.
- [x] Ticket activity is recorded and visible to authorized staff.
- [x] Staff can search, filter and paginate the ticket queue.
- [x] In-app notifications work for key events.
- [x] Basic SLA deadlines and overdue states are visible.
- [x] Authorization and core workflows have automated tests.
- [x] Existing MVP data and functionality are preserved.
- [x] Local setup and new behavior are documented.

## Out of scope for Phase 1
- AI classification or AI-generated replies.
- RAG or a knowledge-base chatbot.
- Autonomous agents or automatic AI ticket actions.
- Live chat and WebSockets.
- Complex analytics.
- Microservices or Kubernetes.

**Phase principle:** Complete and secure the human-operated ticket workflow first. Build AI features on top of this reliable foundation in later phases.
