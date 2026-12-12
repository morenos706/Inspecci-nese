import type { XmasEquipmentCheck, XmasKind, XmasShift } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

/** Plan Navidad: vigilancia de globos en las sedes (mismas reglas que la Bitácora). */

export const XMAS_KIND_LABELS: Record<XmasKind, string> = { SIGHTING: "Avistamiento", CAPTURE: "Captura" };
export const XMAS_KIND_TONES: Record<XmasKind, BadgeTone> = { SIGHTING: "info", CAPTURE: "warning" };
export const XMAS_SHIFTS = ["S06_14", "S14_22", "S22_06"] as const satisfies readonly XmasShift[];
export const XMAS_SHIFT_LABELS: Record<XmasShift, string> = { S06_14: "6:00 a 14:00", S14_22: "14:00 a 22:00", S22_06: "22:00 a 6:00" };
export const XMAS_DIRECTIONS = {
  N: "Norte",
  NE: "Nororiente",
  E: "Oriente",
  SE: "Suroriente",
  S: "Sur",
  SO: "Suroccidente",
  O: "Occidente",
  NO: "Noroccidente",
};
export const XMAS_BALLOON_STATES = { LIT: "Encendido", OFF: "Apagado" };
export const XMAS_TRAJECTORIES = {
  MOVING_AWAY: "Se aleja",
  OVERFLIES: "Pasa por encima",
  FALLS_NEAR: "Cae cerca",
  FALLS_INSIDE: "Cae dentro de la sede",
};
export const XMAS_CAPTURE_STATES = { WICK_LIT: "Con mecha encendida", OFF: "Apagado", BURNING: "Quemándose" };
export const XMAS_WIND = { CALM: "Calma", MODERATE: "Moderado", STRONG: "Fuerte" };
export const XMAS_RAIN = { DRY: "Seco", DRIZZLE: "Llovizna", RAIN: "Lluvia" };
export const XMAS_EQUIPMENT_LABELS: Record<XmasEquipmentCheck, string> = { OK: "OK", ISSUE: "Con novedad", NOT_APPLICABLE: "No aplica" };
export const XMAS_MAX_PHOTOS = 3;
/** Días hacia atrás que se aceptan al registrar un avistamiento o captura. */
export const XMAS_RECORD_MAX_DAYS_BACK = 3;
/** Días hacia atrás que la coordinación puede registrar entregas atrasadas. */
export const XMAS_LATE_HANDOVER_DAYS = 7;
/** Franja de entrega: desde 30 min antes hasta 2 h después del cambio de turno. */
export const HANDOVER_BEFORE_MIN = 30;
export const HANDOVER_AFTER_MIN = 120;

export const xmasRecordCode = (kind: XmasKind, n: number) => `${kind === "CAPTURE" ? "CG" : "AV"}-${String(n).padStart(6, "0")}`;
export const xmasHandoverCode = (n: number) => `ET-${String(n).padStart(6, "0")}`;

// ---------------------------------------------------------------------------
// Turnos. Se trabaja con fecha y hora local "YYYY-MM-DDTHH:mm" (zona de la app).
// ---------------------------------------------------------------------------

const toMinutes = (local: string) => Date.parse(`${local}:00Z`) / 60_000;
const fromMinutes = (m: number) => new Date(m * 60_000).toISOString().slice(0, 16);
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Turno al que pertenece una hora local. El de 22:00 a 6:00 es de la fecha en que empezó (2:00 del 8/12 → turno 22-06 del 7/12). */
export function shiftOf(local: string): { shiftDate: string; shift: XmasShift } {
  const date = local.slice(0, 10);
  const hour = Number(local.slice(11, 13));
  if (hour >= 6 && hour < 14) return { shiftDate: date, shift: "S06_14" };
  if (hour >= 14 && hour < 22) return { shiftDate: date, shift: "S14_22" };
  return { shiftDate: hour < 6 ? addDays(date, -1) : date, shift: "S22_06" };
}

const SHIFT_HOURS: Record<XmasShift, [number, number]> = { S06_14: [6, 14], S14_22: [14, 22], S22_06: [22, 6] };

/** Inicio y fin (exclusivo) de un turno, en hora local. */
export function shiftBounds(shiftDate: string, shift: XmasShift): { start: string; end: string } {
  const [from, to] = SHIFT_HOURS[shift];
  const pad = (h: number) => String(h).padStart(2, "0");
  return { start: `${shiftDate}T${pad(from)}:00`, end: `${to < from ? addDays(shiftDate, 1) : shiftDate}T${pad(to)}:00` };
}

/** Horas de cambio de turno y el turno que termina en cada una. */
const CHANGES: [number, XmasShift][] = [
  [6, "S22_06"],
  [14, "S06_14"],
  [22, "S14_22"],
];

export interface HandoverWindow {
  shiftDate: string;
  shift: XmasShift;
  opens: string;
  closes: string;
}

/** Franja de entrega abierta a esa hora local (30 min antes a 2 h después de las 6:00, 14:00 y 22:00), o null. */
export function handoverWindow(local: string): HandoverWindow | null {
  const now = toMinutes(local);
  for (const day of [-1, 0, 1]) {
    const date = addDays(local.slice(0, 10), day);
    for (const [hour, shift] of CHANGES) {
      const change = toMinutes(`${date}T${String(hour).padStart(2, "0")}:00`);
      const opens = change - HANDOVER_BEFORE_MIN;
      const closes = change + HANDOVER_AFTER_MIN;
      if (now >= opens && now <= closes) {
        return { shiftDate: shift === "S22_06" ? addDays(date, -1) : date, shift, opens: fromMinutes(opens), closes: fromMinutes(closes) };
      }
    }
  }
  return null;
}

/** Próxima apertura de una franja de entrega después de esa hora local. */
export function nextHandoverOpening(local: string): string {
  const now = toMinutes(local);
  for (const day of [0, 1]) {
    const date = addDays(local.slice(0, 10), day);
    for (const [hour] of CHANGES) {
      const opens = toMinutes(`${date}T${String(hour).padStart(2, "0")}:00`) - HANDOVER_BEFORE_MIN;
      if (opens > now) return fromMinutes(opens);
    }
  }
  return local;
}

/** Estado de un turno con registros sin entregar: en curso, para entregar o vencido. */
export function pendingShiftState(
  shiftDate: string,
  shift: XmasShift,
  local: string,
): { state: "RUNNING" | "DUE" | "OVERDUE"; opens: string; closes: string } {
  const end = toMinutes(shiftBounds(shiftDate, shift).end);
  const now = toMinutes(local);
  const opens = end - HANDOVER_BEFORE_MIN;
  const closes = end + HANDOVER_AFTER_MIN;
  return { state: now < opens ? "RUNNING" : now <= closes ? "DUE" : "OVERDUE", opens: fromMinutes(opens), closes: fromMinutes(closes) };
}

/** Hora local "YYYY-MM-DDTHH:mm" → "2:00 p. m.". */
export function hour12(local: string): string {
  const h = Number(local.slice(11, 13));
  return `${h % 12 === 0 ? 12 : h % 12}:${local.slice(14, 16)} ${h < 12 ? "a. m." : "p. m."}`;
}

/** Temporada del Plan Navidad que contiene (o sigue a) la fecha: 27 de noviembre al 11 de enero. */
export function seasonFor(today: string): { start: string; end: string } {
  const year = Number(today.slice(0, 4));
  const startYear = Number(today.slice(5, 7)) >= 7 ? year : year - 1;
  return { start: `${startYear}-11-27`, end: `${startYear + 1}-01-11` };
}

/** Clave de un puesto en un turno (para agrupar registros y evitar entregas repetidas). */
export const postKey = (shiftDate: string, shift: string, siteId: string, post: string) =>
  `${shiftDate}|${shift}|${siteId}|${post.trim().replace(/\s+/g, " ").toLowerCase()}`;
