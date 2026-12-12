import "server-only";
import { env } from "@/lib/env";
import type { CurrentUser } from "@/server/auth/current-user";
import { PdfBuilder } from "@/server/reports/pdf";
import type { TableReport } from "@/server/reports/types";
import { incidentCode, INCIDENT_STATUS_LABELS, LOCATION_STATUS_LABELS, SIGNATURE_INFO, VALIDITY_INFO } from "@/lib/incidents";
import { PRIORITY_LABELS } from "@/lib/labels";
import { formatDateTime } from "@/lib/utils";
import type { IncidentsQuery } from "@/lib/validation/incidents";
import { exportIncidents, getIncident } from "@/server/services/incidents.service";
import { readStoredFile, reportMeta } from "@/server/services/reports.service";

/** Constancia PDF de una novedad, con las firmas manuscritas y sus códigos de verificación. */
export async function buildIncidentPdf(id: string, user: CurrentUser) {
  const n = await getIncident(id, user);
  const code = incidentCode(n.number);
  const meta = await reportMeta(user);
  const pdf = await PdfBuilder.create({ ...meta, title: `Novedad ${code}` });

  pdf.heading(`Constancia de novedad ${code}`, `${n.category.name} · ${formatDateTime(n.occurredAt)}${n.voided ? " · ANULADA" : ""}`);
  pdf.keyValues([
    ["Fecha y hora", formatDateTime(n.occurredAt)],
    ["Tipo de novedad", n.category.name],
    ["Prioridad", PRIORITY_LABELS[n.priority]],
    ["Proceso / área", n.process?.name ?? "—"],
    ["Sede", n.site?.name ?? "—"],
    ["Estado", n.voided ? "Anulada" : INCIDENT_STATUS_LABELS[n.status]],
    ["Responsable", n.responsible.name],
    ["Registrada por", n.createdBy.name],
    ["Registrada el", formatDateTime(n.createdAt)],
  ]);
  pdf.keyValues(
    (
      [
        ["Descripción", n.description],
        ["Acciones realizadas", n.actionsTaken],
        ["Observaciones", n.observations],
        ...(n.voided ? [["Motivo de anulación", n.voidReason]] : []),
      ] as [string, string | null][]
    ).map(([k, v]) => [k, v || "—"]),
    1,
  );

  pdf.text("Firmas", { size: 11, bold: true });
  const blocks = [];
  for (const s of n.signState) {
    const latest = s.latest;
    const bytes = latest?.strokeKey ? await readStoredFile(latest.strokeKey).catch(() => null) : null;
    const image = bytes ? await pdf.embedImage(bytes, "image/png") : null;
    const location =
      latest?.locationStatus === "OBTAINED" && latest.latitude && latest.longitude
        ? `${Number(latest.latitude).toFixed(5)}, ${Number(latest.longitude).toFixed(5)}${latest.accuracyM !== null ? ` (±${latest.accuracyM} m)` : ""}`
        : latest
          ? LOCATION_STATUS_LABELS[latest.locationStatus]
          : "";
    blocks.push({
      label: SIGNATURE_INFO[s.type].title,
      image,
      lines: latest
        ? [latest.signerName, formatDateTime(latest.signedAt), `Código ${latest.code}`, location, `Estado: ${VALIDITY_INFO[latest.validity].label}`]
        : ["Pendiente de firma"],
    });
  }
  pdf.signedBlocks(blocks);
  pdf.spacer(6);
  pdf.text(
    "Cada firma se sella con una huella del contenido de la novedad, del trazo y de los datos del firmante (fecha, IP, dispositivo y ubicación). " +
      "Si la novedad se modifica después de firmada, la firma aparece como «Requiere nueva firma». La validez puede comprobarse en la aplicación con el código de verificación.",
    { size: 7.5, gap: 2 },
  );
  pdf.text(`Zona horaria: ${env.APP_TIMEZONE}.`, { size: 7.5 });

  return { bytes: await pdf.save(), fileName: `novedad-${code.toLowerCase()}` };
}

/** Listado de novedades con los filtros de la pantalla. */
export async function buildIncidentsReport(query: IncidentsQuery, user: CurrentUser): Promise<TableReport> {
  const rows = await exportIncidents(query, user);
  const signed = (r: (typeof rows)[number], type: keyof typeof SIGNATURE_INFO) => {
    const s = r.signatures.find((x) => x.type === type);
    return s ? `${s.signerName} · ${formatDateTime(s.signedAt)}` : "—";
  };
  return {
    fileName: "novedades",
    title: "Novedades",
    subtitle: `${rows.length} novedades${rows.length === 5000 ? " (máximo exportable)" : ""}`,
    landscape: true,
    sections: [
      {
        columns: [
          { header: "Número", width: 11 },
          { header: "Fecha y hora", width: 16 },
          { header: "Tipo", width: 18 },
          { header: "Proceso", width: 16 },
          { header: "Sede", width: 14 },
          { header: "Prioridad", width: 9 },
          { header: "Estado", width: 11 },
          { header: "Responsable", width: 18 },
          { header: "Descripción", width: 40 },
          { header: "Acciones realizadas", width: 32 },
          { header: "Observaciones", width: 24 },
          { header: "Registrada por", width: 18 },
          { header: "Firma reporte", width: 24 },
          { header: "Firma cierre", width: 24 },
          { header: "Firma aprobación", width: 24 },
        ],
        rows: rows.map((r) => [
          incidentCode(r.number),
          formatDateTime(r.occurredAt),
          r.category.name,
          r.process?.name ?? "—",
          r.site?.name ?? "—",
          PRIORITY_LABELS[r.priority],
          r.voided ? "Anulada" : INCIDENT_STATUS_LABELS[r.status],
          r.responsible.name,
          r.description,
          r.actionsTaken ?? "",
          r.observations ?? "",
          r.createdBy.name,
          signed(r, "REPORT"),
          signed(r, "CLOSURE"),
          signed(r, "APPROVAL"),
        ]),
      },
    ],
  };
}
