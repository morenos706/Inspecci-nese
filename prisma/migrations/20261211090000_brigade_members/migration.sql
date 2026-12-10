-- CreateEnum
CREATE TYPE "BrigadeRole" AS ENUM ('BRIGADIER', 'EVAC_COORDINATOR', 'COMMITTEE');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'RETIRED', 'SUSPENDED');

-- AlterTable
ALTER TABLE "people" ADD COLUMN     "arl" TEXT,
ADD COLUMN     "bloodType" TEXT,
ADD COLUMN     "bootSize" TEXT,
ADD COLUMN     "emergencyContact" TEXT,
ADD COLUMN     "emergencyPhone" TEXT,
ADD COLUMN     "employmentStatus" TEXT,
ADD COLUMN     "eps" TEXT,
ADD COLUMN     "gloveSize" TEXT,
ADD COLUMN     "helmetSize" TEXT,
ADD COLUMN     "jacketSize" TEXT,
ADD COLUMN     "medicalRestrictions" TEXT,
ADD COLUMN     "pantsSize" TEXT,
ADD COLUMN     "shirtSize" TEXT,
ADD COLUMN     "vestSize" TEXT;

-- CreateTable
CREATE TABLE "brigade_members" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "role" "BrigadeRole" NOT NULL,
    "code" TEXT NOT NULL,
    "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "statusDate" TIMESTAMP(3),
    "statusReason" TEXT,
    "joinedAt" TIMESTAMP(3),
    "notes" TEXT,
    "brigadeType" TEXT,
    "specialty" TEXT,
    "trainingLevel" TEXT,
    "assignedArea" TEXT,
    "responsibilityZone" TEXT,
    "building" TEXT,
    "floor" TEXT,
    "meetingPoint" TEXT,
    "evacuationRoute" TEXT,
    "peopleInCharge" INTEGER,
    "substituteId" TEXT,
    "substituteName" TEXT,
    "committeeRole" TEXT,
    "responsibilities" TEXT,
    "trainingStatus" TEXT,
    "nextTrainingAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brigade_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brigade_members_code_key" ON "brigade_members"("code");

-- CreateIndex
CREATE INDEX "brigade_members_role_status_idx" ON "brigade_members"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "brigade_members_personId_role_key" ON "brigade_members"("personId", "role");

-- AddForeignKey
ALTER TABLE "brigade_members" ADD CONSTRAINT "brigade_members_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brigade_members" ADD CONSTRAINT "brigade_members_substituteId_fkey" FOREIGN KEY ("substituteId") REFERENCES "brigade_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

