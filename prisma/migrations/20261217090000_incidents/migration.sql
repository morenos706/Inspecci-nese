-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SOLVED');

-- CreateEnum
CREATE TYPE "IncidentSignatureType" AS ENUM ('REPORT', 'CLOSURE', 'APPROVAL');

-- CreateEnum
CREATE TYPE "LocationStatus" AS ENUM ('OBTAINED', 'DENIED', 'UNAVAILABLE');

-- CreateTable
CREATE TABLE "incident_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incident_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "siteId" TEXT,
    "processId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "responsibleId" TEXT NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'PENDING',
    "actionsTaken" TEXT,
    "observations" TEXT,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voidReason" TEXT,
    "legacyId" INTEGER,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_signatures" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "IncidentSignatureType" NOT NULL,
    "signerName" TEXT NOT NULL,
    "strokeKey" TEXT,
    "strokeSha" TEXT,
    "contentHash" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "userAgent" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "accuracyM" INTEGER,
    "locationStatus" "LocationStatus" NOT NULL,
    "seal" TEXT NOT NULL,
    "legacy" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "incident_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "incident_categories_name_key" ON "incident_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_number_key" ON "incidents"("number");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_legacyId_key" ON "incidents"("legacyId");

-- CreateIndex
CREATE INDEX "incidents_occurredAt_idx" ON "incidents"("occurredAt");

-- CreateIndex
CREATE INDEX "incidents_voided_status_idx" ON "incidents"("voided", "status");

-- CreateIndex
CREATE INDEX "incidents_categoryId_idx" ON "incidents"("categoryId");

-- CreateIndex
CREATE INDEX "incidents_processId_idx" ON "incidents"("processId");

-- CreateIndex
CREATE INDEX "incidents_responsibleId_idx" ON "incidents"("responsibleId");

-- CreateIndex
CREATE INDEX "incidents_createdById_idx" ON "incidents"("createdById");

-- CreateIndex
CREATE INDEX "incident_signatures_incidentId_type_signedAt_idx" ON "incident_signatures"("incidentId", "type", "signedAt");

-- CreateIndex
CREATE INDEX "incident_signatures_userId_idx" ON "incident_signatures"("userId");

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_processId_fkey" FOREIGN KEY ("processId") REFERENCES "processes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "incident_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_signatures" ADD CONSTRAINT "incident_signatures_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_signatures" ADD CONSTRAINT "incident_signatures_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Tipos de novedad iniciales (los mismos de la Bitácora; los del Plan Navidad van en su módulo)
INSERT INTO "incident_categories" ("id", "name", "description", "updatedAt") VALUES
  ('inc_cat_primeros_auxilios', 'Primeros auxilios', 'Atención de lesiones, malestares y emergencias médicas', CURRENT_TIMESTAMP),
  ('inc_cat_conato_incendio', 'Conato de incendio', 'Fuego incipiente, humo o activación de alarmas de incendio', CURRENT_TIMESTAMP),
  ('inc_cat_derrame', 'Derrame de sustancias', 'Derrames o fugas de materias primas o sustancias químicas', CURRENT_TIMESTAMP),
  ('inc_cat_evacuacion', 'Evacuación', 'Evacuaciones reales, rutas y puntos de encuentro', CURRENT_TIMESTAMP),
  ('inc_cat_equipos', 'Equipos de emergencia', 'Extintores, camillas, botiquines, gabinetes y alarmas', CURRENT_TIMESTAMP),
  ('inc_cat_condicion_insegura', 'Condición insegura', 'Riesgos detectados en instalaciones o procesos', CURRENT_TIMESTAMP),
  ('inc_cat_simulacros', 'Simulacros y capacitación', 'Simulacros, entrenamientos y actividades de la brigada', CURRENT_TIMESTAMP),
  ('inc_cat_fuga_gas', 'Fuga de gas o vapores', 'Olores, fugas de gas o vapores', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
