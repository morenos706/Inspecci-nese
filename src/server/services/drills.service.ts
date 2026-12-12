import "server-only";
import { db } from "@/server/db";
import type { BrigadeRole, Prisma } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import { DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { average, DRILL_STATUS_LABELS, percent } from "@/lib/drills";
import { formatDate, formatNumber, formatQuantity, todayISO } from "@/lib/utils";
import type { DrillInput, DrillsQuery } from "@/lib/validation/drills";
import type { CurrentUser } from "@/server/auth/current-user";
import { PdfBuilder } from "@/server/reports/pdf";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";
import { readStoredFile, reportMeta } from "@/server/services/reports.service";

const today = () => todayISO(new Date(), env.APP_TIMEZONE);
const iso = (d: Date | null | undefined) => (d ? expiryISO(d) : null);
const yearRange = (year: number) => ({ gte: expiryDateFromISO(`${year}-01-01`), lte: expiryDateFromISO(`${year}-12-31`) });

export async function listDrills(query: DrillsQuery) {
  const where: Prisma.DrillWhereInput = {
    ...(query.year ? { date: yearRange(query.year) } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.activityType ? { activityType: query.activityType } : {}),
    ...(query.siteId ? { siteId: query.siteId } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { threat: { contains: query.q, mode: "insensitive" } },
            { responsibles: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.drill.findMany({
      where,
      orderBy: [{ date: "desc" }, { time: "desc" }],
      select: {
        id: true,
        number: true,
        name: true,
        activityType: true,
        threat: true,
        date: true,
        time: true,
        status: true,
        inAnnualPlan: true,
        evacuationMinutes: true,
        site: { select: { name: true } },
        _count: { select: { participants: true } },
        participants: { where: { attended: true }, select: { id: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.drill.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getDrill(id: string) {
  const drill = await db.drill.findUnique({
    where: { id },
    include: {
      site: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      participants: {
        orderBy: [{ person: { lastName: "asc" } }, { person: { firstName: "asc" } }],
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              jobTitle: true,
              department: true,
              memberships: { select: { role: true, code: true, status: true } },
            },
          },
        },
      },
      evidences: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, fileName: true, mimeType: true, storageKey: true, kind: true },
      },
    },
  });
  if (!drill) throw new NotFoundError("El simulacro no existe.");
  return drill;
}

function drillData(input: DrillInput) {
  return {
    name: input.name,
    activityType: input.activityType,
    threat: input.threat ?? null,
    date: expiryDateFromISO(input.date),
    time: input.time ?? null,
    siteId: input.siteId ?? null,
    scope: input.scope ?? null,
    objective: input.objective ?? null,
    responsibles: input.responsibles ?? null,
    inAnnualPlan: input.inAnnualPlan,
    evacuatedCount: input.evacuatedCount ?? null,
    responseMinutes: input.responseMinutes ?? null,
    evacuationMinutes: input.evacuationMinutes ?? null,
    results: input.results ?? null,
    findings: input.findings ?? null,
    improvements: input.improvements ?? null,
    finalReport: input.finalReport ?? null,
  };
}

const CLOSE_HINT = "Para marcarlo como realizado usa «Cerrar simulacro»";

export async function createDrill(input: DrillInput, ctx: ServiceContext) {
  if (input.status === "DONE") throw new ValidationError({ status: [CLOSE_HINT] });
  const data = { ...drillData(input), status: input.status };
  return db.$transaction(async (tx) => {
    const d = await tx.drill.create({ data: { ...data, createdById: ctx.user.id }, select: { id: true } });
    await audit(auditCtx(ctx), { action: "drill.create", entityType: "Drill", entityId: d.id, after: { ...data, date: input.date } }, tx);
    return d;
  });
}

export async function updateDrill(input: DrillInput & { id: string }, ctx: ServiceContext) {
  const current = await getDrill(input.id);
  if (current.status !== "DONE" && input.status === "DONE") throw new ValidationError({ status: [CLOSE_HINT] });
  if (current.status === "DONE" && input.status !== "DONE") throw new DomainError("El simulacro ya fue cerrado: su estado no se puede cambiar.");
  const data = { ...drillData(input), status: input.status };
  const keys = Object.keys(data) as (keyof typeof data)[];
  const before = Object.fromEntries(keys.map((k) => [k, current[k]])) as typeof data;
  const comparable = (d: typeof data) => ({ ...d, date: iso(d.date) });
  const changes = diff(comparable(before), comparable(data));
  if (!changes.changed) return;
  await db.$transaction(async (tx) => {
    await tx.drill.update({ where: { id: input.id }, data });
    await audit(auditCtx(ctx), { action: "drill.update", entityType: "Drill", entityId: input.id, before: changes.before, after: changes.after }, tx);
  });
}

function assertOpen(status: string) {
  if (status === "CANCELLED") throw new DomainError("El simulacro está cancelado.");
}

/** Convoca personas (ignora las ya convocadas y las inactivas). */
export async function addParticipants(drillId: string, personIds: string[], ctx: ServiceContext, role?: string | null) {
  const drill = await db.drill.findUnique({ where: { id: drillId }, select: { status: true, participants: { select: { personId: true } } } });
  if (!drill) throw new NotFoundError("El simulacro no existe.");
  assertOpen(drill.status);
  const already = new Set(drill.participants.map((p) => p.personId));
  const valid = await db.person.findMany({ where: { id: { in: personIds }, deletedAt: null, active: true }, select: { id: true } });
  const toAdd = valid.map((p) => p.id).filter((id) => !already.has(id));
  if (!toAdd.length) return 0;
  await db.$transaction(async (tx) => {
    await tx.drillParticipant.createMany({ data: toAdd.map((personId) => ({ drillId, personId, role: role ?? null })), skipDuplicates: true });
    await audit(auditCtx(ctx), { action: "drill.invite", entityType: "Drill", entityId: drillId, after: { personIds: toAdd } }, tx);
  });
  return toAdd.length;
}

/** Convoca a todos los integrantes activos de los roles indicados (de la sede del simulacro, si tiene). */
export async function inviteMembers(drillId: string, roles: BrigadeRole[], ctx: ServiceContext) {
  const drill = await db.drill.findUnique({ where: { id: drillId }, select: { siteId: true } });
  if (!drill) throw new NotFoundError("El simulacro no existe.");
  if (!roles.length) throw new ValidationError({ roles: ["Elige al menos un grupo"] });
  const members = await db.brigadeMember.findMany({
    where: { role: { in: roles }, status: "ACTIVE", person: { deletedAt: null, active: true, ...(drill.siteId ? { siteId: drill.siteId } : {}) } },
    select: { personId: true },
    distinct: ["personId"],
  });
  return addParticipants(drillId, members.map((m) => m.personId), ctx);
}

export async function updateParticipant(
  input: { participantId: string; role: string | null; attended: boolean | null; performance: string | null; notes: string | null },
  ctx: ServiceContext,
) {
  const p = await db.drillParticipant.findUnique({ where: { id: input.participantId }, include: { drill: { select: { status: true } } } });
  if (!p) throw new NotFoundError("El participante no existe.");
  assertOpen(p.drill.status);
  const data = { role: input.role, attended: input.attended, performance: input.performance, notes: input.notes };
  await db.$transaction(async (tx) => {
    await tx.drillParticipant.update({ where: { id: p.id }, data });
    await audit(auditCtx(ctx), { action: "drill.attendance", entityType: "Drill", entityId: p.drillId, after: { personId: p.personId, ...data } }, tx);
  });
}

export async function removeParticipant(participantId: string, ctx: ServiceContext) {
  const p = await db.drillParticipant.findUnique({ where: { id: participantId }, include: { drill: { select: { status: true } } } });
  if (!p) throw new NotFoundError("El participante no existe.");
  if (p.drill.status === "DONE") throw new DomainError("El simulacro ya fue cerrado: marca la inasistencia en lugar de quitar al participante.");
  await db.$transaction(async (tx) => {
    await tx.drillParticipant.delete({ where: { id: p.id } });
    await audit(auditCtx(ctx), { action: "drill.uninvite", entityType: "Drill", entityId: p.drillId, after: { personId: p.personId } }, tx);
  });
}

/**
 * Cierra el simulacro (realizado). Quienes no tienen asistencia registrada
 * quedan como no asistentes. Los resultados se pueden seguir completando.
 */
export async function closeDrill(drillId: string, ctx: ServiceContext) {
  const d = await getDrill(drillId);
  if (d.status === "DONE") throw new DomainError("El simulacro ya está cerrado.");
  assertOpen(d.status);
  if (expiryISO(d.date) > today()) throw new DomainError("El simulacro aún no se ha realizado: su fecha es posterior a hoy.");
  const absent = d.participants.filter((p) => p.attended === null).length;
  await db.$transaction(async (tx) => {
    await tx.drillParticipant.updateMany({ where: { drillId, attended: null }, data: { attended: false } });
    await tx.drill.update({ where: { id: drillId }, data: { status: "DONE", closedAt: new Date() } });
    await audit(auditCtx(ctx), { action: "drill.close", entityType: "Drill", entityId: drillId, after: { markedAbsent: absent } }, tx);
  });
  return { attended: d.participants.filter((p) => p.attended).length, total: d.participants.length };
}

/** Participación de una persona en simulacros (hoja de vida). */
export function personDrills(personId: string) {
  return db.drillParticipant.findMany({
    where: { personId, drill: { status: { not: "CANCELLED" } } },
    orderBy: { drill: { date: "desc" } },
    select: {
      id: true,
      role: true,
      attended: true,
      performance: true,
      drill: { select: { id: true, name: true, activityType: true, date: true, status: true } },
    },
  });
}

export async function drillIndicators(year: number) {
  const t = expiryDateFromISO(today());
  const [drills, participants] = await Promise.all([
    db.drill.findMany({
      where: { date: yearRange(year) },
      select: { status: true, inAnnualPlan: true, date: true, threat: true, evacuatedCount: true, responseMinutes: true, evacuationMinutes: true },
    }),
    db.drillParticipant.findMany({ where: { drill: { date: yearRange(year), status: "DONE" } }, select: { attended: true, personId: true } }),
  ]);
  const live = drills.filter((d) => d.status !== "CANCELLED");
  const done = live.filter((d) => d.status === "DONE");
  const plan = live.filter((d) => d.inAnnualPlan);
  const donePlan = plan.filter((d) => d.status === "DONE").length;
  const attended = participants.filter((p) => p.attended);
  const byThreat = new Map<string, number>();
  for (const d of done) byThreat.set(d.threat ?? "Sin escenario", (byThreat.get(d.threat ?? "Sin escenario") ?? 0) + 1);
  return {
    year,
    programmed: live.length,
    done: done.length,
    cancelled: drills.length - live.length,
    plan: plan.length,
    donePlan,
    overdue: plan.filter((d) => d.status !== "DONE" && d.date < t).length,
    planCompliance: percent(donePlan, plan.length),
    invited: participants.length,
    attended: attended.length,
    attendanceRate: percent(attended.length, participants.length),
    peopleParticipating: new Set(attended.map((p) => p.personId)).size,
    evacuated: done.reduce((a, d) => a + (d.evacuatedCount ?? 0), 0),
    avgResponse: average(done.map((d) => d.responseMinutes)),
    avgEvacuation: average(done.map((d) => d.evacuationMinutes)),
    byThreat: [...byThreat.entries()].sort((a, b) => b[1] - a[1]),
    months: Array.from({ length: 12 }, (_, i) => {
      const inMonth = live.filter((d) => d.date.getUTCMonth() === i);
      return { month: i, programmed: inMonth.length, done: inMonth.filter((d) => d.status === "DONE").length };
    }),
  };
}

// ---------------------------------------------------------------------------
// Informe PDF
// ---------------------------------------------------------------------------

const yesNo = (v: boolean | null) => (v === true ? "Sí" : v === false ? "No" : "—");
const num = (v: number | null | undefined, suffix = "") => (v === null || v === undefined ? "—" : `${formatQuantity(v)}${suffix}`);

export async function buildDrillPdf(drillId: string, user: CurrentUser) {
  const d = await getDrill(drillId);
  const meta = await reportMeta(user);
  const pdf = await PdfBuilder.create({ ...meta, title: `Simulacro ${formatNumber(d.number)}` });
  const attended = d.participants.filter((p) => p.attended).length;

  pdf.heading("Informe de simulacro / actividad de emergencia", `${d.name} · ${formatDate(d.date)}${d.site ? ` · ${d.site.name}` : ""}`);
  pdf.text("Planeación", { size: 11, bold: true });
  pdf.keyValues([
    ["Actividad", d.name],
    ["Tipo", d.activityType],
    ["Escenario / amenaza", d.threat ?? "—"],
    ["Fecha y hora", `${formatDate(d.date)}${d.time ? ` ${d.time}` : ""}`],
    ["Sede", d.site?.name ?? "—"],
    ["Estado", DRILL_STATUS_LABELS[d.status]],
    ["Alcance", d.scope ?? "—"],
    ["Responsables", d.responsibles ?? "—"],
    ["Plan anual", d.inAnnualPlan ? "Sí" : "No"],
  ]);
  if (d.objective) pdf.keyValues([["Objetivo", d.objective]], 1);

  pdf.text("Indicadores", { size: 11, bold: true });
  pdf.keyValues([
    ["Convocados", String(d.participants.length)],
    ["Asistentes", String(attended)],
    ["% asistencia", num(percent(attended, d.participants.length), " %")],
    ["Personas evacuadas", num(d.evacuatedCount)],
    ["Tiempo de respuesta", num(d.responseMinutes, " min")],
    ["Tiempo de evacuación", num(d.evacuationMinutes, " min")],
  ]);

  const results: [string, string][] = (
    [
      ["Resultados", d.results],
      ["Hallazgos", d.findings],
      ["Acciones de mejora", d.improvements],
      ["Informe final / conclusiones", d.finalReport],
    ] as [string, string | null][]
  ).filter((r): r is [string, string] => Boolean(r[1]));
  if (results.length) {
    pdf.text("Resultados", { size: 11, bold: true });
    pdf.keyValues(results, 1);
  }

  if (d.participants.length) {
    pdf.table({
      heading: "Participantes y asistencia",
      columns: [
        { header: "Nombre", width: 26 },
        { header: "Brigada", width: 22 },
        { header: "Área", width: 16 },
        { header: "Rol", width: 16 },
        { header: "Asistió", width: 8 },
        { header: "Desempeño", width: 12 },
      ],
      rows: d.participants.map((p) => [
        `${p.person.firstName} ${p.person.lastName}`,
        p.person.memberships.map((m) => `${BRIGADE_ROLE_INFO[m.role].label} ${m.code}`).join(", ") || "—",
        p.person.department ?? p.person.jobTitle ?? "—",
        p.role ?? "—",
        yesNo(p.attended),
        p.performance ?? "—",
      ]),
    });
  }

  const photos = [];
  for (const e of d.evidences.filter((e) => e.kind === "PHOTO").slice(0, 12)) {
    const bytes = await readStoredFile(e.storageKey);
    const img = bytes ? await pdf.embedImage(bytes, e.mimeType) : null;
    if (img) photos.push(img);
  }
  if (photos.length) {
    pdf.text("Registro fotográfico", { size: 11, bold: true });
    pdf.images(photos, 150);
  }

  pdf.signatures(["Coordinador(a) del simulacro", "Jefe de brigada", "Responsable SST"]);

  return { bytes: await pdf.save(), fileName: `simulacro-${d.number}` };
}
