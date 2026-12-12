import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { audit } from "@/server/audit";
import type { CurrentUser } from "@/server/auth/current-user";
import { AuthorizationError, DomainError, NotFoundError, ValidationError } from "@/server/errors";
import { storage } from "@/server/storage";
import type { Prisma, XmasShift } from "@/generated/prisma/client";
import {
  handoverWindow,
  hour12,
  nextHandoverOpening,
  pendingShiftState,
  postKey,
  seasonFor,
  shiftOf,
  XMAS_CAPTURE_STATES,
  XMAS_DIRECTIONS,
  XMAS_LATE_HANDOVER_DAYS,
  XMAS_RECORD_MAX_DAYS_BACK,
  XMAS_SHIFT_LABELS,
  xmasHandoverCode,
  xmasRecordCode,
} from "@/lib/christmas";
import { executiveSummary, type SummaryRecord } from "@/lib/christmas-summary";
import { addDaysISO, localDateTimeInput, todayISO, zonedDateTime, zonedDayBoundary } from "@/lib/utils";
import type { XmasHandoverInput, XmasQuery, XmasRecordInput } from "@/lib/validation/christmas";
import { coord, readStored, sameHex, sealOf, sha256, strokeBytes } from "@/server/seal";
import { usersWith } from "@/server/services/brigade-alerts.service";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { notify } from "@/server/services/notifications.service";
import { paginated, paginationArgs } from "@/server/services/pagination";

// ---------------------------------------------------------------------------
// Acceso y utilidades
// ---------------------------------------------------------------------------

export const canManageXmas = (u: CurrentUser) => u.permissions.has("christmas.manage");
export const canRegisterXmas = (u: CurrentUser) => u.permissions.has("christmas.register") || canManageXmas(u);
const assertRead = (u: CurrentUser) => {
  if (!u.permissions.has("christmas.read") && !canRegisterXmas(u)) throw new AuthorizationError();
};

const TZ = () => env.APP_TIMEZONE;
const nowLocal = () => localDateTimeInput(new Date(), TZ());
const dateOnly = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Periodo por defecto: la temporada, ampliada para incluir siempre el día de hoy. */
export function defaultPeriod() {
  const today = todayISO(new Date(), TZ());
  const season = seasonFor(today);
  return { today, season, from: season.start < today ? season.start : today, to: season.end > today ? season.end : today };
}

function period(query: { from?: string; to?: string }) {
  const d = defaultPeriod();
  let from = query.from ?? d.from;
  let to = query.to ?? d.to;
  if (to < from) [from, to] = [to, from];
  return { from, to, today: d.today };
}

/** Tipo de novedad del Plan Navidad (lo crea si se borró). */
async function categoryId(tx: Prisma.TransactionClient, name: "Captura de globo" | "Entrega de turno") {
  const found = await tx.incidentCategory.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true } });
  if (found) return found.id;
  return (await tx.incidentCategory.create({ data: { name, description: "Plan Navidad" }, select: { id: true } })).id;
}

const IMAGE_MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  "image/webp": (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
};
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function decodePhoto(dataUrl: string, index: number) {
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  const bytes = new Uint8Array(Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
  if (!IMAGE_MAGIC[mime]?.(bytes)) throw new ValidationError({ photos: [`Foto ${index + 1}: el archivo no es una imagen válida`] });
  if (bytes.length > 2_500_000) throw new ValidationError({ photos: [`Foto ${index + 1}: supera 2,5 MB`] });
  return { mime, bytes };
}

const located = (i: { latitude?: number; longitude?: number; accuracy?: number }) =>
  i.latitude !== undefined && i.longitude !== undefined
    ? { latitude: i.latitude.toFixed(6), longitude: i.longitude.toFixed(6), accuracyM: i.accuracy !== undefined ? Math.round(i.accuracy) : null }
    : { latitude: null, longitude: null, accuracyM: null };

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

// ---------------------------------------------------------------------------
// Avistamientos y capturas
// ---------------------------------------------------------------------------

async function existingRecord(clientId: string | undefined) {
  if (!clientId) return null;
  const r = await db.xmasRecord.findUnique({ where: { clientId }, select: { id: true, number: true, kind: true } });
  return r ? { id: r.id, code: xmasRecordCode(r.kind, r.number), duplicate: true } : null;
}

export async function createRecord(input: XmasRecordInput, ctx: ServiceContext) {
  if (!canRegisterXmas(ctx.user)) throw new AuthorizationError();
  const dup = await existingRecord(input.clientId);
  if (dup) return dup;

  const local = input.occurredAt || nowLocal();
  const occurredAt = zonedDateTime(local, TZ());
  if (Number.isNaN(occurredAt.getTime())) throw new ValidationError({ occurredAt: ["Ingresa una fecha y hora válidas"] });
  if (occurredAt.getTime() > Date.now() + 10 * 60_000) throw new ValidationError({ occurredAt: ["La fecha y hora no puede ser futura"] });
  if (occurredAt.getTime() < Date.now() - XMAS_RECORD_MAX_DAYS_BACK * 86_400_000)
    throw new ValidationError({ occurredAt: [`Solo se pueden registrar hechos de los últimos ${XMAS_RECORD_MAX_DAYS_BACK} días`] });
  const site = await db.site.findFirst({ where: { id: input.siteId, deletedAt: null, active: true }, select: { id: true, name: true } });
  if (!site) throw new ValidationError({ siteId: ["Selecciona la sede"] });
  const capture = input.kind === "CAPTURE";
  const photos = capture ? input.photos.map(decodePhoto) : [];
  const { shiftDate, shift } = shiftOf(local);

  // Fotos al almacenamiento antes de la transacción; si falla, se borran.
  const stamp = new Date();
  const stored = [] as { storageKey: string; mimeType: string; size: number; sha256: string }[];
  try {
    for (const p of photos) {
      const storageKey = `christmas/${stamp.getUTCFullYear()}/${String(stamp.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${EXT[p.mime]}`;
      await storage().put(storageKey, p.bytes, p.mime);
      stored.push({ storageKey, mimeType: p.mime, size: p.bytes.length, sha256: sha256(p.bytes) });
    }
    return await db.$transaction(async (tx) => {
      const data = {
        kind: input.kind,
        occurredAt,
        shiftDate: dateOnly(shiftDate),
        shift,
        siteId: site.id,
        post: input.post,
        reporterName: input.reporterName,
        direction: input.direction ?? null,
        quantity: capture ? 1 : input.quantity,
        balloonState: capture ? null : (input.balloonState ?? null),
        trajectory: capture ? null : (input.trajectory ?? null),
        captureState: capture ? (input.captureState ?? null) : null,
        landingPlace: capture ? (input.landingPlace ?? null) : null,
        fireStarted: capture && input.fireStarted,
        actionTaken: capture ? (input.actionTaken ?? null) : null,
        observations: input.observations ?? null,
        ...located(input),
        ip: ctx.meta.ipAddress,
        clientId: input.clientId ?? null,
        offline: input.offline,
        createdById: ctx.user.id,
      };
      const record = await tx.xmasRecord.create({ data: { ...data, photos: { create: stored } }, select: { id: true, number: true } });
      const code = xmasRecordCode(input.kind, record.number);
      if (capture) {
        const state = XMAS_CAPTURE_STATES[data.captureState as keyof typeof XMAS_CAPTURE_STATES]?.toLowerCase() ?? "";
        const incident = await tx.incident.create({
          data: {
            occurredAt,
            siteId: site.id,
            categoryId: await categoryId(tx, "Captura de globo"),
            description:
              `Captura de globo ${code} en sede ${site.name} (${data.post}). Lugar: ${data.landingPlace}. Estado: ${state}. ` +
              `Reporta: ${data.reporterName}.${data.fireStarted ? " Generó conato de incendio." : ""}`,
            priority: data.fireStarted ? "HIGH" : "MEDIUM",
            responsibleId: ctx.user.id,
            status: "SOLVED",
            actionsTaken: data.actionTaken ?? "Globo capturado y dispuesto.",
            observations: data.observations,
            createdById: ctx.user.id,
          },
          select: { id: true },
        });
        await tx.xmasRecord.update({ where: { id: record.id }, data: { incidentId: incident.id } });
        await audit(auditCtx(ctx), { action: "incident.create", entityType: "Incident", entityId: incident.id, after: { source: code } }, tx);
      }
      await audit(
        auditCtx(ctx),
        {
          action: "xmas.record.create",
          entityType: "XmasRecord",
          entityId: record.id,
          after: { code, ...input, photos: stored.length, shiftDate, shift },
        },
        tx,
      );
      if (data.fireStarted) {
        await notify(
          {
            userIds: await usersWith("christmas.manage"),
            excludeUserId: ctx.user.id,
            type: "christmas.fire",
            title: `Conato de incendio por globo: ${code}`,
            body: `Captura en ${site.name} (${data.post}) a las ${hour12(local)} · Lugar: ${data.landingPlace}. Reporta: ${data.reporterName}.`,
            link: `/christmas/records/${record.id}`,
            dedupeKey: `christmas.fire:${record.id}`,
          },
          tx,
        );
      }
      return { id: record.id, code, duplicate: false };
    });
  } catch (error) {
    await Promise.all(
      stored.map((s) =>
        storage()
          .delete(s.storageKey)
          .catch(() => {}),
      ),
    );
    if (isUniqueViolation(error)) {
      const again = await existingRecord(input.clientId);
      if (again) return again;
    }
    throw error;
  }
}

function recordWhere(query: XmasQuery): Prisma.XmasRecordWhereInput {
  const { from, to } = period(query);
  const term = query.q?.trim();
  const number = term?.match(/^(?:(?:av|cg)-?)?0*(\d{1,9})$/i)?.[1];
  return {
    AND: [
      query.voided ? { voided: true } : { voided: false },
      { occurredAt: { gte: zonedDayBoundary(from, "start", TZ()), lte: zonedDayBoundary(to, "end", TZ()) } },
      query.kind ? { kind: query.kind } : {},
      query.site ? { siteId: query.site } : {},
      query.shift ? { shift: query.shift } : {},
      term
        ? {
            OR: [
              ...(number ? [{ number: Number(number) }] : []),
              { post: { contains: term, mode: "insensitive" as const } },
              { reporterName: { contains: term, mode: "insensitive" as const } },
              { landingPlace: { contains: term, mode: "insensitive" as const } },
              { observations: { contains: term, mode: "insensitive" as const } },
            ],
          }
        : {},
    ],
  };
}

const recordListInclude = {
  site: { select: { name: true } },
  handover: { select: { id: true, number: true } },
  _count: { select: { photos: true } },
} satisfies Prisma.XmasRecordInclude;

export async function listRecords(query: XmasQuery, user: CurrentUser) {
  assertRead(user);
  const where = recordWhere(query);
  const [items, total] = await Promise.all([
    db.xmasRecord.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { number: "desc" }],
      ...paginationArgs(query.page),
      include: recordListInclude,
    }),
    db.xmasRecord.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function exportRecords(query: XmasQuery, user: CurrentUser) {
  assertRead(user);
  return db.xmasRecord.findMany({
    where: recordWhere(query),
    orderBy: [{ occurredAt: "desc" }, { number: "desc" }],
    take: 10_000,
    include: { ...recordListInclude, createdBy: { select: { name: true } } },
  });
}

export async function getRecord(id: string, user: CurrentUser) {
  assertRead(user);
  const r = await db.xmasRecord.findUnique({
    where: { id },
    include: {
      site: { select: { name: true } },
      handover: { select: { id: true, number: true } },
      incident: { select: { id: true, number: true } },
      createdBy: { select: { name: true } },
      photos: { select: { id: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!r) throw new NotFoundError("El registro no existe.");
  return r;
}

export async function recordPhoto(photoId: string, user: CurrentUser) {
  assertRead(user);
  const p = await db.xmasPhoto.findUnique({ where: { id: photoId }, select: { storageKey: true, mimeType: true } });
  if (!p) throw new NotFoundError("La foto no existe.");
  const bytes = await readStored(p.storageKey);
  if (!bytes) throw new NotFoundError("La foto no se encuentra.");
  return { bytes, mimeType: p.mimeType };
}

/** Anula también la novedad asociada, con el mismo motivo. */
async function voidLinkedIncident(tx: Prisma.TransactionClient, incidentId: string | null, reason: string, code: string, ctx: ServiceContext) {
  if (!incidentId) return;
  const voidReason = `Anulada con ${code}. Motivo: ${reason}`.slice(0, 255);
  await tx.incident.update({ where: { id: incidentId }, data: { voided: true, voidReason, updatedById: ctx.user.id } });
  await audit(auditCtx(ctx), { action: "incident.void", entityType: "Incident", entityId: incidentId, after: { voided: true, voidReason } }, tx);
}

export async function voidRecord(id: string, reason: string, ctx: ServiceContext) {
  if (!canManageXmas(ctx.user)) throw new AuthorizationError();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM xmas_records WHERE id = ${id} FOR UPDATE`;
    const r = await tx.xmasRecord.findUnique({ where: { id }, select: { kind: true, number: true, voided: true, incidentId: true } });
    if (!r) throw new NotFoundError("El registro no existe.");
    if (r.voided) throw new DomainError("El registro ya está anulado.");
    const code = xmasRecordCode(r.kind, r.number);
    await tx.xmasRecord.update({ where: { id }, data: { voided: true, voidReason: reason } });
    await voidLinkedIncident(tx, r.incidentId, reason, code, ctx);
    await audit(
      auditCtx(ctx),
      { action: "xmas.record.void", entityType: "XmasRecord", entityId: id, after: { voided: true, voidReason: reason } },
      tx,
    );
    return { code };
  });
}

// ---------------------------------------------------------------------------
// Entregas de turno
// ---------------------------------------------------------------------------

interface HandoverSealed {
  shiftDate: string;
  shift: string;
  siteId: string;
  post: string;
  deliverName: string;
  receiverName: string;
  companion: string | null;
  wind: string;
  rain: string;
  extinguisher: string;
  radio: string;
  flashlight: string;
  notes: string | null;
  totalSightings: number;
  totalBalloons: number;
  totalCaptures: number;
  deliverStrokeSha: string;
  receiverStrokeSha: string;
  signedAt: Date;
  ip: string | null;
  userAgent: string | null;
  latitude: string | null;
  longitude: string | null;
  accuracyM: number | null;
  recordIds: string[];
}

/** Huella del contenido firmado (incluye las huellas de los dos trazos y los registros entregados). */
function handoverHash(h: HandoverSealed): string {
  return sha256(
    JSON.stringify([
      h.shiftDate,
      h.shift,
      h.siteId,
      h.post,
      h.deliverName,
      h.receiverName,
      h.companion ?? "",
      h.wind,
      h.rain,
      h.extinguisher,
      h.radio,
      h.flashlight,
      h.notes ?? "",
      h.totalSightings,
      h.totalBalloons,
      h.totalCaptures,
      h.deliverStrokeSha,
      h.receiverStrokeSha,
      h.signedAt.toISOString(),
      h.ip ?? "",
      h.userAgent ?? "",
      coord(h.latitude),
      coord(h.longitude),
      h.accuracyM ?? "",
      [...h.recordIds].sort(),
    ]),
  );
}

async function existingHandover(clientId: string | undefined) {
  if (!clientId) return null;
  const h = await db.xmasHandover.findUnique({ where: { clientId }, select: { id: true, number: true } });
  return h ? { id: h.id, code: xmasHandoverCode(h.number), duplicate: true } : null;
}

export async function createHandover(input: XmasHandoverInput, ctx: ServiceContext) {
  if (!canRegisterXmas(ctx.user)) throw new AuthorizationError();
  const dup = await existingHandover(input.clientId);
  if (dup) return dup;

  // Firmada sin señal: se conserva la hora real de la firma, con límites razonables.
  let signedAt = new Date();
  if (input.offline && input.signedAt) {
    const at = zonedDateTime(input.signedAt, TZ());
    if (at.getTime() <= Date.now() + 10 * 60_000 && at.getTime() >= Date.now() - 7 * 86_400_000) signedAt = at;
  }
  const signedLocal = localDateTimeInput(signedAt, TZ());

  let shiftDate: string;
  let shift: XmasShift;
  if (canManageXmas(ctx.user) && input.shiftDate && input.shift) {
    const today = todayISO(new Date(), TZ());
    if (input.shiftDate > today || input.shiftDate < addDaysISO(today, -XMAS_LATE_HANDOVER_DAYS))
      throw new ValidationError({ shiftDate: [`La fecha del turno debe ser de los últimos ${XMAS_LATE_HANDOVER_DAYS} días`] });
    shiftDate = input.shiftDate;
    shift = input.shift;
  } else {
    const window = handoverWindow(signedLocal);
    if (!window) {
      throw new DomainError(
        "La entrega de turno solo se puede registrar cerca del cambio de turno (6:00 a. m., 2:00 p. m. y 10:00 p. m.), " +
          `desde 30 minutos antes hasta 2 horas después. La próxima se habilita a las ${hour12(nextHandoverOpening(signedLocal))}`,
      );
    }
    shiftDate = window.shiftDate;
    shift = window.shift;
  }

  const site = await db.site.findFirst({ where: { id: input.siteId, deletedAt: null }, select: { id: true, name: true } });
  if (!site) throw new ValidationError({ siteId: ["Selecciona la sede"] });
  const deliver = strokeBytes(input.deliverStroke);
  const receiver = strokeBytes(input.receiverStroke);
  if (!deliver) throw new ValidationError({ deliverStroke: ["Falta la firma de quien entrega"] });
  if (!receiver) throw new ValidationError({ receiverStroke: ["Falta la firma de quien recibe"] });

  const folder = `signatures/${signedAt.getUTCFullYear()}/${String(signedAt.getUTCMonth() + 1).padStart(2, "0")}`;
  const deliverStrokeKey = `${folder}/${randomUUID()}.png`;
  const receiverStrokeKey = `${folder}/${randomUUID()}.png`;
  await storage().put(deliverStrokeKey, deliver, "image/png");
  await storage().put(receiverStrokeKey, receiver, "image/png");

  try {
    return await db.$transaction(async (tx) => {
      // Bloqueo por puesto y turno: dos entregas simultáneas del mismo puesto no pasan ambas.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${postKey(shiftDate, shift, site.id, input.post)}))`;
      const repeated = await tx.xmasHandover.findFirst({
        where: { shiftDate: dateOnly(shiftDate), shift, siteId: site.id, post: { equals: input.post, mode: "insensitive" }, voided: false },
        select: { number: true },
      });
      if (repeated) throw new DomainError(`Este turno ya fue entregado para ese puesto (${xmasHandoverCode(repeated.number)}).`);
      const records = await tx.xmasRecord.findMany({
        where: {
          shiftDate: dateOnly(shiftDate),
          shift,
          siteId: site.id,
          post: { equals: input.post, mode: "insensitive" },
          voided: false,
          handoverId: null,
        },
        select: { id: true, kind: true, quantity: true },
      });
      const sightings = records.filter((r) => r.kind === "SIGHTING");
      const loc = located(input);
      const sealed: HandoverSealed = {
        shiftDate,
        shift,
        siteId: site.id,
        post: input.post,
        deliverName: input.deliverName,
        receiverName: input.receiverName,
        companion: input.companion ?? null,
        wind: input.wind,
        rain: input.rain,
        extinguisher: input.extinguisher,
        radio: input.radio,
        flashlight: input.flashlight,
        notes: input.notes ?? null,
        totalSightings: sightings.length,
        totalBalloons: sightings.reduce((s, r) => s + r.quantity, 0),
        totalCaptures: records.length - sightings.length,
        deliverStrokeSha: sha256(deliver),
        receiverStrokeSha: sha256(receiver),
        signedAt,
        ip: ctx.meta.ipAddress,
        userAgent: ctx.meta.userAgent?.slice(0, 255) ?? null,
        ...loc,
        recordIds: records.map((r) => r.id),
      };
      const contentHash = handoverHash(sealed);
      const handover = await tx.xmasHandover.create({
        data: {
          ...sealed,
          shiftDate: dateOnly(shiftDate),
          shift,
          wind: sealed.wind,
          extinguisher: input.extinguisher,
          radio: input.radio,
          flashlight: input.flashlight,
          deliverStrokeKey,
          receiverStrokeKey,
          contentHash,
          seal: sealOf(contentHash),
          clientId: input.clientId ?? null,
          offline: input.offline,
          createdById: ctx.user.id,
        },
        select: { id: true, number: true },
      });
      const code = xmasHandoverCode(handover.number);
      if (records.length) await tx.xmasRecord.updateMany({ where: { id: { in: sealed.recordIds } }, data: { handoverId: handover.id } });
      const issues = (
        [
          ["red contraincendio", input.extinguisher],
          ["radio", input.radio],
          ["linterna", input.flashlight],
        ] as const
      )
        .filter(([, v]) => v === "ISSUE")
        .map(([n]) => n);
      const incident = await tx.incident.create({
        data: {
          occurredAt: signedAt,
          siteId: site.id,
          categoryId: await categoryId(tx, "Entrega de turno"),
          description:
            `Entrega de turno ${code}: turno ${XMAS_SHIFT_LABELS[shift]} del ${dmy(shiftDate)}, sede ${site.name} (${input.post}). ` +
            `Entrega: ${input.deliverName}. Recibe: ${input.receiverName}. ${input.companion ? `Acompañante: ${input.companion}. ` : ""}` +
            `Avistamientos: ${sealed.totalSightings} (${sealed.totalBalloons} globos). Capturas: ${sealed.totalCaptures}.`,
          priority: issues.length ? "MEDIUM" : "LOW",
          responsibleId: ctx.user.id,
          status: "SOLVED",
          actionsTaken: input.notes ?? "Turno entregado sin novedad.",
          createdById: ctx.user.id,
        },
        select: { id: true },
      });
      await tx.xmasHandover.update({ where: { id: handover.id }, data: { incidentId: incident.id } });
      await audit(auditCtx(ctx), { action: "incident.create", entityType: "Incident", entityId: incident.id, after: { source: code } }, tx);
      await audit(
        auditCtx(ctx),
        {
          action: "xmas.handover.create",
          entityType: "XmasHandover",
          entityId: handover.id,
          after: {
            code,
            shiftDate,
            shift,
            site: site.name,
            post: input.post,
            deliver: input.deliverName,
            receiver: input.receiverName,
            records: records.length,
          },
        },
        tx,
      );
      if (issues.length) {
        await notify(
          {
            userIds: await usersWith("christmas.manage"),
            excludeUserId: ctx.user.id,
            type: "christmas.equipment",
            title: `Equipos con novedad en la entrega ${code}`,
            body: `${site.name} (${input.post}), turno ${XMAS_SHIFT_LABELS[shift]}: ${issues.join(", ")}. ${input.notes ?? ""}`.trim(),
            link: `/christmas/handovers/${handover.id}`,
            dedupeKey: `christmas.equipment:${handover.id}`,
          },
          tx,
        );
      }
      return { id: handover.id, code, duplicate: false };
    });
  } catch (error) {
    await Promise.all(
      [deliverStrokeKey, receiverStrokeKey].map((k) =>
        storage()
          .delete(k)
          .catch(() => {}),
      ),
    );
    if (isUniqueViolation(error)) {
      const again = await existingHandover(input.clientId);
      if (again) return again;
    }
    throw error;
  }
}

export type HandoverValidity = "VALID" | "ALTERED" | "LEGACY";

async function handoverValidity(h: Prisma.XmasHandoverGetPayload<object>): Promise<HandoverValidity> {
  if (h.legacy) return "LEGACY";
  const hash = handoverHash({
    ...h,
    shiftDate: isoOf(h.shiftDate),
    latitude: h.latitude?.toString() ?? null,
    longitude: h.longitude?.toString() ?? null,
  });
  if (!sameHex(hash, h.contentHash) || !sameHex(sealOf(hash), h.seal)) return "ALTERED";
  for (const [key, sha] of [
    [h.deliverStrokeKey, h.deliverStrokeSha],
    [h.receiverStrokeKey, h.receiverStrokeSha],
  ] as const) {
    if (!key) continue;
    const bytes = await readStored(key);
    if (!bytes || sha256(bytes) !== sha) return "ALTERED";
  }
  return "VALID";
}

function handoverWhere(query: XmasQuery): Prisma.XmasHandoverWhereInput {
  const { from, to } = period(query);
  const term = query.q?.trim();
  const number = term?.match(/^(?:et-?)?0*(\d{1,9})$/i)?.[1];
  return {
    AND: [
      query.voided ? { voided: true } : { voided: false },
      { shiftDate: { gte: dateOnly(from), lte: dateOnly(to) } },
      query.site ? { siteId: query.site } : {},
      query.shift ? { shift: query.shift } : {},
      term
        ? {
            OR: [
              ...(number ? [{ number: Number(number) }] : []),
              { post: { contains: term, mode: "insensitive" as const } },
              { deliverName: { contains: term, mode: "insensitive" as const } },
              { receiverName: { contains: term, mode: "insensitive" as const } },
              { companion: { contains: term, mode: "insensitive" as const } },
              { notes: { contains: term, mode: "insensitive" as const } },
            ],
          }
        : {},
    ],
  };
}

export async function listHandovers(query: XmasQuery, user: CurrentUser) {
  assertRead(user);
  const where = handoverWhere(query);
  const [items, total] = await Promise.all([
    db.xmasHandover.findMany({
      where,
      orderBy: [{ shiftDate: "desc" }, { signedAt: "desc" }],
      ...paginationArgs(query.page),
      include: { site: { select: { name: true } } },
    }),
    db.xmasHandover.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function exportHandovers(query: XmasQuery, user: CurrentUser) {
  assertRead(user);
  return db.xmasHandover.findMany({
    where: handoverWhere(query),
    orderBy: [{ shiftDate: "desc" }, { signedAt: "desc" }],
    take: 10_000,
    include: { site: { select: { name: true } }, createdBy: { select: { name: true } } },
  });
}

export async function getHandover(id: string, user: CurrentUser) {
  assertRead(user);
  const h = await db.xmasHandover.findUnique({
    where: { id },
    include: {
      site: { select: { name: true } },
      createdBy: { select: { name: true } },
      incident: { select: { id: true, number: true } },
    },
  });
  if (!h) throw new NotFoundError("La entrega de turno no existe.");
  const records = await db.xmasRecord.findMany({
    where: { id: { in: h.recordIds } },
    orderBy: { occurredAt: "asc" },
    select: {
      id: true,
      number: true,
      kind: true,
      occurredAt: true,
      quantity: true,
      direction: true,
      trajectory: true,
      landingPlace: true,
      voided: true,
    },
  });
  return { ...h, records, validity: await handoverValidity(h), verification: (h.seal.slice(0, 16).toUpperCase().match(/.{4}/g) ?? []).join("-") };
}

export async function handoverStroke(id: string, who: "deliver" | "receiver", user: CurrentUser) {
  assertRead(user);
  const h = await db.xmasHandover.findUnique({ where: { id }, select: { deliverStrokeKey: true, receiverStrokeKey: true } });
  const key = who === "deliver" ? h?.deliverStrokeKey : h?.receiverStrokeKey;
  if (!key) throw new NotFoundError("La firma no existe.");
  const bytes = await readStored(key);
  if (!bytes) throw new NotFoundError("La imagen de la firma no se encuentra.");
  return bytes;
}

/** Al anular una entrega, sus registros vuelven a quedar pendientes de entregar. */
export async function voidHandover(id: string, reason: string, ctx: ServiceContext) {
  if (!canManageXmas(ctx.user)) throw new AuthorizationError();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM xmas_handovers WHERE id = ${id} FOR UPDATE`;
    const h = await tx.xmasHandover.findUnique({ where: { id }, select: { number: true, voided: true, incidentId: true } });
    if (!h) throw new NotFoundError("La entrega de turno no existe.");
    if (h.voided) throw new DomainError("La entrega ya está anulada.");
    const code = xmasHandoverCode(h.number);
    await tx.xmasHandover.update({ where: { id }, data: { voided: true, voidReason: reason } });
    const released = await tx.xmasRecord.updateMany({ where: { handoverId: id }, data: { handoverId: null } });
    await voidLinkedIncident(tx, h.incidentId, reason, code, ctx);
    await audit(
      auditCtx(ctx),
      {
        action: "xmas.handover.void",
        entityType: "XmasHandover",
        entityId: id,
        after: { voided: true, voidReason: reason, released: released.count },
      },
      tx,
    );
    return { code };
  });
}

// ---------------------------------------------------------------------------
// Turnos pendientes, formulario y tablero
// ---------------------------------------------------------------------------

/** Puestos con registros sin entrega de turno de los últimos días, con su estado según la hora. */
export async function pendingShifts(days = 7, siteId?: string) {
  const local = nowLocal();
  const since = addDaysISO(local.slice(0, 10), -days);
  const rows = await db.xmasRecord.findMany({
    where: { voided: false, handoverId: null, shiftDate: { gte: dateOnly(since) }, ...(siteId ? { siteId } : {}) },
    orderBy: { occurredAt: "asc" },
    select: {
      shiftDate: true,
      shift: true,
      siteId: true,
      post: true,
      kind: true,
      quantity: true,
      fireStarted: true,
      site: { select: { name: true } },
    },
  });
  const groups = new Map<
    string,
    { shiftDate: string; shift: XmasShift; siteId: string; siteName: string; post: string; sightings: number; balloons: number; captures: number }
  >();
  for (const r of rows) {
    const shiftDate = isoOf(r.shiftDate);
    const key = postKey(shiftDate, r.shift, r.siteId, r.post);
    const g = groups.get(key) ?? {
      shiftDate,
      shift: r.shift,
      siteId: r.siteId,
      siteName: r.site.name,
      post: r.post,
      sightings: 0,
      balloons: 0,
      captures: 0,
    };
    if (r.kind === "CAPTURE") g.captures++;
    else {
      g.sightings++;
      g.balloons += r.quantity;
    }
    groups.set(key, g);
  }
  const order = { DUE: 0, OVERDUE: 1, RUNNING: 2 };
  return [...groups.values()]
    .map((g) => ({ ...g, ...pendingShiftState(g.shiftDate, g.shift, local) }))
    .sort((a, b) => order[a.state] - order[b.state] || (b.shiftDate + b.shift).localeCompare(a.shiftDate + a.shift));
}

/** Sedes, puestos y nombres usados recientemente (sugerencias del formulario) y la franja de entrega actual. */
export async function xmasFormOptions() {
  const since = new Date(Date.now() - 60 * 86_400_000);
  const [sites, posts, names] = await Promise.all([
    db.site.findMany({ where: { deletedAt: null, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.xmasRecord.findMany({ where: { createdAt: { gte: since } }, distinct: ["post"], select: { post: true }, orderBy: { post: "asc" }, take: 50 }),
    db.xmasRecord.findMany({
      where: { createdAt: { gte: since } },
      distinct: ["reporterName"],
      select: { reporterName: true },
      orderBy: { reporterName: "asc" },
      take: 80,
    }),
  ]);
  const local = nowLocal();
  return {
    minRecordDateTime: localDateTimeInput(new Date(Date.now() - XMAS_RECORD_MAX_DAYS_BACK * 86_400_000), TZ()),
    sites,
    posts: posts.map((p) => p.post),
    names: names.map((n) => n.reporterName),
    now: local,
    window: handoverWindow(local),
    nextOpening: nextHandoverOpening(local),
  };
}

export async function xmasDashboard(query: { from?: string; to?: string; site?: string }, user: CurrentUser) {
  assertRead(user);
  const { from, to, today } = period(query);
  const where: Prisma.XmasRecordWhereInput = {
    voided: false,
    occurredAt: { gte: zonedDayBoundary(from, "start", TZ()), lte: zonedDayBoundary(to, "end", TZ()) },
    ...(query.site ? { siteId: query.site } : {}),
  };
  const handoverFilter: Prisma.XmasHandoverWhereInput = {
    voided: false,
    shiftDate: { gte: dateOnly(from), lte: dateOnly(to) },
    ...(query.site ? { siteId: query.site } : {}),
  };
  const [rows, sites, handovers, recentHandovers, latest, gallery, pending] = await Promise.all([
    db.xmasRecord.findMany({
      where,
      select: { kind: true, occurredAt: true, siteId: true, shift: true, direction: true, quantity: true, fireStarted: true },
    }),
    db.site.findMany({ select: { id: true, name: true } }),
    db.xmasHandover.count({ where: handoverFilter }),
    db.xmasHandover.findMany({ where: handoverFilter, orderBy: { signedAt: "desc" }, take: 6, include: { site: { select: { name: true } } } }),
    db.xmasRecord.findMany({ where, orderBy: [{ occurredAt: "desc" }, { number: "desc" }], take: 10, include: { site: { select: { name: true } } } }),
    db.xmasRecord.findMany({
      where: { ...where, kind: "CAPTURE", photos: { some: {} } },
      orderBy: { occurredAt: "desc" },
      take: 8,
      include: { site: { select: { name: true } }, photos: { select: { id: true }, take: 1, orderBy: { createdAt: "asc" } } },
    }),
    pendingShifts(7, query.site),
  ]);
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 120; d = addDaysISO(d, 1)) days.push(d);
  const byDay = new Map(days.map((d) => [d, 0]));
  const byHour = Array<number>(24).fill(0);
  const bySite = new Map<string, number>();
  const byShift = new Map<string, number>();
  const byDirection = new Map<string, number>();
  const k = { sightings: 0, balloons: 0, captures: 0, fires: 0, todaySightings: 0, todayCaptures: 0, handovers };
  for (const r of rows) {
    const local = localDateTimeInput(r.occurredAt, TZ());
    const capture = r.kind === "CAPTURE";
    const balloons = capture ? 1 : r.quantity;
    if (capture) k.captures++;
    else {
      k.sightings++;
      k.balloons += r.quantity;
    }
    if (r.fireStarted) k.fires++;
    if (local.slice(0, 10) === today) {
      if (capture) k.todayCaptures++;
      else k.todaySightings++;
    }
    if (byDay.has(local.slice(0, 10))) byDay.set(local.slice(0, 10), byDay.get(local.slice(0, 10))! + balloons);
    byHour[Number(local.slice(11, 13))] += balloons;
    bySite.set(r.siteId, (bySite.get(r.siteId) ?? 0) + balloons);
    byShift.set(r.shift, (byShift.get(r.shift) ?? 0) + balloons);
    if (r.direction && !capture) byDirection.set(r.direction, (byDirection.get(r.direction) ?? 0) + r.quantity);
  }
  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? "—";
  return {
    period: { from, to, today },
    kpis: k,
    byDay: days.map((d) => ({ day: d, value: byDay.get(d) ?? 0 })),
    byHour: byHour.map((value, h) => ({ hour: h, value })),
    bySite: [...bySite.entries()].map(([id, value]) => ({ label: siteName(id), value })).sort((a, b) => b.value - a.value),
    byShift: (["S06_14", "S14_22", "S22_06"] as const).map((s) => ({ label: XMAS_SHIFT_LABELS[s], value: byShift.get(s) ?? 0 })),
    byDirection: Object.entries(XMAS_DIRECTIONS).map(([code, label]) => ({ label, code, value: byDirection.get(code) ?? 0 })),
    latest,
    gallery,
    recentHandovers,
    pending,
  };
}

/** Datos del informe: consolidado del periodo y resumen ejecutivo. */
export async function xmasReportData(query: { from?: string; to?: string; site?: string }, user: CurrentUser) {
  const dashboard = await xmasDashboard(query, user);
  const { from, to } = dashboard.period;
  const site = query.site ? await db.site.findUnique({ where: { id: query.site }, select: { name: true } }) : null;
  const load = async (a: string, b: string) =>
    db.xmasRecord.findMany({
      where: {
        voided: false,
        occurredAt: { gte: zonedDayBoundary(a, "start", TZ()), lte: zonedDayBoundary(b, "end", TZ()) },
        ...(query.site ? { siteId: query.site } : {}),
      },
      include: { site: { select: { name: true } } },
    });
  const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  const previousTo = addDaysISO(from, -1);
  const previousFrom = addDaysISO(previousTo, -span);
  const [records, previous, handovers] = await Promise.all([
    load(from, to),
    load(previousFrom, previousTo),
    db.xmasHandover.findMany({
      where: { voided: false, shiftDate: { gte: dateOnly(from), lte: dateOnly(to) }, ...(query.site ? { siteId: query.site } : {}) },
      orderBy: [{ shiftDate: "asc" }, { signedAt: "asc" }],
      include: { site: { select: { name: true } } },
    }),
  ]);
  const toSummary = (r: (typeof records)[number]): SummaryRecord => ({
    kind: r.kind,
    local: localDateTimeInput(r.occurredAt, TZ()),
    shiftDate: isoOf(r.shiftDate),
    shift: r.shift,
    siteId: r.siteId,
    siteName: r.site.name,
    post: r.post,
    direction: r.direction,
    quantity: r.quantity,
    trajectory: r.trajectory,
    balloonState: r.balloonState,
    captureState: r.captureState,
    fireStarted: r.fireStarted,
    handed: r.handoverId !== null,
  });
  const summary = executiveSummary({
    from,
    to,
    nowLocal: nowLocal(),
    siteName: site?.name ?? null,
    records: records.map(toSummary),
    previousActivity: previous.reduce((s, r) => s + (r.kind === "CAPTURE" ? 1 : r.quantity), 0),
    previousFrom,
    previousTo,
    handovers,
  });
  return { dashboard, summary, siteName: site?.name ?? null, records, handovers };
}
