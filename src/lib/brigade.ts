/**
 * Catálogos del módulo Brigada (código puro: servidor y navegador).
 * Valores tomados de SIGBE para que la migración de datos sea directa.
 */
import type { BrigadeRole, MemberStatus } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

export const BRIGADE_ROLES = ["BRIGADIER", "EVAC_COORDINATOR", "COMMITTEE"] as const satisfies readonly BrigadeRole[];

export const BRIGADE_ROLE_INFO: Record<BrigadeRole, { label: string; plural: string; prefix: string; slug: string }> = {
  BRIGADIER: { label: "Brigadista", plural: "Brigadistas", prefix: "BRG", slug: "brigadistas" },
  EVAC_COORDINATOR: { label: "Coordinador de evacuación", plural: "Coordinadores de evacuación", prefix: "CEV", slug: "coordinadores" },
  COMMITTEE: { label: "Integrante del comité", plural: "Comité de emergencias", prefix: "CME", slug: "comite" },
};

export function roleFromSlug(slug: string | undefined): BrigadeRole {
  return (BRIGADE_ROLES.find((r) => BRIGADE_ROLE_INFO[r].slug === slug) ?? "BRIGADIER") as BrigadeRole;
}

export const MEMBER_STATUSES = ["ACTIVE", "INACTIVE", "RETIRED", "SUSPENDED"] as const satisfies readonly MemberStatus[];
export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  ACTIVE: "Activo",
  INACTIVE: "Inactivo",
  RETIRED: "Retirado",
  SUSPENDED: "Suspendido",
};
export const MEMBER_STATUS_TONES: Record<MemberStatus, BadgeTone> = {
  ACTIVE: "success",
  INACTIVE: "neutral",
  RETIRED: "neutral",
  SUSPENDED: "warning",
};

export const OPTIONS = {
  brigadeType: [
    "Integral",
    "Primeros auxilios",
    "Prevención y control de incendios",
    "Evacuación y rescate",
    "Búsqueda y rescate",
    "Control de derrames / MATPEL",
    "Comunicaciones",
    "Otra",
  ],
  trainingLevel: ["Sin formación", "Básico", "Intermedio", "Avanzado"],
  committeeRole: [
    "Presidente",
    "Vicepresidente",
    "Secretario(a)",
    "Coordinador(a) general de emergencias",
    "Jefe de brigada",
    "Líder de evacuación",
    "Líder de comunicaciones",
    "Líder logístico",
    "Líder de primeros auxilios",
    "Miembro",
  ],
  employmentStatus: ["Activo", "Vacaciones", "Incapacidad", "Licencia", "Retirado"],
  contractType: ["Término indefinido", "Término fijo", "Obra o labor", "Prestación de servicios", "Aprendizaje", "Temporal", "Otro"],
  bloodType: ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"],
  shirtSize: ["XS", "S", "M", "L", "XL", "XXL", "XXXL"],
  pantsSize: ["XS", "S", "M", "L", "XL", "XXL", "26", "28", "30", "32", "34", "36", "38", "40", "42", "44"],
  bootSize: ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"],
  helmetSize: ["S", "M", "L", "Única"],
  gloveSize: ["XS", "S", "M", "L", "XL"],
} as const;

/** Estado de capacitación (calculado con el historial de formación en la parte 2b). */
export const TRAINING_STATUS_LABELS = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En curso",
  COMPLETE: "Completa",
  EXPIRED: "Vencida",
} as const;
export type TrainingStatus = keyof typeof TRAINING_STATUS_LABELS;
export const TRAINING_STATUS_TONES: Record<TrainingStatus, BadgeTone> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  COMPLETE: "success",
  EXPIRED: "danger",
};

/** Código del integrante: PREFIJO-NNN con el siguiente consecutivo del rol. */
export function nextMemberCode(prefix: string, existing: Iterable<string | null>): string {
  let max = 0;
  for (const code of existing) {
    const m = code?.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

/** Edad cumplida a la fecha `today` ("YYYY-MM-DD"). */
export function ageOn(birth: Date | null | undefined, today: string): number | null {
  if (!birth) return null;
  const b = birth.toISOString().slice(0, 10);
  const [ty, tm, td] = today.split("-").map(Number) as [number, number, number];
  const [by, bm, bd] = b.split("-").map(Number) as [number, number, number];
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age >= 0 && age < 130 ? age : null;
}
