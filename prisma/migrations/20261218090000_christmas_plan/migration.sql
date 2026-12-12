-- CreateEnum
CREATE TYPE "XmasKind" AS ENUM ('SIGHTING', 'CAPTURE');

-- CreateEnum
CREATE TYPE "XmasShift" AS ENUM ('S06_14', 'S14_22', 'S22_06');

-- CreateEnum
CREATE TYPE "XmasEquipmentCheck" AS ENUM ('OK', 'ISSUE', 'NOT_APPLICABLE');

-- AlterTable
ALTER TABLE "incidents" ALTER COLUMN "processId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "xmas_records" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" "XmasKind" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "shiftDate" DATE NOT NULL,
    "shift" "XmasShift" NOT NULL,
    "siteId" TEXT NOT NULL,
    "post" TEXT NOT NULL,
    "reporterName" TEXT NOT NULL,
    "direction" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "balloonState" TEXT,
    "trajectory" TEXT,
    "landingPlace" TEXT,
    "captureState" TEXT,
    "fireStarted" BOOLEAN NOT NULL DEFAULT false,
    "actionTaken" TEXT,
    "observations" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "accuracyM" INTEGER,
    "ip" TEXT,
    "clientId" TEXT,
    "offline" BOOLEAN NOT NULL DEFAULT false,
    "handoverId" TEXT,
    "incidentId" TEXT,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidReason" TEXT,
    "legacyId" INTEGER,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xmas_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xmas_photos" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xmas_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xmas_handovers" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "shiftDate" DATE NOT NULL,
    "shift" "XmasShift" NOT NULL,
    "siteId" TEXT NOT NULL,
    "post" TEXT NOT NULL,
    "deliverName" TEXT NOT NULL,
    "receiverName" TEXT NOT NULL,
    "companion" TEXT,
    "wind" TEXT NOT NULL,
    "rain" TEXT NOT NULL,
    "extinguisher" "XmasEquipmentCheck" NOT NULL,
    "radio" "XmasEquipmentCheck" NOT NULL,
    "flashlight" "XmasEquipmentCheck" NOT NULL,
    "notes" TEXT,
    "totalSightings" INTEGER NOT NULL DEFAULT 0,
    "totalBalloons" INTEGER NOT NULL DEFAULT 0,
    "totalCaptures" INTEGER NOT NULL DEFAULT 0,
    "recordIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "deliverStrokeKey" TEXT,
    "deliverStrokeSha" TEXT NOT NULL,
    "receiverStrokeKey" TEXT,
    "receiverStrokeSha" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "accuracyM" INTEGER,
    "ip" TEXT,
    "userAgent" TEXT,
    "contentHash" TEXT NOT NULL,
    "seal" TEXT NOT NULL,
    "legacy" BOOLEAN NOT NULL DEFAULT false,
    "clientId" TEXT,
    "offline" BOOLEAN NOT NULL DEFAULT false,
    "incidentId" TEXT,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidReason" TEXT,
    "legacyId" INTEGER,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xmas_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "xmas_records_number_key" ON "xmas_records"("number");

-- CreateIndex
CREATE UNIQUE INDEX "xmas_records_clientId_key" ON "xmas_records"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "xmas_records_legacyId_key" ON "xmas_records"("legacyId");

-- CreateIndex
CREATE INDEX "xmas_records_occurredAt_idx" ON "xmas_records"("occurredAt");

-- CreateIndex
CREATE INDEX "xmas_records_shiftDate_shift_siteId_idx" ON "xmas_records"("shiftDate", "shift", "siteId");

-- CreateIndex
CREATE INDEX "xmas_records_voided_kind_idx" ON "xmas_records"("voided", "kind");

-- CreateIndex
CREATE INDEX "xmas_records_handoverId_idx" ON "xmas_records"("handoverId");

-- CreateIndex
CREATE INDEX "xmas_photos_recordId_idx" ON "xmas_photos"("recordId");

-- CreateIndex
CREATE UNIQUE INDEX "xmas_handovers_number_key" ON "xmas_handovers"("number");

-- CreateIndex
CREATE UNIQUE INDEX "xmas_handovers_clientId_key" ON "xmas_handovers"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "xmas_handovers_legacyId_key" ON "xmas_handovers"("legacyId");

-- CreateIndex
CREATE INDEX "xmas_handovers_shiftDate_shift_siteId_idx" ON "xmas_handovers"("shiftDate", "shift", "siteId");

-- CreateIndex
CREATE INDEX "xmas_handovers_voided_idx" ON "xmas_handovers"("voided");

-- AddForeignKey
ALTER TABLE "xmas_records" ADD CONSTRAINT "xmas_records_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_records" ADD CONSTRAINT "xmas_records_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "xmas_handovers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_records" ADD CONSTRAINT "xmas_records_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_records" ADD CONSTRAINT "xmas_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_photos" ADD CONSTRAINT "xmas_photos_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "xmas_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_handovers" ADD CONSTRAINT "xmas_handovers_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_handovers" ADD CONSTRAINT "xmas_handovers_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xmas_handovers" ADD CONSTRAINT "xmas_handovers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Tipos de novedad que crea automáticamente el Plan Navidad
INSERT INTO "incident_categories" ("id", "name", "description", "updatedAt") VALUES
  ('inc_cat_captura_globo', 'Captura de globo', 'Plan Navidad: globo capturado en las instalaciones', CURRENT_TIMESTAMP),
  ('inc_cat_entrega_turno', 'Entrega de turno', 'Plan Navidad: entrega de turno de los observadores', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
