/** Interpretación de celdas de la carga masiva de personas (código puro). */
import type { BrigadeRole } from "@/generated/prisma/enums";
import { BRIGADE_ROLE_INFO, BRIGADE_ROLES } from "@/lib/brigade";
import { normalizeKey } from "@/lib/import-parsing";
import { DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES } from "@/lib/validation/people";

/** "Brigadista", "Coordinador de evacuación", "Comité", o los prefijos BRG / CEV / CME. */
export function parseBrigadeRole(value: string): BrigadeRole | null {
  const k = normalizeKey(value);
  if (!k) return null;
  for (const role of BRIGADE_ROLES) {
    const info = BRIGADE_ROLE_INFO[role];
    if (k === normalizeKey(info.prefix) || k === normalizeKey(info.label) || k === normalizeKey(info.plural)) return role;
  }
  if (k.startsWith("brig")) return "BRIGADIER";
  if (k.startsWith("coord") || k.includes("evacuacion")) return "EVAC_COORDINATOR";
  if (k.startsWith("comit")) return "COMMITTEE";
  return null;
}

/** "CC" o "Cédula de ciudadanía". */
export function parseDocumentType(value: string): (typeof DOCUMENT_TYPES)[number] | null | undefined {
  const k = normalizeKey(value);
  if (!k) return undefined;
  return DOCUMENT_TYPES.find((t) => normalizeKey(t) === k || normalizeKey(DOCUMENT_TYPE_LABELS[t]) === k) ?? null;
}
