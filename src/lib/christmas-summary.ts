import type { XmasEquipmentCheck, XmasKind, XmasShift } from "@/generated/prisma/enums";
import { pendingShiftState, postKey, XMAS_DIRECTIONS, XMAS_SHIFT_LABELS } from "@/lib/christmas";

export interface SummaryRecord {
  kind: XmasKind;
  local: string; // fecha y hora local "YYYY-MM-DDTHH:mm"
  shiftDate: string;
  shift: XmasShift;
  siteId: string;
  siteName: string;
  post: string;
  direction: string | null;
  quantity: number;
  trajectory: string | null;
  balloonState: string | null;
  captureState: string | null;
  fireStarted: boolean;
  handed: boolean;
}

export interface SummaryHandover {
  extinguisher: XmasEquipmentCheck;
  radio: XmasEquipmentCheck;
  flashlight: XmasEquipmentCheck;
}

export type AlertLevel = "red" | "orange" | "yellow" | "green";

export interface ExecutiveSummary {
  risk: { level: "HIGH" | "MEDIUM" | "LOW"; label: string; reason: string };
  paragraphs: string[];
  alerts: { level: AlertLevel; text: string }[];
  recommendations: string[];
  highlights: [string, string][];
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 100) / b) : 0);
const num = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const weight = (r: SummaryRecord) => (r.kind === "CAPTURE" ? 1 : r.quantity);

function sumBy(rows: SummaryRecord[], key: (r: SummaryRecord) => string | null): [string, number][] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) m.set(k, (m.get(k) ?? 0) + weight(r));
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Resumen ejecutivo del periodo redactado con reglas fijas (sin servicios externos):
 * nivel de riesgo, párrafos, alertas, recomendaciones y cifras destacadas.
 */
export function executiveSummary(input: {
  from: string;
  to: string;
  nowLocal: string;
  siteName: string | null;
  records: SummaryRecord[];
  previousActivity: number;
  previousFrom: string;
  previousTo: string;
  handovers: SummaryHandover[];
}): ExecutiveSummary {
  const { records: regs, from, to, nowLocal } = input;
  const today = nowLocal.slice(0, 10);
  const sightings = regs.filter((r) => r.kind === "SIGHTING");
  const captures = regs.filter((r) => r.kind === "CAPTURE");
  const balloons = sightings.reduce((s, r) => s + r.quantity, 0);
  const fires = regs.filter((r) => r.fireStarted).length;
  const days = Math.max(1, dayDiff(from, to) + 1);
  const elapsed = Math.max(1, Math.min(days, dayDiff(from, to < today ? to : today) + 1));

  const bySite = sumBy(regs, (r) => r.siteName);
  const byShift = sumBy(regs, (r) => r.shift);
  const bySiteShift = sumBy(regs, (r) => `${r.siteName}|${r.shift}`);
  const byPost = sumBy(regs, (r) => `${r.siteName} · ${r.post}`);
  const byDir = sumBy(sightings, (r) => r.direction);
  const byHour = Array<number>(24).fill(0);
  for (const r of regs) byHour[Number(r.local.slice(11, 13))] += weight(r);
  let bestH = 0;
  let bestV = -1;
  for (let h = 0; h < 24; h++) {
    const v = byHour[h]! + byHour[(h + 1) % 24]! + byHour[(h + 2) % 24]!;
    if (v > bestV) [bestV, bestH] = [v, h];
  }
  const activity = byHour.reduce((a, b) => a + b, 0);
  const fallsInside = sightings.filter((r) => r.trajectory === "FALLS_INSIDE").length;
  const fallsNear = sightings.filter((r) => r.trajectory === "FALLS_NEAR").length;
  const lit = sightings.filter((r) => r.balloonState === "LIT").length;
  const dangerous = captures.filter((r) => r.captureState === "WICK_LIT" || r.captureState === "BURNING").length;

  const equipment: [keyof SummaryHandover, string][] = [
    ["extinguisher", "red contraincendio"],
    ["radio", "radio"],
    ["flashlight", "linterna"],
  ];
  const equipmentIssues = equipment
    .map(([field, name]) => [name, input.handovers.filter((h) => h[field] === "ISSUE").length] as const)
    .filter(([, n]) => n > 0);
  const pending = new Set(
    regs
      .filter((r) => !r.handed && pendingShiftState(r.shiftDate, r.shift, nowLocal).state !== "RUNNING")
      .map((r) => postKey(r.shiftDate, r.shift, r.siteId, r.post)),
  );

  const risk: ExecutiveSummary["risk"] =
    fires > 0 || dangerous > 0
      ? { level: "HIGH", label: "Alto", reason: "Hubo conatos de incendio o capturas con fuego activo." }
      : captures.length > 0 || fallsInside > 0 || fallsNear >= 3
        ? { level: "MEDIUM", label: "Medio", reason: "Hubo globos que cayeron dentro o cerca de las sedes." }
        : {
            level: "LOW",
            label: "Bajo",
            reason: regs.length ? "Los globos observados no cayeron en las sedes." : "No se registró actividad en el periodo.",
          };

  const scope = input.siteName ? `en la sede ${input.siteName}` : "en las sedes de Prebel";
  const dirName = (d: string) => (XMAS_DIRECTIONS[d as keyof typeof XMAS_DIRECTIONS] ?? d).toLowerCase();
  const paragraphs: string[] = [];
  if (!regs.length) {
    paragraphs.push(`Entre el ${dmy(from)} y el ${dmy(to)} no se registraron avistamientos ni capturas de globos ${scope}.`);
  } else {
    paragraphs.push(
      `Entre el ${dmy(from)} y el ${dmy(to)} la Brigada de Emergencias registró ${plural(sightings.length, "avistamiento", "avistamientos")} ` +
        `(${plural(balloons, "globo", "globos")}) y ${plural(captures.length, "captura", "capturas")} de globos ${scope}` +
        (fires ? `, con ${plural(fires, "conato", "conatos")} de incendio.` : ", sin conatos de incendio.") +
        ` En promedio se observaron ${num(Math.round((balloons / elapsed) * 10) / 10)} globos por día.`,
    );
    let p = "";
    if (!input.siteName && bySite.length) p += `La sede con más actividad fue ${bySite[0]![0]} (${pct(bySite[0]![1], activity)} % del total). `;
    if (byShift.length)
      p += `El turno de ${XMAS_SHIFT_LABELS[byShift[0]![0] as XmasShift]} concentró el ${pct(byShift[0]![1], activity)} % de la actividad, `;
    p += `y la franja de mayor riesgo fue de ${bestH}:00 a ${(bestH + 3) % 24}:00 (${pct(bestV, activity)} %). `;
    if (byDir.length) p += `La mayoría de los globos llegaron desde el ${dirName(byDir[0]![0])} (${pct(byDir[0]![1], balloons)} %).`;
    paragraphs.push(p.trim());
    if (input.previousActivity > 0) {
      const change = Math.round(((activity - input.previousActivity) * 100) / input.previousActivity);
      paragraphs.push(
        `Frente al periodo anterior (${dmy(input.previousFrom).slice(0, 5)} a ${dmy(input.previousTo).slice(0, 5)}), la actividad ` +
          (change === 0 ? "se mantuvo igual." : change > 0 ? `aumentó un ${change} %.` : `disminuyó un ${Math.abs(change)} %.`),
      );
    }
  }

  const alerts: ExecutiveSummary["alerts"] = [];
  if (fires) alerts.push({ level: "red", text: `${plural(fires, "captura generó", "capturas generaron")} conato de incendio.` });
  if (dangerous)
    alerts.push({
      level: "red",
      text: `${plural(dangerous, "globo capturado tenía", "globos capturados tenían")} la mecha encendida o se estaban quemando.`,
    });
  if (fallsInside)
    alerts.push({ level: "orange", text: `${plural(fallsInside, "globo avistado cayó", "globos avistados cayeron")} dentro de una sede.` });
  if (fallsNear) alerts.push({ level: "orange", text: `${plural(fallsNear, "globo cayó", "globos cayeron")} cerca de una sede.` });
  for (const [name, n] of equipmentIssues)
    alerts.push({ level: "orange", text: `Equipo con novedad en entregas de turno: ${name} (${plural(n, "vez", "veces")}).` });
  if (pending.size)
    alerts.push({
      level: "yellow",
      text: `${plural(pending.size, "turno terminado tiene", "turnos terminados tienen")} registros sin entrega de turno.`,
    });
  if (!alerts.length) alerts.push({ level: "green", text: "Sin alertas: no hubo conatos, caídas en las sedes ni equipos con novedad." });

  const recommendations: string[] = [];
  if (bySiteShift.length) {
    const [site, shift] = bySiteShift[0]![0].split("|") as [string, XmasShift];
    recommendations.push(
      `Reforzar la vigilancia en ${site}, turno de ${XMAS_SHIFT_LABELS[shift]}, que concentra el ${pct(bySiteShift[0]![1], activity)} % de la actividad.`,
    );
  }
  if (activity)
    recommendations.push(
      `Mantener a los observadores en sus puestos y atentos entre las ${bestH}:00 y las ${(bestH + 3) % 24}:00, la franja con más globos.`,
    );
  if (byDir.length) recommendations.push(`Orientar la observación hacia el ${dirName(byDir[0]![0])}, de donde llega la mayoría de los globos.`);
  if (byPost.length > 1) recommendations.push(`Revisar visibilidad y recursos del puesto «${byPost[0]![0]}», el que más reporta.`);
  if (fires || dangerous) recommendations.push("Repasar con la brigada el uso de la red contraincendio y la respuesta ante globos con fuego activo.");
  if (equipmentIssues.length)
    recommendations.push(`Revisar y reponer los equipos reportados con novedad: ${equipmentIssues.map(([n]) => n).join(", ")}.`);
  if (pending.size) recommendations.push("Completar las entregas de turno pendientes para cerrar los registros de esos turnos.");
  if (!recommendations.length) recommendations.push("Mantener la vigilancia y el registro en cada turno, incluso si no hay globos.");

  return {
    risk,
    paragraphs,
    alerts,
    recommendations,
    highlights: [
      ["Globos por día", num(regs.length ? Math.round((balloons / elapsed) * 10) / 10 : 0)],
      ["Capturas por cada 10 avistamientos", num(sightings.length ? Math.round((captures.length * 100) / sightings.length) / 10 : 0)],
      ["Globos encendidos", `${sightings.length ? pct(lit, sightings.length) : 0} %`],
      ["Turnos entregados", num(input.handovers.length)],
    ],
  };
}
