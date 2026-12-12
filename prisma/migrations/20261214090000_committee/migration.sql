-- CreateEnum
CREATE TYPE "CommitmentStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "committee_meetings" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT,
    "type" TEXT NOT NULL DEFAULT 'Ordinaria',
    "topic" TEXT NOT NULL,
    "place" TEXT,
    "minutesNumber" TEXT,
    "attendeesText" TEXT,
    "agenda" TEXT,
    "conclusions" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "committee_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_attendees" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "attended" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_attendees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitments" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "description" TEXT NOT NULL,
    "meetingId" TEXT,
    "responsibleId" TEXT,
    "responsibleName" TEXT,
    "dueDate" TIMESTAMP(3),
    "status" "CommitmentStatus" NOT NULL DEFAULT 'PENDING',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "followUp" TEXT,
    "closedOn" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commitments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "committee_meetings_number_key" ON "committee_meetings"("number");

-- CreateIndex
CREATE UNIQUE INDEX "committee_meetings_minutesNumber_key" ON "committee_meetings"("minutesNumber");

-- CreateIndex
CREATE INDEX "committee_meetings_date_idx" ON "committee_meetings"("date");

-- CreateIndex
CREATE INDEX "meeting_attendees_personId_idx" ON "meeting_attendees"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_attendees_meetingId_personId_key" ON "meeting_attendees"("meetingId", "personId");

-- CreateIndex
CREATE UNIQUE INDEX "commitments_number_key" ON "commitments"("number");

-- CreateIndex
CREATE INDEX "commitments_status_dueDate_idx" ON "commitments"("status", "dueDate");

-- CreateIndex
CREATE INDEX "commitments_responsibleId_idx" ON "commitments"("responsibleId");

-- CreateIndex
CREATE INDEX "commitments_meetingId_idx" ON "commitments"("meetingId");

-- AddForeignKey
ALTER TABLE "committee_meetings" ADD CONSTRAINT "committee_meetings_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "committee_meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "committee_meetings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

