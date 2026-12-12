/**
 * Novedades de la brigada (antes «Bitácora»). Código puro: reglas de firma,
 * etiquetas y formato. Mismas reglas que la Bitácora para que la migración
 * de datos sea directa.
 */
import type { IncidentSignatureType, IncidentStatus, LocationStatus } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

export const INCIDENT_STATUSES = ["PENDING", "IN_PROGRESS", "SOLVED"] as const satisfies readonly IncidentStatus[];
export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En proceso",
  SOLVED: "Solucionada",
};
export const INCIDENT_STATUS_TONES: Record<IncidentStatus, BadgeTone> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  SOLVED: "success",
};

export const SIGNATURE_TYPES = ["REPORT", "CLOSURE", "APPROVAL"] as const satisfies readonly IncidentSignatureType[];
export const SIGNATURE_INFO: Record<IncidentSignatureType, { title: string; description: string }> = {
  REPORT: { title: "Reporte", description: "Firma quien registró la novedad" },
  CLOSURE: { title: "Cierre", description: "Firma el responsable al dejarla solucionada" },
  APPROVAL: { title: "Aprobación", description: "Visto bueno de la coordinación de la brigada" },
};
export const LOCATION_STATUS_LABELS: Record<LocationStatus, string> = {
  OBTAINED: "Ubicación obtenida",
  DENIED: "Ubicación denegada",
  UNAVAILABLE: "Ubicación no disponible",
};

/** Consecutivo visible: NOV-000123 (igual que en la Bitácora). */
export const incidentCode = (n: number) => `NOV-${String(n).padStart(6, "0")}`;

/** Código corto de verificación de una firma (primeros 16 caracteres del sello). */
export const verificationCode = (seal: string) => (seal.slice(0, 16).toUpperCase().match(/.{1,4}/g) ?? []).join("-");

export type SignatureValidity = "VALID" | "MODIFIED" | "ALTERED" | "LEGACY";
export const VALIDITY_INFO: Record<SignatureValidity, { label: string; tone: BadgeTone; hint: string }> = {
  VALID: { label: "Vigente", tone: "success", hint: "El contenido no ha cambiado desde la firma." },
  MODIFIED: { label: "Requiere nueva firma", tone: "warning", hint: "La novedad se modificó después de firmar." },
  ALTERED: { label: "Alterada", tone: "danger", hint: "El sello no coincide: los datos de la firma fueron alterados." },
  LEGACY: { label: "Migrada", tone: "neutral", hint: "Firma traída de la Bitácora (sellada con su llave original)." },
};

/** Validez de una firma a partir de las comprobaciones del servidor. */
export function signatureValidity(s: { legacy: boolean; sealOk: boolean; strokeOk: boolean; contentHash: string }, currentHash: string): SignatureValidity {
  if (s.legacy) return s.contentHash === currentHash ? "LEGACY" : "MODIFIED";
  if (!s.sealOk || !s.strokeOk) return "ALTERED";
  return s.contentHash === currentHash ? "VALID" : "MODIFIED";
}

export interface SignableIncident {
  voided: boolean;
  status: IncidentStatus;
  createdById: string;
  responsibleId: string;
}

/** La firma más reciente de cada tipo, si sigue vigente. */
export function currentSignature<T extends { type: IncidentSignatureType; validity: SignatureValidity }>(
  signatures: T[], // ordenadas de la más reciente a la más antigua
  type: IncidentSignatureType,
): T | null {
  const latest = signatures.find((s) => s.type === type);
  return latest && (latest.validity === "VALID" || latest.validity === "LEGACY") ? latest : null;
}

/**
 * ¿Puede el usuario firmar ahora este tipo? La firma es personal: nadie firma
 * en nombre de otro, ni siquiera un administrador.
 *  - Reporte:    quien registró la novedad.
 *  - Cierre:     el responsable, cuando la novedad está solucionada.
 *  - Aprobación: quien gestiona novedades, cuando el cierre está firmado y vigente.
 */
export function canSign(
  type: IncidentSignatureType,
  incident: SignableIncident,
  user: { id: string; canManage: boolean },
  signatures: { type: IncidentSignatureType; validity: SignatureValidity }[],
): { ok: true } | { ok: false; reason: string } {
  if (incident.voided) return { ok: false, reason: "La novedad está anulada." };
  if (currentSignature(signatures, type)) return { ok: false, reason: "Esta firma ya está registrada y vigente." };
  switch (type) {
    case "REPORT":
      return incident.createdById === user.id ? { ok: true } : { ok: false, reason: "Solo puede firmarla quien registró la novedad." };
    case "CLOSURE":
      if (incident.status !== "SOLVED") return { ok: false, reason: "Disponible cuando la novedad esté solucionada." };
      return incident.responsibleId === user.id ? { ok: true } : { ok: false, reason: "Solo puede firmarla el responsable de la novedad." };
    case "APPROVAL":
      if (!currentSignature(signatures, "CLOSURE")) return { ok: false, reason: "Disponible cuando el cierre esté firmado." };
      return user.canManage ? { ok: true } : { ok: false, reason: "Solo puede firmarla la coordinación de la brigada." };
  }
}

/** Puede editar: quien gestiona novedades, o quien la registró / es responsable mientras no esté anulada. */
export function canEditIncident(incident: SignableIncident, user: { id: string; canManage: boolean }): boolean {
  if (user.canManage) return true;
  return !incident.voided && (incident.createdById === user.id || incident.responsibleId === user.id);
}

/** Datos que cubre la huella del contenido firmado (cualquier cambio la modifica). */
export function signedContent(n: {
  id: string;
  number: number;
  occurredAt: Date;
  siteId: string | null;
  processId: string | null;
  categoryId: string;
  description: string;
  priority: string;
  responsibleId: string;
  status: string;
  actionsTaken: string | null;
  observations: string | null;
  voided: boolean;
}): string {
  return JSON.stringify([
    n.id,
    n.number,
    n.occurredAt.toISOString(),
    n.siteId,
    n.processId,
    n.categoryId,
    n.description,
    n.priority,
    n.responsibleId,
    n.status,
    n.actionsTaken,
    n.observations,
    n.voided,
  ]);
}
