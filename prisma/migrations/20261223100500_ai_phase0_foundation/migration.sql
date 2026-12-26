CREATE TYPE "AiExecutionStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

CREATE TABLE "AiExecution" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "workflow" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "status" "AiExecutionStatus" NOT NULL DEFAULT 'PENDING',
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "durationMs" INTEGER,
    "errorCategory" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AiExecution_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiExecution_workflow_startedAt_idx"
    ON "AiExecution"("workflow", "startedAt");
CREATE INDEX "AiExecution_status_startedAt_idx"
    ON "AiExecution"("status", "startedAt");
CREATE INDEX "AiExecution_actorId_startedAt_idx"
    ON "AiExecution"("actorId", "startedAt");

ALTER TABLE "AiExecution"
    ADD CONSTRAINT "AiExecution_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
