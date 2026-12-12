import { z } from "zod";
import { EquipmentDeliveryStatus } from "@/generated/prisma/enums";
import { EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { zCheckbox, zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const zInt = (min: number, max: number) => z.coerce.number({ error: "Debe ser un número" }).int("Número entero").min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`);
const zCategory = z.enum(EQUIPMENT_CATEGORIES, { error: "Elige la categoría" });

export const itemSchema = z.object({
  id: zId.optional(),
  category: zCategory,
  name: zRequiredText("La descripción", 150),
  size: zOptionalText(40),
  stock: zInt(0, 1_000_000).default(0),
  minStock: zInt(0, 1_000_000).default(0),
  unit: zOptionalText(30),
  location: zOptionalText(120),
  supplier: zOptionalText(120),
  notes: zOptionalText(2000),
  active: zCheckbox,
});
export type ItemInput = z.infer<typeof itemSchema>;

export const movementSchema = z
  .object({
    itemId: zId,
    type: z.enum(["IN", "ADJUSTMENT", "WRITE_OFF"], { error: "Elige el tipo de movimiento" }),
    quantity: zInt(-1_000_000, 1_000_000),
    date: zDay.optional(),
    responsible: zOptionalText(120),
    notes: zOptionalText(500),
  })
  .refine((m) => m.quantity !== 0 && (m.type === "ADJUSTMENT" || m.quantity > 0), {
    path: ["quantity"],
    message: "Cantidad inválida (en ajustes puede ser negativa)",
  });
export type MovementInput = z.infer<typeof movementSchema>;

export const deliverySchema = z.object({
  id: zId.optional(),
  personId: z.string({ error: "Selecciona la persona" }).min(1, "Selecciona la persona"),
  category: zCategory,
  size: zOptionalText(40),
  quantity: zInt(1, 1000).default(1),
  itemId: zId.optional(),
  status: z.enum(EquipmentDeliveryStatus).default("PENDING"),
  deliveredOn: zDay.optional(),
  deliveredBy: zOptionalText(120),
  notes: zOptionalText(1000),
});
export type DeliveryInput = z.infer<typeof deliverySchema>;

export const kitSchema = z.object({
  categories: z.array(zCategory).min(1, "Elige al menos un elemento").max(EQUIPMENT_CATEGORIES.length),
  roles: z.array(z.enum(["BRIGADIER", "EVAC_COORDINATOR", "COMMITTEE"])).min(1, "Elige al menos un grupo"),
  siteId: zId.optional(),
  replacement: zCheckbox,
  notes: zOptionalText(300),
});
export type KitInput = z.infer<typeof kitSchema>;

export const itemsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  category: z.enum(EQUIPMENT_CATEGORIES).optional().catch(undefined),
  low: z.enum(["1"]).optional().catch(undefined),
});
export type ItemsQuery = z.infer<typeof itemsQuerySchema>;

export const deliveriesQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  category: z.enum(EQUIPMENT_CATEGORIES).optional().catch(undefined),
  status: z.enum(EquipmentDeliveryStatus).optional().catch(undefined),
});
export type DeliveriesQuery = z.infer<typeof deliveriesQuerySchema>;
