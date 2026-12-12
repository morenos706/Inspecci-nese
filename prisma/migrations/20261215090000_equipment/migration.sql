-- CreateEnum
CREATE TYPE "EquipmentMovementType" AS ENUM ('IN', 'DELIVERY', 'ADJUSTMENT', 'WRITE_OFF');

-- CreateEnum
CREATE TYPE "EquipmentDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "equipment_items" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "minStock" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'Unidad',
    "location" TEXT,
    "supplier" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_movements" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "type" "EquipmentMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "responsible" TEXT,
    "deliveryId" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipment_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_deliveries" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "size" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "itemId" TEXT,
    "status" "EquipmentDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "deliveredOn" TIMESTAMP(3),
    "deliveredBy" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equipment_items_category_size_idx" ON "equipment_items"("category", "size");

-- CreateIndex
CREATE INDEX "equipment_movements_itemId_createdAt_idx" ON "equipment_movements"("itemId", "createdAt");

-- CreateIndex
CREATE INDEX "equipment_deliveries_personId_status_idx" ON "equipment_deliveries"("personId", "status");

-- CreateIndex
CREATE INDEX "equipment_deliveries_status_category_idx" ON "equipment_deliveries"("status", "category");

-- AddForeignKey
ALTER TABLE "equipment_movements" ADD CONSTRAINT "equipment_movements_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "equipment_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_movements" ADD CONSTRAINT "equipment_movements_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "equipment_deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_movements" ADD CONSTRAINT "equipment_movements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_deliveries" ADD CONSTRAINT "equipment_deliveries_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_deliveries" ADD CONSTRAINT "equipment_deliveries_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "equipment_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_deliveries" ADD CONSTRAINT "equipment_deliveries_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

