import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { audit, diff } from "@/server/audit";
import type { CurrentUser } from "@/server/auth/current-user";
import { AuthorizationError, DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { storage } from "@/server/storage";
import type { IncidentSignatureType, Prisma } from "@/generated/prisma/client";
import {
  canEditIncident,
  canSign,
  incidentCode,
  INCIDENT_STATUS_LABELS,
  SIGNATURE_INFO,
  SIGNATURE_TYPES,
  signatureValidity,
  signedContent,
  verificationCode,
  type SignatureValidity,
} from "@/lib/incidents";
import { PRIORITY_LABELS } from "@/lib/labels";
import { localDateTimeInput, todayISO, zonedDateTime, zonedDayBoundary } from "@/lib/utils";
import type { CategoryInput, IncidentInput, IncidentsQuery, SignatureInput } from "@/lib/validation/incidents";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { notify } from "@/server/services/notifications.service";
import { paginated, paginationArgs } from "@/server/services/pagination";

// ---------------------------------------------------------------------------
// Acceso
// ---------------------------------------------------------------------------

export const canManageIncidents = (user: CurrentUser) => user.permissions.has("incidents.manage");
const canReadAll = (user: CurrentUser) => user.permissions.has("incidents.read") || canManageIncidents(user);

/** Quien solo registra ve las novedades que creó o que tiene asignadas. */
function scopeWhere(user: CurrentUser): Prisma.IncidentWhereInput {
  if (canReadAll(user)) return {};
  if (!user.permissions.has("incidents.create")) throw new AuthorizationError();
  return { OR: [{ createdById: user.id }, { responsibleId: user.id }] };
}

const actor = (user: CurrentUser) => ({ id: user.id, canManage: canManageIncidents(user) });

// ---------------------------------------------------------------------------
// Sellos de las firmas
// ---------------------------------------------------------------------------

function signatureKey(): Buffer {
  const secret = env.SIGNATURE_SECRET || `incident-signature:${env.AUTH_SECRET}`;
  return createHash("sha256").update(secret).digest();
}

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

type IncidentContent = Parameters<typeof signedContent>[0];
export const contentHash = (n: IncidentContent) => sha256(signedContent(n));

interface SealFields {
  incidentId: string;
  userId: string;
  type: string;
  contentHash: string;
  signerName: string;
  strokeSha: string | null;
  signedAt: Date;
  ip: string | null;
  userAgent: string | null;
  latitude: string | null;
  longitude: string | null;
  accuracyM: number | null;
  locationStatus: string;
}

/** Coordenada con 6 decimales fijos: la BD (Decimal) devuelve "6.2442" para lo que se selló como "6.244200". */
const coord = (v: string | null) => (v === null ? "" : Number(v).toFixed(6));

function computeSeal(f: SealFields): string {
  const payload = JSON.stringify([
    f.incidentId,
    f.userId,
    f.type,
    f.contentHash,
    f.signerName,
    f.strokeSha ?? "",
    f.signedAt.toISOString(),
    f.ip ?? "",
    f.userAgent ?? "",
    coord(f.latitude),
    coord(f.longitude),
    f.accuracyM ?? "",
    f.locationStatus,
  ]);
  return createHmac("sha256", signatureKey()).update(payload).digest("hex");
}

function sameHex(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

async function readStroke(key: string): Promise<Uint8Array | null> {
  const object = await storage()
    .get(key)
    .catch(() => null);
  if (!object) return null;
  return new Uint8Array(await new Response(object.body).arrayBuffer());
}

type SignatureRow = Prisma.IncidentSignatureGetPayload<{ include: { user: { select: { name: true } } } }>;

/** Firmas de la novedad (más reciente primero) con su validez. */
async function evaluatedSignatures(incident: IncidentContent, rows: SignatureRow[]) {
  const current = contentHash(incident);
  return Promise.all(
    rows.map(async (s) => {
      const sealOk = sameHex(
        computeSeal({
          incidentId: s.incidentId,
          userId: s.userId,
          type: s.type,
          contentHash: s.contentHash,
          signerName: s.signerName,
          strokeSha: s.strokeSha,
          signedAt: s.signedAt,
          ip: s.ip,
          userAgent: s.userAgent,
          latitude: s.latitude?.toString() ?? null,
          longitude: s.longitude?.toString() ?? null,
          accuracyM: s.accuracyM,
          locationStatus: s.locationStatus,
        }),
        s.seal,
      );
      let strokeOk = true;
      if (s.strokeKey) {
        const bytes = await readStroke(s.strokeKey);
        strokeOk = Boolean(bytes) && sha256(bytes!) === s.strokeSha;
      }
      const validity: SignatureValidity = signatureValidity({ legacy: s.legacy, sealOk, strokeOk, contentHash: s.contentHash }, current);
      return { ...s, validity, code: verificationCode(s.seal) };
    }),
  );
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

function listWhere(query: IncidentsQuery, user: CurrentUser): Prisma.IncidentWhereInput {
  const status =
    query.status === "VOIDED"
      ? { voided: true }
      : query.status === "OPEN"
        ? { voided: false, status: { in: ["PENDING" as const, "IN_PROGRESS" as const] } }
        : query.status
          ? { voided: false, status: query.status }
          : { voided: false };
  const term = query.q?.trim();
  const number = term?.match(/^(?:nov-?)?0*(\d{1,9})$/i)?.[1];
  return {
    AND: [
      scopeWhere(user),
      status,
      query.priority ? { priority: query.priority } : {},
      query.category ? { categoryId: query.category } : {},
      query.process ? { processId: query.process } : {},
      query.site ? { siteId: query.site } : {},
      query.mine ? { OR: [{ createdById: user.id }, { responsibleId: user.id }] } : {},
      query.from ? { occurredAt: { gte: zonedDayBoundary(query.from, "start", env.APP_TIMEZONE) } } : {},
      query.to ? { occurredAt: { lte: zonedDayBoundary(query.to, "end", env.APP_TIMEZONE) } } : {},
      term
        ? {
            OR: [
              ...(number ? [{ number: Number(number) }] : []),
              { description: { contains: term, mode: "insensitive" as const } },
              { actionsTaken: { contains: term, mode: "insensitive" as const } },
              { responsible: { name: { contains: term, mode: "insensitive" as const } } },
            ],
          }
        : {},
    ],
  };
}

export async function listIncidents(query: IncidentsQuery, user: CurrentUser) {
  const where = listWhere(query, user);
  const [items, total] = await Promise.all([
    db.incident.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { number: "desc" }],
      ...paginationArgs(query.page),
      include: {
        category: { select: { name: true } },
        process: { select: { name: true } },
        site: { select: { name: true } },
        responsible: { select: { name: true } },
        signatures: { select: { type: true }, orderBy: { signedAt: "desc" } },
      },
    }),
    db.incident.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

/** Todas las novedades del filtro (para exportar), hasta 5000. */
export function exportIncidents(query: IncidentsQuery, user: CurrentUser) {
  return db.incident.findMany({
    where: listWhere(query, user),
    orderBy: [{ occurredAt: "desc" }, { number: "desc" }],
    take: 5000,
    include: {
      category: { select: { name: true } },
      process: { select: { name: true } },
      site: { select: { name: true } },
      responsible: { select: { name: true } },
      createdBy: { select: { name: true } },
      signatures: { select: { type: true, signerName: true, signedAt: true }, orderBy: { signedAt: "desc" } },
    },
  });
}

/** Cifras del encabezado del listado (respetan el alcance del usuario). */
export async function incidentSummary(user: CurrentUser) {
  const scope = scopeWhere(user);
  const monthStart = zonedDayBoundary(`${todayISO(new Date(), env.APP_TIMEZONE).slice(0, 7)}-01`, "start", env.APP_TIMEZONE);
  const open = { voided: false, status: { in: ["PENDING" as const, "IN_PROGRESS" as const] } };
  const [openCount, critical, monthCount, toApprove] = await Promise.all([
    db.incident.count({ where: { AND: [scope, open] } }),
    db.incident.count({ where: { AND: [scope, open, { priority: { in: ["HIGH", "CRITICAL"] } }] } }),
    db.incident.count({ where: { AND: [scope, { voided: false, occurredAt: { gte: monthStart } }] } }),
    db.incident.count({
      where: {
        AND: [scope, { voided: false, status: "SOLVED", signatures: { some: { type: "CLOSURE" } } }, { signatures: { none: { type: "APPROVAL" } } }],
      },
    }),
  ]);
  return { open: openCount, critical, month: monthCount, toApprove };
}

export async function getIncident(id: string, user: CurrentUser) {
  const incident = await db.incident.findFirst({
    where: { AND: [{ id }, scopeWhere(user)] },
    include: {
      category: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
      site: { select: { id: true, name: true } },
      responsible: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
      updatedBy: { select: { name: true } },
      signatures: { include: { user: { select: { name: true } } }, orderBy: [{ signedAt: "desc" }, { id: "desc" }] },
    },
  });
  if (!incident) throw new NotFoundError("La novedad no existe o no tienes acceso a ella.");
  const signatures = await evaluatedSignatures(incident, incident.signatures);
  const me = actor(user);
  const signState = SIGNATURE_TYPES.map((type) => {
    const latest = signatures.find((s) => s.type === type) ?? null;
    const check = canSign(type, incident, me, signatures);
    return { type, latest, canSign: check.ok, reason: check.ok ? null : check.reason };
  });
  return { ...incident, signatures, signState, canEdit: canEditIncident(incident, me), canManage: me.canManage };
}

/** Historial de cambios (auditoría) de la novedad. */
export async function incidentHistory(id: string) {
  return db.auditLog.findMany({
    where: { entityType: "Incident", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, action: true, before: true, after: true, createdAt: true, ipAddress: true, user: { select: { name: true } } },
  });
}

export async function incidentFormOptions(current?: { categoryId: string; processId: string; responsibleId: string; siteId: string | null }) {
  const [categories, processes, sites, users] = await Promise.all([
    db.incidentCategory.findMany({
      where: { OR: [{ active: true }, ...(current ? [{ id: current.categoryId }] : [])] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.process.findMany({
      where: { OR: [{ deletedAt: null, active: true }, ...(current ? [{ id: current.processId }] : [])] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.site.findMany({
      where: { OR: [{ deletedAt: null, active: true }, ...(current?.siteId ? [{ id: current.siteId }] : [])] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({
      where: { OR: [{ deletedAt: null, active: true }, ...(current ? [{ id: current.responsibleId }] : [])] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { categories, processes, sites, users };
}

// ---------------------------------------------------------------------------
// Registro y edición
// ---------------------------------------------------------------------------

function occurredAtFrom(input: IncidentInput): Date {
  const at = zonedDateTime(input.occurredAt, env.APP_TIMEZONE);
  if (Number.isNaN(at.getTime())) throw new ValidationError({ occurredAt: ["Ingresa una fecha y hora válidas"] });
  if (at.getTime() > Date.now() + 10 * 60_000) throw new ValidationError({ occurredAt: ["La fecha y hora no puede ser futura"] });
  if (at.getUTCFullYear() < 2000) throw new ValidationError({ occurredAt: ["La fecha es demasiado antigua"] });
  return at;
}

/** Catálogos activos (o el valor que ya tenía la novedad). */
async function validateReferences(input: IncidentInput, current?: { categoryId: string; processId: string; responsibleId: string; siteId: string | null }) {
  const errors: Record<string, string[]> = {};
  const [category, process, site, responsible] = await Promise.all([
    db.incidentCategory.findFirst({ where: { id: input.categoryId, OR: [{ active: true }, { id: current?.categoryId ?? "" }] }, select: { id: true } }),
    db.process.findFirst({ where: { id: input.processId, OR: [{ deletedAt: null, active: true }, { id: current?.processId ?? "" }] }, select: { id: true } }),
    input.siteId
      ? db.site.findFirst({ where: { id: input.siteId, OR: [{ deletedAt: null }, { id: current?.siteId ?? "" }] }, select: { id: true } })
      : null,
    db.user.findFirst({
      where: { id: input.responsibleId, OR: [{ deletedAt: null, active: true }, { id: current?.responsibleId ?? "" }] },
      select: { id: true },
    }),
  ]);
  if (!category) errors.categoryId = ["Selecciona un tipo de novedad válido"];
  if (!process) errors.processId = ["Selecciona un proceso / área válido"];
  if (input.siteId && !site) errors.siteId = ["Selecciona una sede válida"];
  if (!responsible) errors.responsibleId = ["Selecciona un responsable válido"];
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

function values(input: IncidentInput, occurredAt: Date) {
  return {
    occurredAt,
    siteId: input.siteId ?? null,
    processId: input.processId,
    categoryId: input.categoryId,
    description: input.description,
    priority: input.priority,
    responsibleId: input.responsibleId,
    status: input.status,
    actionsTaken: input.actionsTaken ?? null,
    observations: input.observations ?? null,
  };
}
const comparable = (v: ReturnType<typeof values>) => ({ ...v, occurredAt: v.occurredAt.toISOString() });

export async function createIncident(input: IncidentInput, ctx: ServiceContext) {
  if (!ctx.user.permissions.has("incidents.create") && !canManageIncidents(ctx.user)) throw new AuthorizationError();
  const occurredAt = occurredAtFrom(input);
  await validateReferences(input);
  const data = values(input, occurredAt);
  return db.$transaction(async (tx) => {
    const incident = await tx.incident.create({ data: { ...data, createdById: ctx.user.id }, select: { id: true, number: true } });
    await audit(auditCtx(ctx), { action: "incident.create", entityType: "Incident", entityId: incident.id, after: comparable(data) }, tx);
    const code = incidentCode(incident.number);
    await notify(
      {
        userIds: [data.responsibleId],
        excludeUserId: ctx.user.id,
        type: data.priority === "CRITICAL" ? "incident.critical" : "incident.assigned",
        title: `${data.priority === "CRITICAL" ? "Novedad crítica" : "Novedad asignada"}: ${code}`,
        body: `${ctx.user.name} te asignó la novedad ${code} (prioridad ${PRIORITY_LABELS[data.priority].toLowerCase()}).\n${data.description.slice(0, 300)}`,
        link: `/incidents/${incident.id}`,
        dedupeKey: `incident.assigned:${incident.id}:${data.responsibleId}`,
      },
      tx,
    );
    return { ...incident, code };
  });
}

export async function updateIncident(input: IncidentInput & { id: string }, ctx: ServiceContext) {
  const current = await db.incident.findUnique({ where: { id: input.id } });
  if (!current) throw new NotFoundError("La novedad no existe.");
  if (!canEditIncident(current, actor(ctx.user))) throw new AuthorizationError("No tienes autorización para editar esta novedad.");
  const occurredAt = occurredAtFrom(input);
  await validateReferences(input, current);
  const data = values(input, occurredAt);
  const changes = diff(comparable({ ...current }), comparable(data));
  if (!changes.changed) return { code: incidentCode(current.number) };
  const code = incidentCode(current.number);
  await db.$transaction(async (tx) => {
    await tx.incident.update({ where: { id: input.id }, data: { ...data, updatedById: ctx.user.id } });
    await audit(auditCtx(ctx), { action: "incident.update", entityType: "Incident", entityId: input.id, before: changes.before, after: changes.after }, tx);
    if (data.responsibleId !== current.responsibleId) {
      await notify(
        {
          userIds: [data.responsibleId],
          excludeUserId: ctx.user.id,
          type: "incident.assigned",
          title: `Novedad asignada: ${code}`,
          body: `${ctx.user.name} te asignó la novedad ${code}.\n${data.description.slice(0, 300)}`,
          link: `/incidents/${input.id}`,
          dedupeKey: `incident.assigned:${input.id}:${data.responsibleId}`,
        },
        tx,
      );
    }
    if (data.status === "SOLVED" && current.status !== "SOLVED") {
      await notify(
        {
          userIds: [data.responsibleId, current.createdById],
          excludeUserId: ctx.user.id,
          type: "incident.solved",
          title: `Novedad solucionada: ${code}`,
          body: `${ctx.user.name} marcó la novedad ${code} como solucionada. El responsable debe firmar el cierre.`,
          link: `/incidents/${input.id}`,
        },
        tx,
      );
    }
  });
  return { code };
}

export async function voidIncident(id: string, reason: string, ctx: ServiceContext) {
  if (!canManageIncidents(ctx.user)) throw new AuthorizationError();
  const current = await db.incident.findUnique({ where: { id }, select: { voided: true, number: true } });
  if (!current) throw new NotFoundError("La novedad no existe.");
  if (current.voided) throw new DomainError("La novedad ya está anulada.");
  await db.$transaction(async (tx) => {
    await tx.incident.update({ where: { id }, data: { voided: true, voidReason: reason, updatedById: ctx.user.id } });
    await audit(auditCtx(ctx), { action: "incident.void", entityType: "Incident", entityId: id, after: { voided: true, voidReason: reason } }, tx);
  });
  return { code: incidentCode(current.number) };
}

export async function restoreIncident(id: string, ctx: ServiceContext) {
  if (!canManageIncidents(ctx.user)) throw new AuthorizationError();
  const current = await db.incident.findUnique({ where: { id }, select: { voided: true, number: true, voidReason: true } });
  if (!current) throw new NotFoundError("La novedad no existe.");
  if (!current.voided) throw new DomainError("La novedad no está anulada.");
  await db.$transaction(async (tx) => {
    await tx.incident.update({ where: { id }, data: { voided: false, voidReason: null, updatedById: ctx.user.id } });
    await audit(
      auditCtx(ctx),
      { action: "incident.restore", entityType: "Incident", entityId: id, before: { voided: true, voidReason: current.voidReason }, after: { voided: false } },
      tx,
    );
  });
  return { code: incidentCode(current.number) };
}

// ---------------------------------------------------------------------------
// Firma a mano
// ---------------------------------------------------------------------------

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

export async function signIncident(input: SignatureInput, ctx: ServiceContext) {
  const bytes = new Uint8Array(Buffer.from(input.stroke.slice(input.stroke.indexOf(",") + 1), "base64"));
  if (bytes.length < 200 || PNG_MAGIC.some((b, i) => bytes[i] !== b)) throw new ValidationError({ stroke: ["Dibuja la firma en el recuadro"] });
  const located = input.locationStatus === "OBTAINED" && input.latitude !== undefined && input.longitude !== undefined;
  const locationStatus = located ? "OBTAINED" : input.locationStatus === "OBTAINED" ? "UNAVAILABLE" : input.locationStatus;
  if (!located && env.SIGNATURE_REQUIRE_LOCATION) {
    throw new DomainError("Para firmar es obligatorio compartir la ubicación. Permite el acceso a la ubicación en el navegador e intenta de nuevo.");
  }

  // Comprobación previa (sin bloqueo) para no subir la imagen si no puede firmar.
  await assertCanSign(input.incidentId, input.type, ctx.user);
  const now = new Date();
  const strokeKey = `signatures/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.png`;
  await storage().put(strokeKey, bytes, "image/png");

  try {
    return await db.$transaction(async (tx) => {
      // Bloqueo de la fila: dos firmas simultáneas del mismo tipo no pueden pasar ambas.
      await tx.$queryRaw`SELECT id FROM incidents WHERE id = ${input.incidentId} FOR UPDATE`;
      const incident = await tx.incident.findUniqueOrThrow({
        where: { id: input.incidentId },
        include: { signatures: { include: { user: { select: { name: true } } }, orderBy: [{ signedAt: "desc" }, { id: "desc" }] } },
      });
      const evaluated = await evaluatedSignatures(incident, incident.signatures);
      const check = canSign(input.type, incident, actor(ctx.user), evaluated);
      if (!check.ok) throw new AuthorizationError(check.reason);

      const fields: SealFields = {
        incidentId: incident.id,
        userId: ctx.user.id,
        type: input.type,
        contentHash: contentHash(incident),
        signerName: ctx.user.name,
        strokeSha: sha256(bytes),
        signedAt: new Date(),
        ip: ctx.meta.ipAddress,
        userAgent: ctx.meta.userAgent?.slice(0, 255) ?? null,
        latitude: located ? input.latitude!.toFixed(6) : null,
        longitude: located ? input.longitude!.toFixed(6) : null,
        accuracyM: located && input.accuracy !== undefined ? Math.round(input.accuracy) : null,
        locationStatus,
      };
      const seal = computeSeal(fields);
      const signature = await tx.incidentSignature.create({
        data: { ...fields, type: input.type, strokeKey, seal, locationStatus: fields.locationStatus as "OBTAINED" | "DENIED" | "UNAVAILABLE" },
        select: { id: true },
      });
      const title = SIGNATURE_INFO[input.type].title;
      await audit(
        auditCtx(ctx),
        {
          action: "incident.sign",
          entityType: "Incident",
          entityId: incident.id,
          after: { signature: title, signer: fields.signerName, code: verificationCode(seal), location: fields.locationStatus, signatureId: signature.id },
        },
        tx,
      );
      const code = incidentCode(incident.number);
      if (input.type === "CLOSURE") {
        const managers = await tx.user.findMany({
          where: {
            active: true,
            deletedAt: null,
            roles: { some: { role: { active: true, permissions: { some: { permission: { code: "incidents.manage" } } } } } },
          },
          select: { id: true },
        });
        await notify(
          {
            userIds: managers.map((m) => m.id),
            excludeUserId: ctx.user.id,
            type: "incident.closure_signed",
            title: `Novedad ${code} lista para aprobar`,
            body: `${ctx.user.name} firmó el cierre de la novedad ${code}. Falta la firma de aprobación de la coordinación.`,
            link: `/incidents/${incident.id}`,
            dedupeKey: `incident.closure_signed:${signature.id}`,
          },
          tx,
        );
      }
      if (input.type === "APPROVAL") {
        await notify(
          {
            userIds: [incident.createdById, incident.responsibleId],
            excludeUserId: ctx.user.id,
            type: "incident.approved",
            title: `Novedad ${code} aprobada`,
            body: `${ctx.user.name} aprobó con su firma la novedad ${code}.`,
            link: `/incidents/${incident.id}`,
          },
          tx,
        );
      }
      return { title, code: verificationCode(seal) };
    });
  } catch (error) {
    await storage()
      .delete(strokeKey)
      .catch(() => undefined);
    throw error;
  }
}

async function assertCanSign(incidentId: string, type: IncidentSignatureType, user: CurrentUser) {
  const incident = await db.incident.findFirst({
    where: { AND: [{ id: incidentId }, scopeWhere(user)] },
    include: { signatures: { include: { user: { select: { name: true } } }, orderBy: [{ signedAt: "desc" }, { id: "desc" }] } },
  });
  if (!incident) throw new NotFoundError("La novedad no existe o no tienes acceso a ella.");
  const check = canSign(type, incident, actor(user), await evaluatedSignatures(incident, incident.signatures));
  if (!check.ok) throw new AuthorizationError(check.reason);
}

/** Imagen del trazo de una firma (solo para quien puede ver la novedad). */
export async function signatureImage(signatureId: string, user: CurrentUser) {
  const s = await db.incidentSignature.findUnique({ where: { id: signatureId }, select: { strokeKey: true, incidentId: true } });
  if (!s?.strokeKey) throw new NotFoundError("La firma no existe.");
  const visible = await db.incident.count({ where: { AND: [{ id: s.incidentId }, scopeWhere(user)] } });
  if (!visible) throw new NotFoundError("La firma no existe.");
  const bytes = await readStroke(s.strokeKey);
  if (!bytes) throw new NotFoundError("La imagen de la firma no se encuentra.");
  return bytes;
}

// ---------------------------------------------------------------------------
// Tipos de novedad
// ---------------------------------------------------------------------------

export function listCategories() {
  return db.incidentCategory.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], include: { _count: { select: { incidents: true } } } });
}

export async function saveCategory(input: CategoryInput, ctx: ServiceContext) {
  if (!canManageIncidents(ctx.user)) throw new AuthorizationError();
  const data = { name: input.name, description: input.description ?? null, active: input.active };
  const clash = await db.incidentCategory.findFirst({
    where: { name: { equals: input.name, mode: "insensitive" }, ...(input.id ? { NOT: { id: input.id } } : {}) },
    select: { id: true },
  });
  if (clash) throw new ValidationError({ name: ["Ya existe un tipo de novedad con ese nombre"] });
  await db.$transaction(async (tx) => {
    if (input.id) {
      const before = await tx.incidentCategory.findUniqueOrThrow({ where: { id: input.id } });
      const changes = diff({ name: before.name, description: before.description, active: before.active }, data);
      if (!changes.changed) return;
      await tx.incidentCategory.update({ where: { id: input.id }, data });
      await audit(auditCtx(ctx), { action: "incident_category.update", entityType: "IncidentCategory", entityId: input.id, ...changes }, tx);
    } else {
      const c = await tx.incidentCategory.create({ data, select: { id: true } });
      await audit(auditCtx(ctx), { action: "incident_category.create", entityType: "IncidentCategory", entityId: c.id, after: data }, tx);
    }
  });
}

// ---------------------------------------------------------------------------
// Indicadores
// ---------------------------------------------------------------------------

export async function incidentIndicators(user: CurrentUser, from: string, to: string) {
  const where: Prisma.IncidentWhereInput = {
    AND: [
      scopeWhere(user),
      { voided: false },
      { occurredAt: { gte: zonedDayBoundary(from, "start", env.APP_TIMEZONE), lte: zonedDayBoundary(to, "end", env.APP_TIMEZONE) } },
    ],
  };
  const [rows, categories, processes] = await Promise.all([
    db.incident.findMany({
      where,
      select: {
        occurredAt: true,
        status: true,
        priority: true,
        categoryId: true,
        processId: true,
        createdAt: true,
        signatures: { select: { type: true } },
      },
    }),
    db.incidentCategory.findMany({ select: { id: true, name: true } }),
    db.process.findMany({ select: { id: true, name: true } }),
  ]);
  const count = <K extends string>(key: (r: (typeof rows)[number]) => K) => {
    const m = new Map<K, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
    return m;
  };
  const byCategory = count((r) => r.categoryId);
  const byProcess = count((r) => r.processId);
  const byMonth = count((r) => localDateTimeInput(r.occurredAt, env.APP_TIMEZONE).slice(0, 7));
  const months: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); ) {
    months.push(m);
    const [y, mm] = m.split("-").map(Number) as [number, number];
    m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
  }
  const named = (map: Map<string, number>, list: { id: string; name: string }[]) =>
    [...map.entries()].map(([id, value]) => ({ label: list.find((x) => x.id === id)?.name ?? "—", value })).sort((a, b) => b.value - a.value);
  const solved = rows.filter((r) => r.status === "SOLVED");
  return {
    total: rows.length,
    byStatus: (["PENDING", "IN_PROGRESS", "SOLVED"] as const).map((s) => ({ label: INCIDENT_STATUS_LABELS[s], value: rows.filter((r) => r.status === s).length })),
    byPriority: (["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((p) => ({ label: PRIORITY_LABELS[p], value: rows.filter((r) => r.priority === p).length })),
    byCategory: named(byCategory, categories),
    byProcess: named(byProcess, processes),
    byMonth: months.map((m) => ({ month: m, value: byMonth.get(m) ?? 0 })),
    solvedShare: rows.length ? Math.round((solved.length / rows.length) * 100) : null,
    approved: solved.filter((r) => r.signatures.some((s) => s.type === "APPROVAL")).length,
    solved: solved.length,
  };
}
