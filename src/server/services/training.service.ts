import "server-only";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import { DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { addMonthsISO, audienceIncludes, computeTrainingStatus, missingMandatory, type RecordLike } from "@/lib/training";
import { todayISO } from "@/lib/utils";
import type { RecordInput, SessionInput, SessionsQuery } from "@/lib/validation/training";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";

type Tx = Prisma.TransactionClient | typeof db;

const MANDATORY_KEY = "brigade.mandatoryCourses";
const today = () => todayISO(new Date(), env.APP_TIMEZONE);
const day = (iso: string | undefined | null) => (iso ? expiryDateFromISO(iso) : null);
const iso = (d: Date | null | undefined) => (d ? expiryISO(d) : null);

// ---------------------------------------------------------------------------
// Cursos obligatorios y estado de capacitación
// ---------------------------------------------------------------------------

export async function getMandatoryCourses(tx: Tx = db): Promise<string[]> {
  const row = await tx.systemSetting.findUnique({ where: { key: MANDATORY_KEY }, select: { value: true } });
  return Array.isArray(row?.value) ? (row.value as unknown[]).filter((v): v is string => typeof v === "string") : [];
}

export async function setMandatoryCourses(courses: string[], ctx: ServiceContext) {
  const clean = [...new Set(courses.map((c) => c.trim()).filter(Boolean))].slice(0, 50);
  const before = await getMandatoryCourses();
  await db.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: MANDATORY_KEY },
      create: { key: MANDATORY_KEY, value: clean, description: "Cursos obligatorios de la brigada", updatedById: ctx.user.id },
      update: { value: clean, updatedById: ctx.user.id },
    });
    await audit(auditCtx(ctx), { action: "training.mandatory_courses", entityType: "SystemSetting", entityId: MANDATORY_KEY, before, after: clean }, tx);
  });
  await recomputeAllTraining();
}

const toRecordLike = (r: { course: string; status: RecordLike["status"]; expiresAt: Date | null }): RecordLike => ({
  course: r.course,
  status: r.status,
  expiresAt: iso(r.expiresAt),
});

/**
 * Recalcula el estado de capacitación y la próxima capacitación de los roles
 * de brigadista y coordinador de la persona.
 */
export async function recomputePersonTraining(personId: string, tx: Tx = db, mandatory?: string[]) {
  const t = today();
  const [records, upcoming, courses] = await Promise.all([
    tx.trainingRecord.findMany({ where: { personId }, select: { course: true, status: true, expiresAt: true } }),
    tx.trainingParticipant.findFirst({
      where: { personId, session: { status: { in: ["PROGRAMMED", "RESCHEDULED"] }, date: { gte: expiryDateFromISO(t) } } },
      orderBy: { session: { date: "asc" } },
      select: { session: { select: { date: true } } },
    }),
    mandatory ? Promise.resolve(mandatory) : getMandatoryCourses(tx),
  ]);
  const status = computeTrainingStatus(records.map(toRecordLike), courses, t);
  await tx.brigadeMember.updateMany({
    where: { personId, role: { in: ["BRIGADIER", "EVAC_COORDINATOR"] } },
    data: { trainingStatus: status, nextTrainingAt: upcoming?.session.date ?? null },
  });
}

/** Recalcula a todos (cambio de cursos obligatorios, o a diario porque los certificados vencen con el tiempo). */
export async function recomputeAllTraining() {
  const mandatory = await getMandatoryCourses();
  const people = await db.brigadeMember.findMany({
    where: { role: { in: ["BRIGADIER", "EVAC_COORDINATOR"] } },
    distinct: ["personId"],
    select: { personId: true },
  });
  for (const { personId } of people) await recomputePersonTraining(personId, db, mandatory);
  return people.length;
}

// ---------------------------------------------------------------------------
// Capacitaciones
// ---------------------------------------------------------------------------

export async function listSessions(query: SessionsQuery) {
  const where: Prisma.TrainingSessionWhereInput = {
    ...(query.year ? { date: { gte: expiryDateFromISO(`${query.year}-01-01`), lte: expiryDateFromISO(`${query.year}-12-31`) } } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.audience ? { audience: query.audience } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { topic: { contains: query.q, mode: "insensitive" } },
            { instructor: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.trainingSession.findMany({
      where,
      orderBy: [{ date: "desc" }, { time: "desc" }],
      select: {
        id: true,
        number: true,
        name: true,
        modality: true,
        audience: true,
        date: true,
        time: true,
        instructor: true,
        status: true,
        inAnnualPlan: true,
        site: { select: { name: true } },
        _count: { select: { participants: true } },
        participants: { where: { attended: true }, select: { id: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.trainingSession.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getSession(id: string) {
  const session = await db.trainingSession.findUnique({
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
              memberships: { select: { role: true, code: true, status: true } },
            },
          },
        },
      },
    },
  });
  if (!session) throw new NotFoundError("La capacitación no existe.");
  return session;
}

function sessionData(input: SessionInput) {
  return {
    name: input.name,
    topic: input.topic ?? null,
    modality: input.modality ?? null,
    audience: input.audience ?? null,
    date: expiryDateFromISO(input.date),
    time: input.time ?? null,
    durationHours: input.durationHours ?? null,
    siteId: input.siteId ?? null,
    place: input.place ?? null,
    instructor: input.instructor ?? null,
    institution: input.institution ?? null,
    validityMonths: input.validityMonths ?? null,
    inAnnualPlan: input.inAnnualPlan,
    evaluation: input.evaluation ?? null,
    notes: input.notes ?? null,
  };
}

export async function createSession(input: SessionInput, ctx: ServiceContext) {
  if (input.status === "DONE") throw new ValidationError({ status: ["Para marcarla como realizada usa «Cerrar capacitación»"] });
  const data = { ...sessionData(input), status: input.status };
  return db.$transaction(async (tx) => {
    const s = await tx.trainingSession.create({ data: { ...data, createdById: ctx.user.id }, select: { id: true } });
    await audit(auditCtx(ctx), { action: "training.session_create", entityType: "TrainingSession", entityId: s.id, after: { ...data, date: input.date } }, tx);
    return s;
  });
}

export async function updateSession(input: SessionInput & { id: string }, ctx: ServiceContext) {
  const current = await getSession(input.id);
  if (current.status !== "DONE" && input.status === "DONE") {
    throw new ValidationError({ status: ["Para marcarla como realizada usa «Cerrar capacitación»"] });
  }
  if (current.status === "DONE" && input.status !== "DONE") throw new DomainError("La capacitación ya fue cerrada: su estado no se puede cambiar.");
  const data = { ...sessionData(input), status: input.status };
  const comparable = (d: typeof data) => ({ ...d, date: iso(d.date) });
  const changes = diff(
    comparable({
      name: current.name,
      topic: current.topic,
      modality: current.modality,
      audience: current.audience,
      date: current.date,
      time: current.time,
      durationHours: current.durationHours,
      siteId: current.siteId,
      place: current.place,
      instructor: current.instructor,
      institution: current.institution,
      validityMonths: current.validityMonths,
      inAnnualPlan: current.inAnnualPlan,
      evaluation: current.evaluation,
      notes: current.notes,
      status: current.status,
    }),
    comparable(data),
  );
  if (!changes.changed) return;
  await db.$transaction(async (tx) => {
    await tx.trainingSession.update({ where: { id: input.id }, data });
    // Si ya está cerrada, los registros generados reflejan los datos corregidos.
    if (current.status === "DONE") {
      for (const p of current.participants) if (p.recordId) await tx.trainingRecord.update({ where: { id: p.recordId }, data: recordFromSession(data, p) });
    }
    await audit(auditCtx(ctx), { action: "training.session_update", entityType: "TrainingSession", entityId: input.id, before: changes.before, after: changes.after }, tx);
  });
  // Fecha, vigencia o estado afectan la próxima capacitación y los vencimientos.
  for (const p of current.participants) await recomputePersonTraining(p.personId);
}

function recordFromSession(
  s: { name: string; topic: string | null; date: Date; durationHours: number | null; institution: string | null; instructor: string | null; validityMonths: number | null },
  p: { approved: boolean | null; grade: string | null },
) {
  return {
    course: s.name,
    topic: s.topic,
    date: s.date,
    hours: s.durationHours,
    institution: s.institution ?? s.instructor,
    expiresAt: s.validityMonths ? expiryDateFromISO(addMonthsISO(expiryISO(s.date), s.validityMonths)) : null,
    status: p.approved === false ? ("FAILED" as const) : ("APPROVED" as const),
    grade: p.grade,
  };
}

/** Convoca personas a la capacitación (ignora las ya convocadas). */
export async function addParticipants(sessionId: string, personIds: string[], ctx: ServiceContext) {
  const session = await getSession(sessionId);
  if (session.status === "DONE" || session.status === "CANCELLED") throw new DomainError("La capacitación ya está cerrada o cancelada.");
  const already = new Set(session.participants.map((p) => p.personId));
  const valid = await db.person.findMany({ where: { id: { in: personIds }, deletedAt: null, active: true }, select: { id: true } });
  const toAdd = valid.map((p) => p.id).filter((id) => !already.has(id));
  if (!toAdd.length) return 0;
  await db.$transaction(async (tx) => {
    await tx.trainingParticipant.createMany({ data: toAdd.map((personId) => ({ sessionId, personId })), skipDuplicates: true });
    await audit(auditCtx(ctx), { action: "training.invite", entityType: "TrainingSession", entityId: sessionId, after: { personIds: toAdd } }, tx);
  });
  for (const id of toAdd) await recomputePersonTraining(id);
  return toAdd.length;
}

/** Personas con formación pendiente: brigadistas y coordinadores activos sin los cursos obligatorios vigentes o sin estado completo. */
export async function pendingTraining(siteId?: string) {
  const t = today();
  const mandatory = await getMandatoryCourses();
  const members = await db.brigadeMember.findMany({
    where: {
      role: { in: ["BRIGADIER", "EVAC_COORDINATOR"] },
      status: "ACTIVE",
      person: { deletedAt: null, active: true, ...(siteId ? { siteId } : {}) },
    },
    select: {
      role: true,
      code: true,
      trainingStatus: true,
      person: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          jobTitle: true,
          site: { select: { name: true } },
          trainingRecords: { select: { course: true, status: true, expiresAt: true } },
        },
      },
    },
    orderBy: [{ person: { lastName: "asc" } }],
  });
  const out = new Map<
    string,
    { personId: string; name: string; jobTitle: string | null; site: string | null; roles: { role: (typeof members)[number]["role"]; code: string }[]; status: string | null; missing: string[] }
  >();
  for (const m of members) {
    const records = m.person.trainingRecords.map(toRecordLike);
    const missing = missingMandatory(records, mandatory, t);
    const pending = missing.length > 0 || !m.trainingStatus || m.trainingStatus === "PENDING" || m.trainingStatus === "EXPIRED";
    if (!pending) continue;
    const entry = out.get(m.person.id) ?? {
      personId: m.person.id,
      name: `${m.person.firstName} ${m.person.lastName}`,
      jobTitle: m.person.jobTitle,
      site: m.person.site?.name ?? null,
      roles: [],
      status: m.trainingStatus,
      missing: missing.length ? missing : records.some((r) => r.status === "APPROVED") ? [] : ["Sin formación registrada"],
    };
    entry.roles.push({ role: m.role, code: m.code });
    out.set(m.person.id, entry);
  }
  return [...out.values()];
}

/** Convoca a las personas pendientes que correspondan al público de la capacitación. */
export async function inviteMissing(sessionId: string, ctx: ServiceContext) {
  const session = await getSession(sessionId);
  const pending = await pendingTraining(session.siteId ?? undefined);
  const ids = pending.filter((p) => p.roles.some((r) => audienceIncludes(session.audience, r.role))).map((p) => p.personId);
  return addParticipants(sessionId, ids, ctx);
}

export async function updateParticipant(
  input: { participantId: string; attended?: boolean | null; approved?: boolean | null; grade?: string | null },
  ctx: ServiceContext,
) {
  const p = await db.trainingParticipant.findUnique({ where: { id: input.participantId }, include: { session: true } });
  if (!p) throw new NotFoundError("El participante no existe.");
  if (p.session.status === "CANCELLED") throw new DomainError("La capacitación está cancelada.");
  const data = {
    attended: input.attended === undefined ? p.attended : input.attended,
    approved: input.approved === undefined ? p.approved : input.approved,
    grade: input.grade === undefined ? p.grade : input.grade,
  };
  await db.$transaction(async (tx) => {
    await tx.trainingParticipant.update({ where: { id: p.id }, data });
    // Corrección después del cierre: el registro de formación se ajusta.
    if (p.session.status === "DONE") await syncRecord(tx, { ...p, ...data }, p.session, ctx.user.id);
    await audit(auditCtx(ctx), { action: "training.attendance", entityType: "TrainingSession", entityId: p.sessionId, after: { personId: p.personId, ...data } }, tx);
  });
  await recomputePersonTraining(p.personId);
}

async function syncRecord(
  tx: Prisma.TransactionClient,
  p: { id: string; personId: string; attended: boolean | null; approved: boolean | null; grade: string | null; recordId: string | null },
  s: Parameters<typeof recordFromSession>[0] & { id: string },
  userId: string,
) {
  if (p.attended) {
    const data = recordFromSession(s, p);
    if (p.recordId) await tx.trainingRecord.update({ where: { id: p.recordId }, data });
    else {
      const rec = await tx.trainingRecord.create({ data: { ...data, personId: p.personId, sessionId: s.id, createdById: userId }, select: { id: true } });
      await tx.trainingParticipant.update({ where: { id: p.id }, data: { recordId: rec.id } });
    }
  } else if (p.recordId) {
    await tx.trainingParticipant.update({ where: { id: p.id }, data: { recordId: null } });
    await tx.trainingRecord.delete({ where: { id: p.recordId } });
  }
}

export async function removeParticipant(participantId: string, ctx: ServiceContext) {
  const p = await db.trainingParticipant.findUnique({ where: { id: participantId }, include: { session: { select: { status: true } } } });
  if (!p) throw new NotFoundError("El participante no existe.");
  if (p.session.status === "DONE") throw new DomainError("La capacitación ya fue cerrada: marca la inasistencia en lugar de quitar al participante.");
  await db.$transaction(async (tx) => {
    await tx.trainingParticipant.delete({ where: { id: p.id } });
    await audit(auditCtx(ctx), { action: "training.uninvite", entityType: "TrainingSession", entityId: p.sessionId, after: { personId: p.personId } }, tx);
  });
  await recomputePersonTraining(p.personId);
}

/**
 * Cierra la capacitación: la marca como realizada y genera los registros de
 * formación de los asistentes (aprobado o reprobado, con vencimiento según la
 * vigencia). Quienes no tienen asistencia registrada quedan como no asistentes.
 */
export async function closeSession(sessionId: string, force: boolean, ctx: ServiceContext) {
  const s = await getSession(sessionId);
  if (s.status === "DONE") throw new DomainError("La capacitación ya está cerrada.");
  if (s.status === "CANCELLED") throw new DomainError("La capacitación está cancelada.");
  if (!s.participants.length) throw new DomainError("La capacitación no tiene participantes convocados.");
  const withoutAttendance = s.participants.filter((p) => p.attended === null).length;
  if (withoutAttendance && !force) {
    return { needsConfirmation: true as const, withoutAttendance };
  }
  let created = 0;
  await db.$transaction(async (tx) => {
    for (const p of s.participants) {
      const attended = p.attended ?? false;
      if (p.attended === null) await tx.trainingParticipant.update({ where: { id: p.id }, data: { attended: false } });
      if (attended && !p.recordId) created++;
      await syncRecord(tx, { ...p, attended }, s, ctx.user.id);
    }
    await tx.trainingSession.update({ where: { id: s.id }, data: { status: "DONE", closedAt: new Date() } });
    await audit(auditCtx(ctx), { action: "training.session_close", entityType: "TrainingSession", entityId: s.id, after: { records: created } }, tx);
  });
  for (const p of s.participants) await recomputePersonTraining(p.personId);
  return { needsConfirmation: false as const, created };
}

// ---------------------------------------------------------------------------
// Historial de formación (registros manuales, p. ej. cursos externos)
// ---------------------------------------------------------------------------

export async function personRecords(personId: string) {
  return db.trainingRecord.findMany({
    where: { personId },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    include: { session: { select: { id: true, number: true } } },
  });
}

function recordData(input: RecordInput) {
  return {
    course: input.course,
    topic: input.topic ?? null,
    date: day(input.date),
    hours: input.hours ?? null,
    institution: input.institution ?? null,
    expiresAt: day(input.expiresAt),
    status: input.status,
    grade: input.grade ?? null,
    notes: input.notes ?? null,
  };
}

export async function saveRecord(input: RecordInput, ctx: ServiceContext) {
  if (input.date && input.expiresAt && input.expiresAt < input.date) {
    throw new ValidationError({ expiresAt: ["El vencimiento no puede ser anterior a la fecha del curso"] });
  }
  const person = await db.person.findFirst({ where: { id: input.personId, deletedAt: null }, select: { id: true } });
  if (!person) throw new NotFoundError("La persona no existe.");
  const data = recordData(input);
  const id = await db.$transaction(async (tx) => {
    if (input.id) {
      const current = await tx.trainingRecord.findFirst({ where: { id: input.id, personId: input.personId } });
      if (!current) throw new NotFoundError("El registro no existe.");
      if (current.sessionId) throw new DomainError("Este registro viene de una capacitación: corrígelo desde la capacitación.");
      await tx.trainingRecord.update({ where: { id: input.id }, data });
      await audit(auditCtx(ctx), { action: "training.record_update", entityType: "TrainingRecord", entityId: input.id, after: { ...input } }, tx);
      return input.id;
    }
    const rec = await tx.trainingRecord.create({ data: { ...data, personId: input.personId, createdById: ctx.user.id }, select: { id: true } });
    await audit(auditCtx(ctx), { action: "training.record_create", entityType: "TrainingRecord", entityId: rec.id, after: { ...input } }, tx);
    return rec.id;
  });
  await recomputePersonTraining(input.personId);
  return id;
}

export async function deleteRecord(recordId: string, ctx: ServiceContext) {
  const rec = await db.trainingRecord.findUnique({ where: { id: recordId } });
  if (!rec) throw new NotFoundError("El registro no existe.");
  if (rec.sessionId) throw new DomainError("Este registro viene de una capacitación: corrígelo desde la capacitación.");
  await db.$transaction(async (tx) => {
    await tx.trainingRecord.delete({ where: { id: recordId } });
    await audit(auditCtx(ctx), { action: "training.record_delete", entityType: "TrainingRecord", entityId: recordId, before: { course: rec.course, personId: rec.personId } }, tx);
  });
  await recomputePersonTraining(rec.personId);
  return rec.personId;
}

// ---------------------------------------------------------------------------
// Indicadores del año
// ---------------------------------------------------------------------------

export async function trainingIndicators(year: number) {
  const from = expiryDateFromISO(`${year}-01-01`);
  const to = expiryDateFromISO(`${year}-12-31`);
  const t = expiryDateFromISO(today());
  const [sessions, participants, records, pending] = await Promise.all([
    db.trainingSession.findMany({ where: { date: { gte: from, lte: to } }, select: { status: true, inAnnualPlan: true, date: true } }),
    db.trainingParticipant.findMany({ where: { session: { date: { gte: from, lte: to }, status: "DONE" } }, select: { attended: true } }),
    db.trainingRecord.findMany({ where: { date: { gte: from, lte: to }, status: "APPROVED" }, select: { hours: true, personId: true } }),
    pendingTraining(),
  ]);
  const live = sessions.filter((s) => s.status !== "CANCELLED");
  const plan = live.filter((s) => s.inAnnualPlan);
  const donePlan = plan.filter((s) => s.status === "DONE").length;
  const attended = participants.filter((p) => p.attended).length;
  const months = Array.from({ length: 12 }, (_, i) => {
    const inMonth = live.filter((s) => s.date.getUTCMonth() === i);
    return { month: i, programmed: inMonth.length, done: inMonth.filter((s) => s.status === "DONE").length };
  });
  return {
    year,
    programmed: live.length,
    done: live.filter((s) => s.status === "DONE").length,
    cancelled: sessions.length - live.length,
    plan: plan.length,
    donePlan,
    overdue: plan.filter((s) => s.status !== "DONE" && s.date < t).length,
    planCompliance: plan.length ? Math.round((donePlan / plan.length) * 100) : null,
    invited: participants.length,
    attended,
    attendanceRate: participants.length ? Math.round((attended / participants.length) * 100) : null,
    hours: records.reduce((a, r) => a + (r.hours ?? 0), 0),
    peopleTrained: new Set(records.map((r) => r.personId)).size,
    pending: pending.length,
    months,
  };
}
