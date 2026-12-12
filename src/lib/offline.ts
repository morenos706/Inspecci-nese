/**
 * Trabajo sin conexión (PWA): qué pantallas se guardan en el teléfono y cómo
 * se interpreta la respuesta del servidor al enviar un registro de la cola.
 * Módulo isomórfico (lo usan el servidor, el navegador y las pruebas).
 */

export type OfflineKind = "xmas-record" | "xmas-handover" | "incident";

export const OFFLINE_KIND_LABELS: Record<OfflineKind, string> = {
  "xmas-record": "Plan Navidad",
  "xmas-handover": "Entrega de turno",
  incident: "Novedad",
};

/** Endpoint idempotente (por clientId) que recibe los registros guardados sin señal. */
export const OFFLINE_SYNC_URL = "/api/offline/sync";

/** Pantallas que se guardan en el teléfono para abrirlas sin señal, con el permiso que exige cada una. */
export const OFFLINE_PAGES: { path: string; anyOf: string[] }[] = [
  { path: "/christmas", anyOf: ["christmas.read", "christmas.register", "christmas.manage"] },
  { path: "/christmas/new", anyOf: ["christmas.register", "christmas.manage"] },
  { path: "/christmas/new?kind=CAPTURE", anyOf: ["christmas.register", "christmas.manage"] },
  { path: "/christmas/handovers/new", anyOf: ["christmas.register", "christmas.manage"] },
  { path: "/incidents/new", anyOf: ["incidents.create", "incidents.manage"] },
];

/** Página de respaldo cuando se abre sin señal una pantalla que no está guardada. */
export const OFFLINE_FALLBACK = "/offline";

export function offlinePagesFor(permissions: Iterable<string>): string[] {
  const has = new Set(permissions);
  const pages = OFFLINE_PAGES.filter((p) => p.anyOf.some((code) => has.has(code))).map((p) => p.path);
  return pages.length ? [...pages, OFFLINE_FALLBACK] : [];
}

/** Qué hacer con un registro de la cola según la respuesta del servidor. */
export type SyncOutcome = "sent" | "retry" | "login" | "error";

export function syncOutcome(status: number): SyncOutcome {
  if (status >= 200 && status < 300) return "sent";
  if (status === 401) return "login";
  // 408 / 429 / 5xx: problema pasajero, se reintenta solo. 4xx: hay que revisarlo.
  if (status === 408 || status === 429 || status >= 500) return "retry";
  return "error";
}

/** Une los errores de validación en un texto corto para la lista de pendientes. */
export function describeErrors(message: string, fieldErrors?: Record<string, string[] | undefined>): string {
  const details = Object.values(fieldErrors ?? {})
    .flat()
    .filter((m): m is string => Boolean(m));
  return [message, ...new Set(details)].filter(Boolean).join(" ");
}
