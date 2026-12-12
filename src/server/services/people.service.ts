import "server-only";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import type { CurrentUser } from "@/server/auth/current-user";
import { NotFoundError, ValidationError } from "@/server/errors";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { SENSITIVE_PERSON_FIELDS, type PeopleQuery, type PersonInput } from "@/lib/validation/people";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";

/**
 * Personas (módulo Brigada): ficha única que comparten Inspecciones, Brigada
 * y Novedades. El documento es único; una persona puede enlazarse a un usuario
 * (como máximo uno) para ingresar al sistema.
 */

const day = (iso: string | undefined) => (iso ? expiryDateFromISO(iso) : null);

/** Oculta los datos sensibles a quien no tiene people.read.sensitive. */
export function canSeeSensitive(user: CurrentUser) {
  return user.permissions.has("people.read.sensitive");
}

export function maskDocument(doc: string) {
  return doc.length <= 4 ? "••••" : `•••• ${doc.slice(-4)}`;
}

export async function listPeople(query: PeopleQuery) {
  const where: Prisma.PersonWhereInput = {
    deletedAt: null,
    ...(query.status === "all" ? {} : { active: query.status === "active" }),
    ...(query.site ? { siteId: query.site } : {}),
    ...(query.process ? { processId: query.process } : {}),
    ...(query.account === "with" ? { userId: { not: null } } : query.account === "without" ? { userId: null } : {}),
    ...(query.q
      ? {
          OR: [
            { firstName: { contains: query.q, mode: "insensitive" } },
            { lastName: { contains: query.q, mode: "insensitive" } },
            { documentNumber: { contains: query.q.replace(/[.\s]/g, ""), mode: "insensitive" } },
            { corporateEmail: { contains: query.q, mode: "insensitive" } },
            { jobTitle: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.person.findMany({
      where,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        documentNumber: true,
        jobTitle: true,
        mobile: true,
        corporateEmail: true,
        active: true,
        site: { select: { name: true } },
        process: { select: { name: true } },
        user: { select: { id: true, email: true, active: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.person.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getPerson(id: string) {
  const person = await db.person.findFirst({
    where: { id, deletedAt: null },
    include: {
      site: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
      user: { select: { id: true, name: true, email: true, active: true } },
      createdBy: { select: { name: true } },
    },
  });
  if (!person) throw new NotFoundError("La persona no existe.");
  return person;
}

/** Usuarios que se pueden enlazar: activos y sin otra persona enlazada (más el actual). */
export async function listLinkableUsers(personId?: string) {
  return db.user.findMany({
    where: {
      deletedAt: null,
      active: true,
      OR: [{ person: null }, ...(personId ? [{ person: { id: personId } }] : [])],
    },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
}

async function validateReferences(input: PersonInput, personId?: string) {
  const errors: Record<string, string[]> = {};
  const [site, process, user, sameDoc] = await Promise.all([
    input.siteId ? db.site.findFirst({ where: { id: input.siteId, deletedAt: null }, select: { id: true } }) : null,
    input.processId ? db.process.findFirst({ where: { id: input.processId, deletedAt: null }, select: { id: true } }) : null,
    input.userId
      ? db.user.findFirst({
          where: { id: input.userId, deletedAt: null },
          select: { id: true, person: { select: { id: true, firstName: true, lastName: true } } },
        })
      : null,
    db.person.findUnique({ where: { documentNumber: input.documentNumber }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  if (input.siteId && !site) errors.siteId = ["Sede inválida"];
  if (input.processId && !process) errors.processId = ["Área inválida"];
  if (input.userId && !user) errors.userId = ["Usuario inválido"];
  if (user?.person && user.person.id !== personId) {
    errors.userId = [`Ese usuario ya está enlazado a ${user.person.firstName} ${user.person.lastName}`];
  }
  if (sameDoc && sameDoc.id !== personId) {
    errors.documentNumber = [`Ya existe una persona con ese documento: ${sameDoc.firstName} ${sameDoc.lastName}`];
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

/** Valores a guardar de la ficha (también los usa la carga masiva). */
export function personData(input: PersonInput) {
  return {
    documentType: (input.documentType ?? null) as string | null,
    documentNumber: input.documentNumber,
    firstName: input.firstName,
    lastName: input.lastName,
    birthDate: day(input.birthDate),
    corporateEmail: input.corporateEmail ?? null,
    personalEmail: input.personalEmail ?? null,
    mobile: input.mobile ?? null,
    extension: input.extension ?? null,
    company: input.company ?? null,
    siteId: input.siteId ?? null,
    processId: input.processId ?? null,
    department: input.department ?? null,
    jobTitle: input.jobTitle ?? null,
    bossName: input.bossName ?? null,
    hireDate: day(input.hireDate),
    contractType: input.contractType ?? null,
    employmentStatus: input.employmentStatus ?? null,
    userId: input.userId ?? null,
    active: input.active,
    notes: input.notes ?? null,
    bloodType: input.bloodType ?? null,
    eps: input.eps ?? null,
    arl: input.arl ?? null,
    emergencyContact: input.emergencyContact ?? null,
    emergencyPhone: input.emergencyPhone ?? null,
    medicalRestrictions: input.medicalRestrictions ?? null,
    shirtSize: input.shirtSize ?? null,
    pantsSize: input.pantsSize ?? null,
    bootSize: input.bootSize ?? null,
    jacketSize: input.jacketSize ?? null,
    vestSize: input.vestSize ?? null,
    helmetSize: input.helmetSize ?? null,
    gloveSize: input.gloveSize ?? null,
  };
}

type PersonRow = Awaited<ReturnType<typeof getPerson>>;

/** Campos editables de la ficha, tal como están guardados. */
export function pickPersonFields(p: Omit<PersonRow, "site" | "process" | "user" | "createdBy">): ReturnType<typeof personData> {
  return {
    documentType: p.documentType,
    documentNumber: p.documentNumber,
    firstName: p.firstName,
    lastName: p.lastName,
    birthDate: p.birthDate,
    corporateEmail: p.corporateEmail,
    personalEmail: p.personalEmail,
    mobile: p.mobile,
    extension: p.extension,
    company: p.company,
    siteId: p.siteId,
    processId: p.processId,
    department: p.department,
    jobTitle: p.jobTitle,
    bossName: p.bossName,
    hireDate: p.hireDate,
    contractType: p.contractType,
    employmentStatus: p.employmentStatus,
    userId: p.userId,
    active: p.active,
    notes: p.notes,
    bloodType: p.bloodType,
    eps: p.eps,
    arl: p.arl,
    emergencyContact: p.emergencyContact,
    emergencyPhone: p.emergencyPhone,
    medicalRestrictions: p.medicalRestrictions,
    shirtSize: p.shirtSize,
    pantsSize: p.pantsSize,
    bootSize: p.bootSize,
    jacketSize: p.jacketSize,
    vestSize: p.vestSize,
    helmetSize: p.helmetSize,
    gloveSize: p.gloveSize,
  };
}

/** Valores comparables (fechas como día) para el diff de auditoría. */
export function comparablePerson(d: ReturnType<typeof personData>) {
  return {
    ...d,
    birthDate: d.birthDate ? expiryISO(d.birthDate) : null,
    hireDate: d.hireDate ? expiryISO(d.hireDate) : null,
  };
}

export async function createPerson(input: PersonInput, ctx: ServiceContext) {
  await validateReferences(input);
  const values = personData(input);
  return db.$transaction(async (tx) => {
    const person = await tx.person.create({ data: { ...values, createdById: ctx.user.id }, select: { id: true } });
    await audit(auditCtx(ctx), { action: "person.create", entityType: "Person", entityId: person.id, after: comparablePerson(values) }, tx);
    return person;
  });
}

export async function updatePerson(input: PersonInput & { id: string }, ctx: ServiceContext) {
  const current = await getPerson(input.id);
  // Sin permiso de datos sensibles, esos campos no llegan del formulario: se conservan.
  if (!canSeeSensitive(ctx.user)) {
    const kept = pickPersonFields(current);
    for (const key of SENSITIVE_PERSON_FIELDS) {
      (input as Record<string, unknown>)[key] =
        key === "birthDate" ? (kept.birthDate ? expiryISO(kept.birthDate) : undefined) : (kept[key] ?? undefined);
    }
  }
  // Tallas que ya no se piden en el formulario (la dotación es camisa, pantalón y zapatos): se conservan.
  for (const key of ["jacketSize", "vestSize", "helmetSize", "gloveSize"] as const) {
    if (input[key] === undefined) input[key] = current[key] ?? undefined;
  }
  await validateReferences(input, input.id);
  const values = personData(input);
  const before = comparablePerson({
    ...pickPersonFields(current),
  });
  const changes = diff(before, comparablePerson(values));
  if (!changes.changed) return;
  await db.$transaction(async (tx) => {
    await tx.person.update({ where: { id: input.id }, data: values });
    await audit(
      auditCtx(ctx),
      { action: "person.update", entityType: "Person", entityId: input.id, before: changes.before, after: changes.after },
      tx,
    );
  });
}
