/**
 * Reglas de las alertas de la brigada (código puro, probado en unit tests).
 * Anticipación tomada de los avisos de SIGBE.
 */
export const BRIGADE_ALERT_DAYS = {
  birthday: 7,
  certificate: 30,
  training: 3,
  drill: 3,
  commitment: 5,
  /** Entregas de dotación pendientes con más de N días. */
  deliveryPending: 15,
} as const;

const DAY_MS = 86_400_000;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function daysBetweenISO(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / DAY_MS);
}

/**
 * Próximo cumpleaños (fecha ISO) y días que faltan desde `today`. Quien nació
 * un 29 de febrero lo celebra el 28 en los años no bisiestos.
 */
export function nextBirthday(birthISO: string, today: string): { date: string; days: number } {
  const [, bm, bd] = birthISO.split("-").map(Number) as [number, number, number];
  const year = Number(today.slice(0, 4));
  const on = (y: number) => {
    const d = bm === 2 && bd === 29 && !isLeap(y) ? 28 : bd;
    return `${y}-${String(bm).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  let date = on(year);
  if (date < today) date = on(year + 1);
  return { date, days: daysBetweenISO(today, date) };
}

/** Número de semana desde la época: agrupa recordatorios semanales (dedupe). */
export const weekBucket = (today: string) => Math.floor(Date.parse(`${today}T00:00:00Z`) / DAY_MS / 7);

/** "hoy", "mañana", "en N días". */
export function whenLabel(days: number): string {
  return days <= 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
}
