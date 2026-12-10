-- CreateEnum
CREATE TYPE "TrainingSessionStatus" AS ENUM ('PROGRAMMED', 'DONE', 'CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "TrainingRecordStatus" AS ENUM ('APPROVED', 'FAILED', 'IN_PROGRESS', 'PROGRAMMED', 'ABSENT');

-- CreateTable
CREATE TABLE "training_sessions" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "topic" TEXT,
    "modality" TEXT,
    "audience" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT,
    "durationHours" DOUBLE PRECISION,
    "siteId" TEXT,
    "place" TEXT,
    "instructor" TEXT,
    "institution" TEXT,
    "validityMonths" INTEGER,
    "inAnnualPlan" BOOLEAN NOT NULL DEFAULT true,
    "status" "TrainingSessionStatus" NOT NULL DEFAULT 'PROGRAMMED',
    "evaluation" TEXT,
    "notes" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_participants" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "attended" BOOLEAN,
    "approved" BOOLEAN,
    "grade" TEXT,
    "notes" TEXT,
    "recordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_records" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "topic" TEXT,
    "date" TIMESTAMP(3),
    "hours" DOUBLE PRECISION,
    "institution" TEXT,
    "expiresAt" TIMESTAMP(3),
    "status" "TrainingRecordStatus" NOT NULL DEFAULT 'APPROVED',
    "grade" TEXT,
    "sessionId" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "training_sessions_number_key" ON "training_sessions"("number");

-- CreateIndex
CREATE INDEX "training_sessions_date_idx" ON "training_sessions"("date");

-- CreateIndex
CREATE INDEX "training_sessions_status_date_idx" ON "training_sessions"("status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "training_participants_recordId_key" ON "training_participants"("recordId");

-- CreateIndex
CREATE INDEX "training_participants_personId_idx" ON "training_participants"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "training_participants_sessionId_personId_key" ON "training_participants"("sessionId", "personId");

-- CreateIndex
CREATE INDEX "training_records_personId_status_idx" ON "training_records"("personId", "status");

-- CreateIndex
CREATE INDEX "training_records_expiresAt_idx" ON "training_records"("expiresAt");

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "training_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_participants" ADD CONSTRAINT "training_participants_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "training_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_records" ADD CONSTRAINT "training_records_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_records" ADD CONSTRAINT "training_records_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "training_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_records" ADD CONSTRAINT "training_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

