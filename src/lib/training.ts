/**
 * Reglas de formación de la brigada (código puro, probado en tests/unit).
 * Misma semántica que SIGBE para que los estados migrados coincidan.
 */
import type { TrainingRecordStatus, TrainingSessionStatus } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";
import type { TrainingStatus } from "@/lib/brigade";

export const SESSION_STATUS_LABELS: Record<TrainingSessionStatus, string> = {
  PROGRAMMED: "Programada",
  DONE: "Realizada",
  CANCELLED: "Cancelada",
  RESCHEDULED: "Reprogramada",
};
export const SESSION_STATUS_TONES: Record<TrainingSessionStatus, BadgeTone> = {
  PROGRAMMED: "info",
  DONE: "success",
  CANCELLED: "neutral",
  RESCHEDULED: "warning",
};
export const RECORD_STATUS_LABELS: Record<TrainingRecordStatus, string> = {
  APPROVED: "Aprobado",
  FAILED: "Reprobado",
  IN_PROGRESS: "En curso",
  PROGRAMMED: "Programado",
  ABSENT: "No asistió",
};
export const RECORD_STATUS_TONES: Record<TrainingRecordStatus, BadgeTone> = {
  APPROVED: "success",
  FAILED: "danger",
  IN_PROGRESS: "info",
  PROGRAMMED: "info",
  ABSENT: "neutral",
};

export const TRAINING_OPTIONS = {
  modality: ["Teórica", "Práctica", "Teórico-práctica", "Virtual"],
  audience: ["Brigadistas", "Coordinadores de evacuación", "Comité de emergencias", "Todos"],
} as const;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export interface RecordLike {
  course: string;
  status: TrainingRecordStatus;
  /** "YYYY-MM-DD" o null (sin vencimiento) */
  expiresAt: string | null;
}

const valid = (r: RecordLike, today: string) => r.status === "APPROVED" && (!r.expiresAt || r.expiresAt >= today);
const expired = (r: RecordLike, today: string) => r.status === "APPROVED" && Boolean(r.expiresAt) && r.expiresAt! < today;
/** Un registro cubre un curso obligatorio si el nombre del curso lo contiene (sin tildes ni mayúsculas). */
const covers = (r: RecordLike, course: string) => norm(r.course).includes(norm(course));

/** Cursos obligatorios que la persona no tiene aprobados y vigentes. */
export function missingMandatory(records: RecordLike[], mandatory: string[], today: string): string[] {
  return mandatory.filter((c) => !records.some((r) => covers(r, c) && valid(r, today)));
}

/**
 * Estado de capacitación:
 *  - Con cursos obligatorios: Completa si tiene todos vigentes; Vencida si a
 *    alguno faltante se le venció la certificación; En curso si tiene alguna
 *    formación vigente o en curso; si no, Pendiente.
 *  - Sin cursos obligatorios: Vencida si tiene un curso vencido sin renovar;
 *    Completa si tiene formación vigente; En curso / Pendiente en otro caso.
 *  - Sin registros: Pendiente (si hay obligatorios) o sin estado.
 */
export function computeTrainingStatus(records: RecordLike[], mandatory: string[], today: string): TrainingStatus | null {
  const inProgress = records.some((r) => r.status === "IN_PROGRESS" || r.status === "PROGRAMMED");
  if (mandatory.length) {
    if (!records.length) return "PENDING";
    const missing = missingMandatory(records, mandatory, today);
    if (!missing.length) return "COMPLETE";
    if (missing.some((c) => records.some((r) => covers(r, c) && expired(r, today)))) return "EXPIRED";
    if (records.some((r) => valid(r, today)) || inProgress) return "IN_PROGRESS";
    return "PENDING";
  }
  if (!records.length) return null;
  const renewed = (course: string) => records.some((r) => norm(r.course) === norm(course) && valid(r, today));
  if (records.some((r) => expired(r, today) && !renewed(r.course))) return "EXPIRED";
  if (records.some((r) => valid(r, today))) return "COMPLETE";
  if (inProgress) return "IN_PROGRESS";
  return "PENDING";
}

/** Vencimiento de un certificado: fecha de la capacitación + meses de vigencia ("YYYY-MM-DD"). */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** ¿El rol del integrante corresponde al público de la capacitación? */
export function audienceIncludes(audience: string | null, role: "BRIGADIER" | "EVAC_COORDINATOR" | "COMMITTEE"): boolean {
  if (!audience || audience === "Todos") return true;
  return (
    (audience === "Brigadistas" && role === "BRIGADIER") ||
    (audience === "Coordinadores de evacuación" && role === "EVAC_COORDINATOR") ||
    (audience === "Comité de emergencias" && role === "COMMITTEE")
  );
}
