import "server-only";
import { db } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { PdfBuilder } from "@/server/reports/pdf";
import type { TableReport } from "@/server/reports/types";
import { env } from "@/lib/env";
import {
  XMAS_BALLOON_STATES,
  XMAS_CAPTURE_STATES,
  XMAS_DIRECTIONS,
  XMAS_EQUIPMENT_LABELS,
  XMAS_KIND_LABELS,
  XMAS_RAIN,
  XMAS_SHIFT_LABELS,
  XMAS_TRAJECTORIES,
  XMAS_WIND,
  xmasHandoverCode,
  xmasRecordCode,
} from "@/lib/christmas";
import { formatDateTime } from "@/lib/utils";
import type { XmasQuery } from "@/lib/validation/christmas";
import { readStored } from "@/server/seal";
import { exportHandovers, exportRecords, getHandover, xmasReportData } from "@/server/services/christmas.service";
import { reportMeta } from "@/server/services/reports.service";

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const lbl = <T extends Record<string, string>>(map: T, v: string | null) => (v ? (map[v as keyof T] ?? v) : "—");
const ALERT_PREFIX = { red: "[CRÍTICO]", orange: "[ATENCIÓN]", yellow: "[PENDIENTE]", green: "[OK]" } as const;

/** Informe del Plan Navidad: resumen ejecutivo, consolidado, entregas, capturas y registro fotográfico. */
export async function buildChristmasPdf(query: { from?: string; to?: string; site?: string }, user: CurrentUser) {
  const { dashboard: d, summary, siteName, records, handovers } = await xmasReportData(query, user);
  const meta = await reportMeta(user);
  const pdf = await PdfBuilder.create({ ...meta, title: "Informe Plan Navidad" });
  const k = d.kpis;

  pdf.heading("Informe Plan Navidad · vigilancia de globos", `Del ${dmy(d.period.from)} al ${dmy(d.period.to)} · ${siteName ?? "Todas las sedes"}`);
  pdf.text(`Nivel de riesgo: ${summary.risk.label}`, { size: 12, bold: true, gap: 1 });
  pdf.text(summary.risk.reason, { size: 9, gap: 8 });
  pdf.text("Resumen ejecutivo", { size: 11, bold: true });
  for (const p of summary.paragraphs) pdf.text(p, { size: 9.5, gap: 5 });
  pdf.keyValues(summary.highlights, 4);
  pdf.text("Alertas", { size: 11, bold: true });
  for (const a of summary.alerts) pdf.text(`${ALERT_PREFIX[a.level]} ${a.text}`, { size: 9, gap: 2 });
  pdf.spacer(6);
  pdf.text("Recomendaciones", { size: 11, bold: true });
  summary.recommendations.forEach((r, i) => pdf.text(`${i + 1}. ${r}`, { size: 9, gap: 2 }));
  pdf.spacer(6);

  pdf.text("Consolidado", { size: 11, bold: true });
  pdf.keyValues([
    ["Avistamientos", String(k.sightings)],
    ["Globos avistados", String(k.balloons)],
    ["Capturas", String(k.captures)],
    ["Conatos de incendio", String(k.fires)],
    ["Entregas de turno", String(k.handovers)],
    ["Turnos por entregar", String(d.pending.filter((p) => p.state !== "RUNNING").length)],
  ]);
  const two = (heading: string, rows: { label: string; value: number }[], header: string) =>
    pdf.table({
      heading,
      columns: [
        { header, width: 70 },
        { header: "Globos", width: 30, align: "right" },
      ],
      rows: rows.map((r) => [r.label, r.value]),
    });
  if (d.bySite.length) two("Por sede", d.bySite, "Sede");
  two("Por turno", d.byShift, "Turno");
  two("Por dirección de llegada (globos avistados)", d.byDirection, "Dirección");
  const activeHours = d.byHour.filter((h) => h.value > 0);
  if (activeHours.length)
    two(
      "Por hora del día",
      activeHours.map((h) => ({ label: `${h.hour}:00 a ${h.hour}:59`, value: h.value })),
      "Hora",
    );

  if (handovers.length) {
    pdf.table({
      heading: "Entregas de turno",
      columns: [
        { header: "Número", width: 12 },
        { header: "Turno", width: 20 },
        { header: "Sede · puesto", width: 24 },
        { header: "Entrega → recibe", width: 26 },
        { header: "Registros", width: 18 },
      ],
      rows: handovers.map((h) => [
        xmasHandoverCode(h.number),
        `${XMAS_SHIFT_LABELS[h.shift]} ${dmy(isoOf(h.shiftDate)).slice(0, 5)}`,
        `${h.site.name} · ${h.post}`,
        `${h.deliverName} → ${h.receiverName}`,
        `${h.totalSightings} av. · ${h.totalCaptures} cap.`,
      ]),
    });
  }
  const captures = records.filter((r) => r.kind === "CAPTURE").sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  if (captures.length) {
    pdf.table({
      heading: "Capturas",
      columns: [
        { header: "Número", width: 12 },
        { header: "Fecha y hora", width: 18 },
        { header: "Sede · puesto", width: 22 },
        { header: "Lugar", width: 24 },
        { header: "Estado", width: 14 },
        { header: "Conato", width: 10 },
      ],
      rows: captures.map((r) => [
        xmasRecordCode(r.kind, r.number),
        formatDateTime(r.occurredAt),
        `${r.site.name} · ${r.post}`,
        r.landingPlace ?? "—",
        lbl(XMAS_CAPTURE_STATES, r.captureState),
        r.fireStarted ? "Sí" : "No",
      ]),
    });
    const images = [];
    for (const g of d.gallery) {
      const bytes = g.photos[0] ? await readStoredPhoto(g.photos[0].id) : null;
      const img = bytes ? await pdf.embedImage(bytes.bytes, bytes.mime) : null;
      if (img) images.push(img);
    }
    if (images.length) {
      pdf.text("Registro fotográfico (últimas capturas)", { size: 11, bold: true });
      pdf.images(images, 120);
    }
  }
  pdf.text(`Horas en ${env.APP_TIMEZONE}. Resumen redactado automáticamente con reglas fijas a partir de los registros del periodo.`, { size: 7.5 });
  return { bytes: await pdf.save(), fileName: `plan-navidad-${d.period.from}-${d.period.to}` };
}

async function readStoredPhoto(photoId: string) {
  const p = await db.xmasPhoto.findUnique({ where: { id: photoId }, select: { storageKey: true, mimeType: true } });
  if (!p) return null;
  const bytes = await readStored(p.storageKey);
  return bytes ? { bytes, mime: p.mimeType } : null;
}

/** Constancia PDF de una entrega de turno con las dos firmas. */
export async function buildHandoverPdf(id: string, user: CurrentUser) {
  const h = await getHandover(id, user);
  const code = xmasHandoverCode(h.number);
  const meta = await reportMeta(user);
  const pdf = await PdfBuilder.create({ ...meta, title: `Entrega de turno ${code}` });
  pdf.heading(`Entrega de turno ${code}`, `Plan Navidad · ${h.site.name} · ${h.post}${h.voided ? " · ANULADA" : ""}`);
  pdf.keyValues([
    ["Turno", `${XMAS_SHIFT_LABELS[h.shift]} del ${dmy(isoOf(h.shiftDate))}`],
    ["Firmada", formatDateTime(h.signedAt)],
    ["Sede · puesto", `${h.site.name} · ${h.post}`],
    ["Entrega", h.deliverName],
    ["Recibe", h.receiverName],
    ["Acompañante", h.companion ?? "—"],
    ["Viento", lbl(XMAS_WIND, h.wind)],
    ["Lluvia", lbl(XMAS_RAIN, h.rain)],
    ["Registrada por", h.createdBy.name],
    ["Red contraincendio", XMAS_EQUIPMENT_LABELS[h.extinguisher]],
    ["Radio", XMAS_EQUIPMENT_LABELS[h.radio]],
    ["Linterna", XMAS_EQUIPMENT_LABELS[h.flashlight]],
  ]);
  pdf.keyValues(
    [["Novedades del turno", h.notes ?? "Sin novedad"], ...(h.voided ? ([["Motivo de anulación", h.voidReason ?? "—"]] as [string, string][]) : [])],
    1,
  );
  pdf.table({
    heading: `Registros entregados: ${h.totalSightings} avistamientos (${h.totalBalloons} globos) y ${h.totalCaptures} capturas`,
    columns: [
      { header: "Número", width: 14 },
      { header: "Tipo", width: 14 },
      { header: "Fecha y hora", width: 22 },
      { header: "Detalle", width: 50 },
    ],
    rows: h.records.length
      ? h.records.map((r) => [
          xmasRecordCode(r.kind, r.number),
          XMAS_KIND_LABELS[r.kind],
          formatDateTime(r.occurredAt),
          r.kind === "SIGHTING"
            ? `${r.quantity} globo(s) · ${lbl(XMAS_DIRECTIONS, r.direction)} · ${lbl(XMAS_TRAJECTORIES, r.trajectory)}`
            : (r.landingPlace ?? "—"),
        ])
      : [["—", "—", "—", "Turno sin avistamientos ni capturas"]],
  });
  const stroke = async (key: string | null) => {
    const bytes = key ? await readStored(key) : null;
    return bytes ? pdf.embedImage(bytes, "image/png") : null;
  };
  const validity = { VALID: "Vigente", ALTERED: "Alterada", LEGACY: "Migrada" }[h.validity];
  pdf.text("Firmas", { size: 11, bold: true });
  pdf.signedBlocks([
    { label: "Entrega", image: await stroke(h.deliverStrokeKey), lines: [h.deliverName, formatDateTime(h.signedAt)] },
    { label: "Recibe", image: await stroke(h.receiverStrokeKey), lines: [h.receiverName, formatDateTime(h.signedAt)] },
  ]);
  pdf.text(
    `Código de verificación ${h.verification} · Estado del sello: ${validity}.` +
      (h.latitude && h.longitude ? ` Ubicación: ${Number(h.latitude).toFixed(5)}, ${Number(h.longitude).toFixed(5)}.` : ""),
    { size: 8, gap: 2 },
  );
  pdf.text(
    "El sello cubre los datos de la entrega, las dos firmas, los registros incluidos, la hora, la IP, el dispositivo y la ubicación. Cualquier cambio posterior lo invalida.",
    { size: 7.5 },
  );
  return { bytes: await pdf.save(), fileName: `entrega-turno-${code.toLowerCase()}` };
}

export async function buildXmasRecordsReport(query: XmasQuery, user: CurrentUser): Promise<TableReport> {
  const rows = await exportRecords(query, user);
  return {
    fileName: "plan-navidad-registros",
    title: "Plan Navidad · avistamientos y capturas",
    subtitle: `${rows.length} registros`,
    landscape: true,
    sections: [
      {
        columns: [
          { header: "Número", width: 11 },
          { header: "Tipo", width: 12 },
          { header: "Fecha y hora", width: 17 },
          { header: "Turno", width: 13 },
          { header: "Fecha del turno", width: 12 },
          { header: "Sede", width: 14 },
          { header: "Puesto", width: 18 },
          { header: "Reporta", width: 18 },
          { header: "Dirección", width: 12 },
          { header: "Cantidad", width: 8, align: "right" },
          { header: "Estado del globo", width: 14 },
          { header: "Trayectoria", width: 16 },
          { header: "Lugar de caída", width: 20 },
          { header: "Estado captura", width: 16 },
          { header: "Conato", width: 8 },
          { header: "Acción", width: 24 },
          { header: "Observaciones", width: 28 },
          { header: "Fotos", width: 7, align: "right" },
          { header: "Entrega", width: 11 },
          { header: "Anulado", width: 8 },
          { header: "Registrado por", width: 18 },
        ],
        rows: rows.map((r) => [
          xmasRecordCode(r.kind, r.number),
          XMAS_KIND_LABELS[r.kind],
          formatDateTime(r.occurredAt),
          XMAS_SHIFT_LABELS[r.shift],
          dmy(isoOf(r.shiftDate)),
          r.site.name,
          r.post,
          r.reporterName,
          lbl(XMAS_DIRECTIONS, r.direction),
          r.quantity,
          lbl(XMAS_BALLOON_STATES, r.balloonState),
          lbl(XMAS_TRAJECTORIES, r.trajectory),
          r.landingPlace ?? "",
          lbl(XMAS_CAPTURE_STATES, r.captureState),
          r.kind === "CAPTURE" ? (r.fireStarted ? "Sí" : "No") : "",
          r.actionTaken ?? "",
          r.observations ?? "",
          r._count.photos,
          r.handover ? xmasHandoverCode(r.handover.number) : "Pendiente",
          r.voided ? "Sí" : "No",
          r.createdBy.name,
        ]),
      },
    ],
  };
}

export async function buildXmasHandoversReport(query: XmasQuery, user: CurrentUser): Promise<TableReport> {
  const rows = await exportHandovers(query, user);
  return {
    fileName: "plan-navidad-entregas",
    title: "Plan Navidad · entregas de turno",
    subtitle: `${rows.length} entregas`,
    landscape: true,
    sections: [
      {
        columns: [
          { header: "Número", width: 11 },
          { header: "Fecha del turno", width: 12 },
          { header: "Turno", width: 13 },
          { header: "Sede", width: 14 },
          { header: "Puesto", width: 18 },
          { header: "Entrega", width: 18 },
          { header: "Recibe", width: 18 },
          { header: "Acompañante", width: 18 },
          { header: "Viento", width: 10 },
          { header: "Lluvia", width: 10 },
          { header: "Red contraincendio", width: 12 },
          { header: "Radio", width: 10 },
          { header: "Linterna", width: 10 },
          { header: "Avistamientos", width: 9, align: "right" },
          { header: "Globos", width: 8, align: "right" },
          { header: "Capturas", width: 8, align: "right" },
          { header: "Novedades", width: 30 },
          { header: "Firmada", width: 17 },
          { header: "Anulada", width: 8 },
          { header: "Registrada por", width: 18 },
        ],
        rows: rows.map((h) => [
          xmasHandoverCode(h.number),
          dmy(isoOf(h.shiftDate)),
          XMAS_SHIFT_LABELS[h.shift],
          h.site.name,
          h.post,
          h.deliverName,
          h.receiverName,
          h.companion ?? "",
          lbl(XMAS_WIND, h.wind),
          lbl(XMAS_RAIN, h.rain),
          XMAS_EQUIPMENT_LABELS[h.extinguisher],
          XMAS_EQUIPMENT_LABELS[h.radio],
          XMAS_EQUIPMENT_LABELS[h.flashlight],
          h.totalSightings,
          h.totalBalloons,
          h.totalCaptures,
          h.notes ?? "",
          formatDateTime(h.signedAt),
          h.voided ? "Sí" : "No",
          h.createdBy.name,
        ]),
      },
    ],
  };
}
