-- CreateEnum
CREATE TYPE "DrillStatus" AS ENUM ('PROGRAMMED', 'DONE', 'CANCELLED', 'RESCHEDULED');

-- AlterTable
ALTER TABLE "evidences" ADD COLUMN     "drillId" TEXT;

-- CreateTable
CREATE TABLE "drills" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "threat" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT,
    "siteId" TEXT,
    "scope" TEXT,
    "objective" TEXT,
    "responsibles" TEXT,
    "inAnnualPlan" BOOLEAN NOT NULL DEFAULT true,
    "status" "DrillStatus" NOT NULL DEFAULT 'PROGRAMMED',
    "evacuatedCount" INTEGER,
    "responseMinutes" DOUBLE PRECISION,
    "evacuationMinutes" DOUBLE PRECISION,
    "results" TEXT,
    "findings" TEXT,
    "improvements" TEXT,
    "finalReport" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drill_participants" (
    "id" TEXT NOT NULL,
    "drillId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "role" TEXT,
    "attended" BOOLEAN,
    "performance" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drill_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "drills_number_key" ON "drills"("number");

-- CreateIndex
CREATE INDEX "drills_date_idx" ON "drills"("date");

-- CreateIndex
CREATE INDEX "drills_status_date_idx" ON "drills"("status", "date");

-- CreateIndex
CREATE INDEX "drill_participants_personId_idx" ON "drill_participants"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "drill_participants_drillId_personId_key" ON "drill_participants"("drillId", "personId");

-- CreateIndex
CREATE INDEX "evidences_drillId_idx" ON "evidences"("drillId");

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_drillId_fkey" FOREIGN KEY ("drillId") REFERENCES "drills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drills" ADD CONSTRAINT "drills_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drills" ADD CONSTRAINT "drills_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drill_participants" ADD CONSTRAINT "drill_participants_drillId_fkey" FOREIGN KEY ("drillId") REFERENCES "drills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drill_participants" ADD CONSTRAINT "drill_participants_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

