-- AlterTable
ALTER TABLE "incidents" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "offline" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "incidents_clientId_key" ON "incidents"("clientId");

