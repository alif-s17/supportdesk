# SupportDesk — Product Manual (plain-language edition)

*No technical background needed. If a word sounds unfamiliar, check the
short glossary at the end.*

---

## 1. What is SupportDesk?

SupportDesk is a **customer support website**. Customers send questions or
problems (called **tickets**), the support team answers them, and both sides
can follow the conversation until the problem is solved — like a shared
email thread that keeps everything organized in one place.

On top of that, SupportDesk has **AI helpers**: small assistants that save
time by suggesting answers, summarizing long conversations, and looking
things up. The AI never acts on its own — a human always stays in charge.

## 2. Who uses it?

There are three kinds of users:

| Who | What they do |
| --- | --- |
| **Customer** | Asks questions, opens tickets, reads replies, uses the knowledge base and the AI assistant |
| **Support staff (agents)** | Work the ticket queue, reply to customers, write private notes, use AI suggestions |
| **Administrator** | Everything staff can do, plus manages user accounts, categories/tags, response-time targets, and can see AI statistics and switch AI features on/off |

Customers only ever see **their own** tickets. Nobody can peek at another
customer's conversation.

## 3. Getting started

1. Go to the website and choose **Create an account** (top right).
2. Enter your name, email, and a password (at least 8 characters, with a
   number and a letter).
3. Sign in with that email and password next time you visit.

Staff and administrators get their accounts from an administrator.

## 4. Features, explained simply

### 4.1 Tickets — the core of the service

A **ticket** is one support request from start to finish.

- **Creating a ticket:** go to **Tickets → New ticket**, give it a short
  subject (like a title), describe the problem in your own words, and pick
  how urgent it feels. Press send — you will get a confirmation page.
- **Finding your tickets:** the **Tickets** page lists them. You can search
  by words and filter by status or urgency.
- **Following up:** open a ticket to read the whole conversation and reply
  in the same place. Everything stays in that one thread.

Ticket statuses you may see:

- **Open** — sent, waiting for the team.
- **In progress** — the team is working on it.
- **Resolved** — we believe it's fixed. Reply if it isn't, and it reopens.
- **Closed** — finished.

Priorities are **Low, Medium, High**. Choose High only when you truly
cannot continue your work — it helps the team triage fairly.

### 4.2 Private notes (staff only)

Support staff can write **internal notes** on a ticket. Customers never see
these. They are where the team passes context to each other ("customer
already tried X", "waiting on engineering") without confusing the customer.

### 4.3 Activity timeline (staff only)

A simple history log on each ticket: who changed the status, priority,
assignee, or added a reply/note, and when. Useful for answering "what
happened to my ticket?".

### 4.4 Response-time promises (SLA)

Each ticket shows simple deadline badges for staff, like **"Within SLA"** or
**"First response overdue"**. By default the team aims to reply within
4 hours and resolve within 48 hours; administrators can change these
targets. (SLA just means "the response-time promise we set ourselves".)

### 4.5 Categories and tags

Labels that organize tickets, e.g. categories like *Account access*,
*Billing*, *Technical issue*, and tags like *urgent* or *follow-up*.
Staff maintain the list; customers simply pick a category when opening a
ticket if offered.

### 4.6 Notifications

When something happens — a reply arrives, a ticket is assigned to you, a
status changes — a bell icon with a number shows unread updates. Click it
to review; notifications mark themselves read as you open them.

### 4.7 Knowledge base — self-help articles

Under **Knowledge**, the team publishes short, approved help articles
(password resets, billing, ticket statuses, response times…). Anyone
signed in can read them. If you find your answer here, you often don't
need to open a ticket at all.

**Ask the knowledge base:** type a question ("my invoice shows the wrong
company name") and the AI answers **only from those published articles**,
showing links to the exact articles it used. If nothing relevant exists,
it honestly says so instead of guessing — then a ticket is the right next
step.

### 4.8 AI assistant chat

Under **Assistant**, you can chat with an AI helper that can, within
strict limits:

- search the knowledge articles and answer from them;
- check the status or details of **your own** tickets;
- search your past tickets for similar solved problems;
- **create a new ticket for you — but only after you explicitly confirm**
  ("yes, create it") after it shows you what it plans to send;
- hand you over to a human (called **escalation**) whenever it is unsure,
  not allowed, or stuck. It would rather hand over than guess.

It can never see or share another customer's tickets, no matter how it is
asked.

### 4.9 AI help inside a ticket (staff only)

On each ticket, staff see two AI panels. Both produce **suggestions only**:

1. **AI assistance**
   - *Suggest classification* — proposes a category, urgency, and tags
     with a short reason. Staff can adjust and apply, or reject. Nothing
     changes until a human clicks apply.
   - *Summarize ticket* — condenses a long conversation into: what the
     issue is, what was already tried, and what is still unresolved.
     Staff can edit or reject it.
2. **Reply copilot**
   - *Draft a reply* — writes a suggested answer using the conversation
     and relevant knowledge articles, showing its sources.
   - A human **always** reviews, can rewrite any part, and presses send
     themselves. The AI cannot send messages. If the draft is poor, staff
     simply reject it — and that feedback is recorded so the feature can
     be measured and improved.

### 4.10 Administration

Administrators can:

- see and manage user accounts and roles (customer / staff / admin);
- manage categories and tags;
- set the response-time targets;
- open the **AI dashboard** (`/admin/ai`): plain-language health numbers —
  how often AI features succeeded, how long they took, how much they were
  used, and whether staff mostly accepted, edited, or rejected AI
  suggestions;
- switch individual AI features off instantly if needed. Ticket support
  keeps working normally with AI turned off.

## 5. A day in the life — common flows

**Customer with a question**

1. Check **Knowledge** and ask a question there.
2. If that doesn't cover it, chat with the **Assistant**.
3. Still stuck? **Open a ticket** — describe the problem and anything you
   already tried. Reply in the same thread when the team answers.

**Support staff member**

1. Open **Tickets** and filter to what's waiting.
2. Open a ticket: read the conversation (or ask AI to summarize it).
3. Check AI's suggested category/urgency; apply or adjust.
4. Draft a reply with the copilot if helpful; review sources, edit, send.
5. Add a private note for the team and update the status as work proceeds.

## 6. What the AI can and cannot do

**Can:** organize and suggest, summarize, search approved articles and
your own tickets, draft replies for review, hand over to humans.

**Cannot:** send messages by itself, change tickets without a human
clicking approve, see other customers' private information, override
permissions, or invent policies — answers are tied to published articles,
and missing evidence leads to an honest "I don't know".

Please still read AI answers critically and check the linked sources,
just as you would a helpful but new colleague's draft.

## 7. If something looks wrong

- **"AI features are currently disabled"** — an administrator has turned AI
  off (globally or for that one feature). Everything else still works.
- **The assistant won't show a ticket** — it is not yours (or not assigned
  to you). This is intentional privacy protection.
- **The knowledge assistant says it doesn't know** — no published article
  covers that yet. Rephrase once, or open a ticket.
- **An AI suggestion looks wrong** — staff can edit or reject it; nothing
  is applied automatically. Rejections are counted and used to improve
  the features.

## 8. Glossary (the only jargon, translated)

- **Ticket** — one support request and its full conversation.
- **Knowledge article** — a short, approved help page written by the team.
- **Citation / source** — the article link shown under an AI answer,
  proving where the information came from.
- **Escalation** — handing the conversation to a human specialist.
- **Draft** — text the AI prepared for a human to review; nothing is sent
  until a person presses send.
- **SLA** — the team's own response-time promise (e.g. "first reply within
  4 hours"), shown as simple badges on tickets.
- **Scope/permission** — who is allowed to see what. Customers: only their
  own tickets. Staff: tickets assigned to them (administrators: all).

---

*SupportDesk — customers get answers faster, the team stays in control,
and the AI stays a helper, never the boss.*
