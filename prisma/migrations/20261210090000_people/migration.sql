-- CreateTable
CREATE TABLE "people" (
    "id" TEXT NOT NULL,
    "documentType" TEXT,
    "documentNumber" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3),
    "corporateEmail" TEXT,
    "personalEmail" TEXT,
    "mobile" TEXT,
    "extension" TEXT,
    "company" TEXT,
    "siteId" TEXT,
    "processId" TEXT,
    "department" TEXT,
    "jobTitle" TEXT,
    "bossName" TEXT,
    "hireDate" TIMESTAMP(3),
    "contractType" TEXT,
    "userId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "people_documentNumber_key" ON "people"("documentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "people_userId_key" ON "people"("userId");

-- CreateIndex
CREATE INDEX "people_lastName_firstName_idx" ON "people"("lastName", "firstName");

-- CreateIndex
CREATE INDEX "people_siteId_active_idx" ON "people"("siteId", "active");

-- CreateIndex
CREATE INDEX "people_processId_idx" ON "people"("processId");

-- CreateIndex
CREATE INDEX "people_active_deletedAt_idx" ON "people"("active", "deletedAt");

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_processId_fkey" FOREIGN KEY ("processId") REFERENCES "processes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

