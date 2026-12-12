/**
 * Dotación de la brigada (código puro, probado en tests/unit). Mismas
 * categorías y reglas que SIGBE para que los datos migrados coincidan.
 */
import type { EquipmentDeliveryStatus, EquipmentMovementType } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

export const EQUIPMENT_CATEGORIES = [
  "Camiseta",
  "Pantalón",
  "Botas",
  "Chaqueta",
  "Chaleco",
  "Casco",
  "Guantes",
  "Linterna",
  "Silbato",
  "Botiquín",
  "Radio",
  "Camilla",
  "Brazalete",
  "Otro",
] as const;

/** Campo de talla de la persona que corresponde a cada categoría de dotación. */
export const SIZE_FIELD_BY_CATEGORY = {
  Camiseta: "shirtSize",
  Pantalón: "pantsSize",
  Botas: "bootSize",
  Chaqueta: "jacketSize",
  Chaleco: "vestSize",
  Casco: "helmetSize",
  Guantes: "gloveSize",
} as const;
export type SizeField = (typeof SIZE_FIELD_BY_CATEGORY)[keyof typeof SIZE_FIELD_BY_CATEGORY];

export function sizeFieldFor(category: string): SizeField | null {
  return (SIZE_FIELD_BY_CATEGORY as Record<string, SizeField>)[category] ?? null;
}

export const MOVEMENT_TYPE_LABELS: Record<EquipmentMovementType, string> = {
  IN: "Ingreso",
  DELIVERY: "Entrega",
  ADJUSTMENT: "Ajuste",
  WRITE_OFF: "Baja",
};

export const DELIVERY_STATUS_LABELS: Record<EquipmentDeliveryStatus, string> = {
  PENDING: "Pendiente",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};
export const DELIVERY_STATUS_TONES: Record<EquipmentDeliveryStatus, BadgeTone> = {
  PENDING: "warning",
  DELIVERED: "success",
  CANCELLED: "neutral",
};

/** Variación de existencias de un movimiento: ingreso suma, entrega y baja restan, ajuste conserva el signo. */
export function movementDelta(type: EquipmentMovementType, quantity: number): number {
  if (type === "IN") return Math.abs(quantity);
  if (type === "ADJUSTMENT") return quantity;
  return -Math.abs(quantity);
}

const norm = (v: string | null | undefined) =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/**
 * Elemento del inventario que corresponde a una entrega: misma categoría y
 * talla (sin distinguir mayúsculas ni tildes). Sin talla, sirve un elemento
 * sin talla.
 */
export function matchItem<T extends { category: string; size: string | null; active?: boolean }>(items: T[], category: string, size: string | null): T | null {
  const candidates = items.filter((i) => i.category === category && i.active !== false);
  return candidates.find((i) => norm(i.size) === norm(size)) ?? null;
}

/** Estado de dotación de una persona según sus entregas (sin las canceladas). */
export function deliverySummary(deliveries: { status: EquipmentDeliveryStatus }[]): "COMPLETE" | "PARTIAL" | "PENDING" | null {
  const live = deliveries.filter((d) => d.status !== "CANCELLED");
  if (!live.length) return null;
  const pending = live.filter((d) => d.status === "PENDING").length;
  if (!pending) return "COMPLETE";
  return pending < live.length ? "PARTIAL" : "PENDING";
}
export const SUMMARY_LABELS = { COMPLETE: "Completa", PARTIAL: "Parcial", PENDING: "Pendiente" } as const;
export const SUMMARY_TONES: Record<keyof typeof SUMMARY_LABELS, BadgeTone> = { COMPLETE: "success", PARTIAL: "info", PENDING: "warning" };

/** Orden natural de tallas (XS, S, M, L, XL… y números). */
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
export function compareSizes(a: string, b: string): number {
  const ia = SIZE_ORDER.indexOf(a.toUpperCase());
  const ib = SIZE_ORDER.indexOf(b.toUpperCase());
  if (ia >= 0 && ib >= 0) return ia - ib;
  return a.localeCompare(b, "es", { numeric: true });
}
