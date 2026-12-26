-- Backfill derived fields and creation events for tickets that predate Phase 1.
UPDATE "Ticket"
SET
    "firstResponseDueAt" = "createdAt" + INTERVAL '4 hours',
    "resolutionDueAt" = "createdAt" + INTERVAL '48 hours',
    "resolvedAt" = CASE
        WHEN "status" IN ('RESOLVED', 'CLOSED') THEN "updatedAt"
        ELSE NULL
    END;

UPDATE "Ticket" AS ticket
SET "firstResponseAt" = first_response."firstResponseAt"
FROM (
    SELECT reply."ticketId", MIN(reply."createdAt") AS "firstResponseAt"
    FROM "TicketReply" AS reply
    JOIN "User" AS author ON author."id" = reply."authorId"
    WHERE author."role" = 'ADMIN'
    GROUP BY reply."ticketId"
) AS first_response
WHERE ticket."id" = first_response."ticketId";

INSERT INTO "TicketEvent" ("id", "ticketId", "actorId", "type", "details", "createdAt")
SELECT
    'phase1_created_' || ticket."id",
    ticket."id",
    ticket."customerId",
    'CREATED',
    jsonb_build_object('subject', ticket."subject", 'priority', ticket."priority"::text),
    ticket."createdAt"
FROM "Ticket" AS ticket;

INSERT INTO "TicketEvent" ("id", "ticketId", "actorId", "type", "details", "createdAt")
SELECT
    'phase1_reply_' || reply."id",
    reply."ticketId",
    reply."authorId",
    'REPLY_ADDED',
    jsonb_build_object('replyId', reply."id", 'authorRole', author."role"::text),
    reply."createdAt"
FROM "TicketReply" AS reply
JOIN "User" AS author ON author."id" = reply."authorId";
