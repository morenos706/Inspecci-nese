import "server-only";
import { notifyMemberStatus, notifyMemberWelcome } from "@/server/services/brigade-alerts.service";
import { db } from "@/server/db";
import { Prisma, type BrigadeRole, type MemberStatus } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import { DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { env } from "@/lib/env";
import { BRIGADE_ROLE_INFO, nextMemberCode } from "@/lib/brigade";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { todayISO } from "@/lib/utils";
import type { MemberInput, MembersQuery } from "@/lib/validation/brigade";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";

/**
 * Integrantes de la brigada: una persona puede ser brigadista, coordinador de
 * evacuación y/o integrante del comité (un registro por rol, con su código).
 */

const day = (iso: string | undefined) => (iso ? expiryDateFromISO(iso) : null);

export async function listMembers(role: BrigadeRole, query: MembersQuery) {
  const where: Prisma.BrigadeMemberWhereInput = {
    role,
    person: { deletedAt: null, ...(query.site ? { siteId: query.site } : {}) },
    ...(query.status === "all" ? {} : { status: query.status as MemberStatus }),
    ...(query.type
      ? role === "COMMITTEE"
        ? { committeeRole: query.type }
        : role === "BRIGADIER"
          ? { brigadeType: query.type }
          : { building: query.type }
      : {}),
    ...(query.training ? { trainingStatus: query.training } : {}),
    ...(query.q
      ? {
          OR: [
            { code: { contains: query.q, mode: "insensitive" } },
            { person: { firstName: { contains: query.q, mode: "insensitive" } } },
            { person: { lastName: { contains: query.q, mode: "insensitive" } } },
            { person: { documentNumber: { contains: query.q.replace(/[.\s]/g, ""), mode: "insensitive" } } },
            { assignedArea: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.brigadeMember.findMany({
      where,
      orderBy: [{ person: { lastName: "asc" } }, { person: { firstName: "asc" } }],
      select: {
        id: true,
        code: true,
        status: true,
        brigadeType: true,
        trainingLevel: true,
        trainingStatus: true,
        assignedArea: true,
        building: true,
        floor: true,
        committeeRole: true,
        person: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
            jobTitle: true,
            site: { select: { name: true } },
            process: { select: { name: true } },
          },
        },
      },
      ...paginationArgs(query.page),
    }),
    db.brigadeMember.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

/** Valores distintos para filtros (tipo de brigada, rol del comité, edificio). */
export async function memberFilterValues(role: BrigadeRole) {
  const field = role === "COMMITTEE" ? "committeeRole" : role === "BRIGADIER" ? "brigadeType" : "building";
  const rows = await db.brigadeMember.findMany({
    where: { role, [field]: { not: null } },
    distinct: [field],
    select: { [field]: true },
    orderBy: { [field]: "asc" },
  });
  return rows.map((r) => (r as unknown as Record<string, string | null>)[field]).filter((v): v is string => Boolean(v));
}

export async function getMember(id: string) {
  const member = await db.brigadeMember.findUnique({
    where: { id },
    include: {
      person: { select: { id: true, firstName: true, lastName: true, deletedAt: true } },
      substitute: { select: { id: true, code: true, person: { select: { firstName: true, lastName: true } } } },
    },
  });
  if (!member || member.person.deletedAt) throw new NotFoundError("El integrante no existe.");
  return member;
}

/** Roles de la persona en la brigada (para su hoja de vida). */
export async function memberships(personId: string) {
  return db.brigadeMember.findMany({
    where: { personId },
    orderBy: { role: "asc" },
    include: { substitute: { select: { code: true, person: { select: { firstName: true, lastName: true } } } } },
  });
}

/** Coordinadores que pueden ser suplentes (activos, distintos del actual). */
export async function substituteOptions(excludeId?: string) {
  return db.brigadeMember.findMany({
    where: { role: "EVAC_COORDINATOR", status: "ACTIVE", ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, code: true, person: { select: { firstName: true, lastName: true } } },
    orderBy: [{ person: { lastName: "asc" } }],
  });
}

function data(input: MemberInput, today: string) {
  const role = input.role;
  return {
    status: input.status,
    statusDate: day(input.statusDate) ?? (input.status !== "ACTIVE" ? expiryDateFromISO(today) : null),
    statusReason: input.status === "ACTIVE" ? null : (input.statusReason ?? null),
    joinedAt: day(input.joinedAt),
    notes: input.notes ?? null,
    brigadeType: role === "BRIGADIER" ? (input.brigadeType ?? null) : null,
    specialty: role === "BRIGADIER" ? (input.specialty ?? null) : null,
    trainingLevel: role === "BRIGADIER" ? (input.trainingLevel ?? null) : null,
    assignedArea: role === "EVAC_COORDINATOR" ? (input.assignedArea ?? null) : null,
    responsibilityZone: role === "EVAC_COORDINATOR" ? (input.responsibilityZone ?? null) : null,
    building: role === "EVAC_COORDINATOR" ? (input.building ?? null) : null,
    floor: role === "EVAC_COORDINATOR" ? (input.floor ?? null) : null,
    meetingPoint: role === "EVAC_COORDINATOR" ? (input.meetingPoint ?? null) : null,
    evacuationRoute: role === "EVAC_COORDINATOR" ? (input.evacuationRoute ?? null) : null,
    peopleInCharge: role === "EVAC_COORDINATOR" ? (input.peopleInCharge ?? null) : null,
    substituteId: role === "EVAC_COORDINATOR" ? (input.substituteId ?? null) : null,
    substituteName: role === "EVAC_COORDINATOR" ? (input.substituteName ?? null) : null,
    committeeRole: role === "COMMITTEE" ? (input.committeeRole ?? null) : null,
    responsibilities: role === "COMMITTEE" ? (input.responsibilities ?? null) : null,
  };
}

const comparable = (d: ReturnType<typeof data>) => ({
  ...d,
  statusDate: d.statusDate ? expiryISO(d.statusDate) : null,
  joinedAt: d.joinedAt ? expiryISO(d.joinedAt) : null,
});

async function assertSubstitute(input: MemberInput) {
  if (!input.substituteId) return;
  const sub = await db.brigadeMember.findUnique({ where: { id: input.substituteId }, select: { role: true } });
  if (!sub || sub.role !== "EVAC_COORDINATOR") throw new ValidationError({ substituteId: ["El suplente debe ser un coordinador de evacuación"] });
}

export async function createMember(input: MemberInput, ctx: ServiceContext) {
  const person = await db.person.findFirst({ where: { id: input.personId, deletedAt: null }, select: { id: true, active: true } });
  if (!person) throw new ValidationError({ personId: ["Selecciona una persona registrada"] });
  if (!person.active) throw new DomainError("La persona está inactiva: actívala en su ficha antes de vincularla.");
  const existing = await db.brigadeMember.findUnique({ where: { personId_role: { personId: input.personId, role: input.role } } });
  if (existing) throw new DomainError(`La persona ya está registrada como ${BRIGADE_ROLE_INFO[input.role].label.toLowerCase()} (${existing.code}).`);
  await assertSubstitute(input);
  const values = data(input, todayISO(new Date(), env.APP_TIMEZONE));
  const prefix = BRIGADE_ROLE_INFO[input.role].prefix;

  // El consecutivo se calcula dentro de la transacción; ante un choque concurrente se reintenta.
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const codes = await tx.brigadeMember.findMany({ where: { code: { startsWith: `${prefix}-` } }, select: { code: true } });
        const code = nextMemberCode(prefix, codes.map((c) => c.code));
        const member = await tx.brigadeMember.create({
          data: { ...values, personId: input.personId, role: input.role, code },
          select: { id: true, code: true },
        });
        await audit(
          auditCtx(ctx),
          { action: "brigade.member_create", entityType: "BrigadeMember", entityId: member.id, after: { ...comparable(values), code, role: input.role, personId: input.personId } },
          tx,
        );
        await notifyMemberWelcome({ id: member.id, code, role: input.role, personId: input.personId }, ctx.user.id, tx);
        return member;
      });
    } catch (error) {
      const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (conflict && attempt < 4) continue;
      throw error;
    }
  }
}

export async function updateMember(input: MemberInput & { id: string }, ctx: ServiceContext) {
  const current = await getMember(input.id);
  if (current.role !== input.role || current.personId !== input.personId) throw new DomainError("No se puede cambiar la persona ni el rol del integrante.");
  await assertSubstitute(input);
  const values = data(input, todayISO(new Date(), env.APP_TIMEZONE));
  // Si el estado no cambia, se conserva su fecha original.
  if (current.status === input.status && !input.statusDate) values.statusDate = current.statusDate;
  const before = comparable({
    status: current.status,
    statusDate: current.statusDate,
    statusReason: current.statusReason,
    joinedAt: current.joinedAt,
    notes: current.notes,
    brigadeType: current.brigadeType,
    specialty: current.specialty,
    trainingLevel: current.trainingLevel,
    assignedArea: current.assignedArea,
    responsibilityZone: current.responsibilityZone,
    building: current.building,
    floor: current.floor,
    meetingPoint: current.meetingPoint,
    evacuationRoute: current.evacuationRoute,
    peopleInCharge: current.peopleInCharge,
    substituteId: current.substituteId,
    substituteName: current.substituteName,
    committeeRole: current.committeeRole,
    responsibilities: current.responsibilities,
  });
  const changes = diff(before, comparable(values));
  if (!changes.changed) return;
  await db.$transaction(async (tx) => {
    await tx.brigadeMember.update({ where: { id: input.id }, data: values });
    await audit(
      auditCtx(ctx),
      { action: "brigade.member_update", entityType: "BrigadeMember", entityId: input.id, before: changes.before, after: changes.after },
      tx,
    );
    if (current.status !== values.status) {
      await notifyMemberStatus(current, current.status, values.status, values.statusReason, ctx.user.id, tx);
    }
  });
}

/** Búsqueda de personas activas para vincular (selector). */
export async function searchPeople(q: string, take = 15) {
  const term = q.trim();
  if (term.length < 2) return [];
  return db.person.findMany({
    where: {
      deletedAt: null,
      active: true,
      OR: [
        { firstName: { contains: term, mode: "insensitive" } },
        { lastName: { contains: term, mode: "insensitive" } },
        { documentNumber: { contains: term.replace(/[.\s]/g, ""), mode: "insensitive" } },
        { corporateEmail: { contains: term, mode: "insensitive" } },
      ],
    },
    select: { id: true, firstName: true, lastName: true, jobTitle: true, site: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take,
  });
}
