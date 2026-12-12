import "server-only";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import { DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { COMMITMENT_STATUS_LABELS, isCommitmentOverdue, nextMinutesNumber, normalizeCommitment } from "@/lib/committee";
import { formatDate, formatNumber, todayISO } from "@/lib/utils";
import type { CommitmentInput, CommitmentsQuery, MeetingInput, MeetingsQuery } from "@/lib/validation/committee";
import type { CurrentUser } from "@/server/auth/current-user";
import { PdfBuilder } from "@/server/reports/pdf";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";
import { reportMeta } from "@/server/services/reports.service";

const today = () => todayISO(new Date(), env.APP_TIMEZONE);
const day = (v: string | null | undefined) => (v ? expiryDateFromISO(v) : null);
const iso = (d: Date | null | undefined) => (d ? expiryISO(d) : null);
const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

// ---------------------------------------------------------------------------
// Reuniones
// ---------------------------------------------------------------------------

export async function listMeetings(query: MeetingsQuery) {
  const where: Prisma.CommitteeMeetingWhereInput = {
    ...(query.year ? { date: { gte: expiryDateFromISO(`${query.year}-01-01`), lte: expiryDateFromISO(`${query.year}-12-31`) } } : {}),
    ...(query.q
      ? {
          OR: [
            { topic: { contains: query.q, mode: "insensitive" } },
            { minutesNumber: { contains: query.q, mode: "insensitive" } },
            { conclusions: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.committeeMeeting.findMany({
      where,
      orderBy: [{ date: "desc" }, { time: "desc" }],
      select: {
        id: true,
        number: true,
        date: true,
        time: true,
        type: true,
        topic: true,
        place: true,
        minutesNumber: true,
        _count: { select: { attendees: true, commitments: true } },
        attendees: { where: { attended: true }, select: { id: true } },
        commitments: { where: { status: { in: ["PENDING", "IN_PROGRESS"] } }, select: { id: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.committeeMeeting.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getMeeting(id: string) {
  const meeting = await db.committeeMeeting.findUnique({
    where: { id },
    include: {
      createdBy: { select: { name: true } },
      attendees: {
        orderBy: [{ person: { lastName: "asc" } }, { person: { firstName: "asc" } }],
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              jobTitle: true,
              memberships: { where: { role: "COMMITTEE" }, select: { code: true, committeeRole: true } },
            },
          },
        },
      },
      commitments: {
        orderBy: { number: "asc" },
        include: { responsible: { select: { id: true, firstName: true, lastName: true } } },
      },
    },
  });
  if (!meeting) throw new NotFoundError("La reunión no existe.");
  return meeting;
}

export async function suggestMinutesNumber(dateISO = today()) {
  const year = Number(dateISO.slice(0, 4));
  const rows = await db.committeeMeeting.findMany({ where: { minutesNumber: { startsWith: `ACTA-${year}-` } }, select: { minutesNumber: true } });
  return nextMinutesNumber(rows.map((r) => r.minutesNumber), year);
}

function meetingData(input: MeetingInput) {
  return {
    date: expiryDateFromISO(input.date),
    time: input.time ?? null,
    type: input.type,
    topic: input.topic,
    place: input.place ?? null,
    minutesNumber: input.minutesNumber ?? null,
    attendeesText: input.attendeesText ?? null,
    agenda: input.agenda ?? null,
    conclusions: input.conclusions ?? null,
  };
}

const duplicateMinutes = () => new ValidationError({ minutesNumber: ["Ya existe una reunión con ese número de acta"] });

export async function createMeeting(input: MeetingInput, ctx: ServiceContext) {
  const data = meetingData(input);
  if (!data.minutesNumber) data.minutesNumber = await suggestMinutesNumber(input.date);
  try {
    return await db.$transaction(async (tx) => {
      const m = await tx.committeeMeeting.create({ data: { ...data, createdById: ctx.user.id }, select: { id: true } });
      // Se convoca de una vez a los integrantes activos del comité.
      const members = await tx.brigadeMember.findMany({
        where: { role: "COMMITTEE", status: "ACTIVE", person: { deletedAt: null, active: true } },
        select: { personId: true },
      });
      if (members.length) await tx.meetingAttendee.createMany({ data: members.map((x) => ({ meetingId: m.id, personId: x.personId })), skipDuplicates: true });
      await audit(auditCtx(ctx), { action: "committee.meeting_create", entityType: "CommitteeMeeting", entityId: m.id, after: { ...data, date: input.date } }, tx);
      return m;
    });
  } catch (e) {
    if (isUnique(e)) throw duplicateMinutes();
    throw e;
  }
}

export async function updateMeeting(input: MeetingInput & { id: string }, ctx: ServiceContext) {
  const current = await getMeeting(input.id);
  const data = meetingData(input);
  const keys = Object.keys(data) as (keyof typeof data)[];
  const before = Object.fromEntries(keys.map((k) => [k, current[k]])) as typeof data;
  const comparable = (d: typeof data) => ({ ...d, date: iso(d.date) });
  const changes = diff(comparable(before), comparable(data));
  if (!changes.changed) return;
  try {
    await db.$transaction(async (tx) => {
      await tx.committeeMeeting.update({ where: { id: input.id }, data });
      await audit(auditCtx(ctx), { action: "committee.meeting_update", entityType: "CommitteeMeeting", entityId: input.id, before: changes.before, after: changes.after }, tx);
    });
  } catch (e) {
    if (isUnique(e)) throw duplicateMinutes();
    throw e;
  }
}

export async function deleteMeeting(id: string, ctx: ServiceContext) {
  const m = await getMeeting(id);
  if (m.commitments.length) throw new DomainError("La reunión tiene compromisos registrados: no se puede eliminar.");
  await db.$transaction(async (tx) => {
    await tx.committeeMeeting.delete({ where: { id } });
    await audit(auditCtx(ctx), { action: "committee.meeting_delete", entityType: "CommitteeMeeting", entityId: id, before: { topic: m.topic, minutesNumber: m.minutesNumber } }, tx);
  });
}

export async function addAttendee(meetingId: string, personId: string, ctx: ServiceContext) {
  const person = await db.person.findFirst({ where: { id: personId, deletedAt: null, active: true }, select: { id: true } });
  if (!person) return 0;
  const exists = await db.meetingAttendee.findUnique({ where: { meetingId_personId: { meetingId, personId } } });
  if (exists) return 0;
  await db.$transaction(async (tx) => {
    await tx.meetingAttendee.create({ data: { meetingId, personId, attended: true } });
    await audit(auditCtx(ctx), { action: "committee.attendee_add", entityType: "CommitteeMeeting", entityId: meetingId, after: { personId } }, tx);
  });
  return 1;
}

/** Guarda la asistencia de todos los convocados de una vez (lista de chequeo). */
export async function saveAttendance(meetingId: string, attendedIds: string[], ctx: ServiceContext) {
  const m = await getMeeting(meetingId);
  const present = new Set(attendedIds);
  await db.$transaction(async (tx) => {
    for (const a of m.attendees) {
      const attended = present.has(a.id);
      if (a.attended !== attended) await tx.meetingAttendee.update({ where: { id: a.id }, data: { attended } });
    }
    await audit(auditCtx(ctx), { action: "committee.attendance", entityType: "CommitteeMeeting", entityId: meetingId, after: { attended: m.attendees.filter((a) => present.has(a.id)).map((a) => a.personId) } }, tx);
  });
  return m.attendees.filter((a) => present.has(a.id)).length;
}

export async function removeAttendee(attendeeId: string, ctx: ServiceContext) {
  const a = await db.meetingAttendee.findUnique({ where: { id: attendeeId } });
  if (!a) throw new NotFoundError("El asistente no existe.");
  await db.$transaction(async (tx) => {
    await tx.meetingAttendee.delete({ where: { id: a.id } });
    await audit(auditCtx(ctx), { action: "committee.attendee_remove", entityType: "CommitteeMeeting", entityId: a.meetingId, after: { personId: a.personId } }, tx);
  });
  return a.meetingId;
}

// ---------------------------------------------------------------------------
// Compromisos
// ---------------------------------------------------------------------------

function commitmentsWhere(query: CommitmentsQuery): Prisma.CommitmentWhereInput {
  const t = expiryDateFromISO(today());
  const status =
    query.status === "OPEN"
      ? { status: { in: ["PENDING", "IN_PROGRESS"] as ("PENDING" | "IN_PROGRESS")[] } }
      : query.status === "OVERDUE"
        ? { status: { in: ["PENDING", "IN_PROGRESS"] as ("PENDING" | "IN_PROGRESS")[] }, dueDate: { lt: t } }
        : query.status
          ? { status: query.status }
          : {};
  return {
    ...status,
    ...(query.q
      ? {
          OR: [
            { description: { contains: query.q, mode: "insensitive" } },
            { responsibleName: { contains: query.q, mode: "insensitive" } },
            { responsible: { firstName: { contains: query.q, mode: "insensitive" } } },
            { responsible: { lastName: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
}

export async function listCommitments(query: CommitmentsQuery) {
  const where = commitmentsWhere(query);
  const [items, total] = await db.$transaction([
    db.commitment.findMany({
      where,
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { number: "asc" }],
      include: {
        responsible: { select: { id: true, firstName: true, lastName: true } },
        meeting: { select: { id: true, minutesNumber: true, date: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.commitment.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function commitmentSummary() {
  const t = expiryDateFromISO(today());
  const [byStatus, overdue] = await Promise.all([
    db.commitment.groupBy({ by: ["status"], _count: { _all: true } }),
    db.commitment.count({ where: { status: { in: ["PENDING", "IN_PROGRESS"] }, dueDate: { lt: t } } }),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const open = count("PENDING") + count("IN_PROGRESS");
  const done = count("DONE");
  return { open, overdue, done, compliance: open + done ? Math.round((done / (open + done)) * 100) : null };
}

export async function getCommitment(id: string) {
  const c = await db.commitment.findUnique({
    where: { id },
    include: {
      responsible: { select: { id: true, firstName: true, lastName: true } },
      meeting: { select: { id: true, minutesNumber: true, topic: true, date: true } },
    },
  });
  if (!c) throw new NotFoundError("El compromiso no existe.");
  return c;
}

async function commitmentData(input: CommitmentInput) {
  if (input.responsibleId) {
    const p = await db.person.findFirst({ where: { id: input.responsibleId, deletedAt: null }, select: { id: true } });
    if (!p) throw new ValidationError({ responsibleId: ["La persona no existe"] });
  }
  if (input.meetingId && !(await db.committeeMeeting.findUnique({ where: { id: input.meetingId }, select: { id: true } }))) {
    throw new ValidationError({ meetingId: ["La reunión no existe"] });
  }
  const n = normalizeCommitment({ status: input.status, progress: input.progress, closedOn: input.closedOn ?? null }, today());
  return {
    description: input.description,
    meetingId: input.meetingId ?? null,
    responsibleId: input.responsibleId ?? null,
    responsibleName: input.responsibleId ? null : (input.responsibleName ?? null),
    dueDate: day(input.dueDate),
    status: n.status,
    progress: n.progress,
    followUp: input.followUp ?? null,
    closedOn: day(n.closedOn),
  };
}

export async function saveCommitment(input: CommitmentInput, ctx: ServiceContext) {
  const data = await commitmentData(input);
  const comparable = (d: typeof data) => ({ ...d, dueDate: iso(d.dueDate), closedOn: iso(d.closedOn) });
  if (!input.id) {
    return db.$transaction(async (tx) => {
      const c = await tx.commitment.create({ data: { ...data, createdById: ctx.user.id }, select: { id: true } });
      await audit(auditCtx(ctx), { action: "committee.commitment_create", entityType: "Commitment", entityId: c.id, after: comparable(data) }, tx);
      return c;
    });
  }
  const current = await getCommitment(input.id);
  const keys = Object.keys(data) as (keyof typeof data)[];
  const before = Object.fromEntries(keys.map((k) => [k, current[k]])) as typeof data;
  const changes = diff(comparable(before), comparable(data));
  if (changes.changed) {
    await db.$transaction(async (tx) => {
      await tx.commitment.update({ where: { id: input.id }, data });
      await audit(auditCtx(ctx), { action: "committee.commitment_update", entityType: "Commitment", entityId: input.id!, before: changes.before, after: changes.after }, tx);
    });
  }
  return { id: input.id };
}

export async function deleteCommitment(id: string, ctx: ServiceContext) {
  const c = await getCommitment(id);
  await db.$transaction(async (tx) => {
    await tx.commitment.delete({ where: { id } });
    await audit(auditCtx(ctx), { action: "committee.commitment_delete", entityType: "Commitment", entityId: id, before: { description: c.description } }, tx);
  });
  return c.meetingId;
}

/** Compromisos de una persona (hoja de vida). */
export function personCommitments(personId: string) {
  return db.commitment.findMany({
    where: { responsibleId: personId },
    orderBy: [{ status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }],
    select: { id: true, number: true, description: true, dueDate: true, status: true, progress: true },
  });
}

// ---------------------------------------------------------------------------
// Acta en PDF
// ---------------------------------------------------------------------------

export async function buildMinutesPdf(meetingId: string, user: CurrentUser) {
  const m = await getMeeting(meetingId);
  const meta = await reportMeta(user);
  const t = today();
  const pdf = await PdfBuilder.create({ ...meta, title: m.minutesNumber ?? `Reunión ${formatNumber(m.number)}` });
  const present = m.attendees.filter((a) => a.attended);

  pdf.heading(`Acta de reunión del comité de emergencias${m.minutesNumber ? ` · ${m.minutesNumber}` : ""}`, m.topic);
  pdf.keyValues([
    ["Fecha", `${formatDate(m.date)}${m.time ? ` ${m.time}` : ""}`],
    ["Tipo", m.type],
    ["Lugar", m.place ?? "—"],
    ["Convocados", String(m.attendees.length)],
    ["Asistentes", String(present.length)],
    ["Quórum", m.attendees.length ? `${Math.round((present.length / m.attendees.length) * 100)} %` : "—"],
  ]);

  if (m.attendees.length) {
    pdf.table({
      heading: "Asistencia",
      columns: [
        { header: "Nombre", width: 34 },
        { header: "Cargo", width: 26 },
        { header: "Rol en el comité", width: 28 },
        { header: "Asistió", width: 10 },
      ],
      rows: m.attendees.map((a) => [
        `${a.person.firstName} ${a.person.lastName}`,
        a.person.jobTitle ?? "—",
        a.person.memberships[0]?.committeeRole ?? "—",
        a.attended ? "Sí" : a.attended === false ? "No" : "—",
      ]),
    });
  }
  if (m.attendeesText) pdf.keyValues([["Otros asistentes / invitados", m.attendeesText]], 1);
  if (m.agenda) pdf.keyValues([["Desarrollo / orden del día", m.agenda]], 1);
  if (m.conclusions) pdf.keyValues([["Conclusiones", m.conclusions]], 1);

  if (m.commitments.length) {
    pdf.table({
      heading: "Compromisos",
      columns: [
        { header: "N.º", width: 8 },
        { header: "Compromiso", width: 44 },
        { header: "Responsable", width: 20 },
        { header: "Fecha límite", width: 12 },
        { header: "Estado", width: 14 },
      ],
      rows: m.commitments.map((c) => [
        formatNumber(c.number, 4),
        c.description,
        c.responsible ? `${c.responsible.firstName} ${c.responsible.lastName}` : (c.responsibleName ?? "—"),
        formatDate(c.dueDate),
        `${COMMITMENT_STATUS_LABELS[c.status]}${isCommitmentOverdue({ status: c.status, dueDate: iso(c.dueDate) }, t) ? " (vencido)" : ""}`,
      ]),
    });
  }

  pdf.signatures(["Presidente(a) del comité", "Secretario(a) del comité"]);
  return { bytes: await pdf.save(), fileName: (m.minutesNumber ?? `reunion-${m.number}`).toLowerCase() };
}

/** Reuniones para elegir como origen de un compromiso (las más recientes primero). */
export async function meetingOptions() {
  const rows = await db.committeeMeeting.findMany({ orderBy: { date: "desc" }, take: 200, select: { id: true, date: true, topic: true, minutesNumber: true } });
  return rows.map((m) => ({ id: m.id, label: `${m.minutesNumber ?? formatDate(m.date)} · ${m.topic}` }));
}
