/**
 * Comité de emergencias: reuniones y compromisos (código puro, probado en
 * tests/unit). Mismas opciones que SIGBE para que los datos migrados coincidan.
 */
import type { CommitmentStatus } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

export const MEETING_TYPES = ["Ordinaria", "Extraordinaria"] as const;

export const COMMITMENT_STATUS_LABELS: Record<CommitmentStatus, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En proceso",
  DONE: "Cumplido",
  CANCELLED: "Cancelado",
};
export const COMMITMENT_STATUS_TONES: Record<CommitmentStatus, BadgeTone> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  DONE: "success",
  CANCELLED: "neutral",
};

/** Un compromiso está vencido si sigue abierto y su fecha límite ya pasó. */
export function isCommitmentOverdue(c: { status: CommitmentStatus; dueDate: string | null }, todayISO: string): boolean {
  return (c.status === "PENDING" || c.status === "IN_PROGRESS") && c.dueDate !== null && c.dueDate < todayISO;
}

/**
 * Normaliza estado, avance y fecha de cierre: cumplido implica 100 % y fecha
 * de cierre (hoy si no se indicó); un compromiso abierto no tiene cierre; con
 * avance parcial y estado pendiente pasa a «En proceso».
 */
export function normalizeCommitment(
  input: { status: CommitmentStatus; progress: number; closedOn: string | null },
  todayISO: string,
): { status: CommitmentStatus; progress: number; closedOn: string | null } {
  const progress = Math.min(100, Math.max(0, Math.round(input.progress)));
  if (input.status === "DONE") return { status: "DONE", progress: 100, closedOn: input.closedOn ?? todayISO };
  if (input.status === "CANCELLED") return { status: "CANCELLED", progress, closedOn: input.closedOn ?? todayISO };
  const status = input.status === "PENDING" && progress > 0 ? "IN_PROGRESS" : input.status;
  return { status, progress, closedOn: null };
}

/** Siguiente número de acta del año: «ACTA-2026-003». */
export function nextMinutesNumber(existing: (string | null)[], year: number): string {
  const prefix = `ACTA-${year}-`;
  const max = existing.reduce((m, v) => {
    const n = v?.startsWith(prefix) ? Number(v.slice(prefix.length)) : NaN;
    return Number.isInteger(n) && n > m ? n : m;
  }, 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}
