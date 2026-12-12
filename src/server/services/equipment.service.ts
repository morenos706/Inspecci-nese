import "server-only";
import { db } from "@/server/db";
import type { EquipmentMovementType, Prisma } from "@/generated/prisma/client";
import { audit, diff } from "@/server/audit";
import { NotFoundError, ValidationError } from "@/server/errors";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { compareSizes, EQUIPMENT_CATEGORIES, matchItem, movementDelta, SIZE_FIELD_BY_CATEGORY, sizeFieldFor } from "@/lib/equipment";
import { todayISO } from "@/lib/utils";
import type { DeliveriesQuery, DeliveryInput, ItemInput, ItemsQuery, KitInput, MovementInput } from "@/lib/validation/equipment";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { paginated, paginationArgs } from "@/server/services/pagination";

type Tx = Prisma.TransactionClient;
const today = () => todayISO(new Date(), env.APP_TIMEZONE);

const itemLabel = (i: { name: string; size: string | null }) => `${i.name}${i.size ? ` talla ${i.size}` : ""}`;

/**
 * Registra un movimiento y ajusta las existencias de forma atómica: la
 * actualización solo se aplica si el saldo no queda negativo.
 */
async function applyMovement(
  tx: Tx,
  itemId: string,
  type: EquipmentMovementType,
  quantity: number,
  opts: { date?: string; responsible?: string | null; deliveryId?: string | null; notes?: string | null; userId?: string | null },
) {
  const delta = movementDelta(type, quantity);
  const updated = await tx.equipmentItem.updateMany({
    where: { id: itemId, ...(delta < 0 ? { stock: { gte: -delta } } : {}) },
    data: { stock: { increment: delta } },
  });
  if (updated.count === 0) {
    const item = await tx.equipmentItem.findUnique({ where: { id: itemId }, select: { name: true, size: true, stock: true } });
    if (!item) throw new NotFoundError("El elemento del inventario no existe.");
    throw new ValidationError(
      { quantity: [`Existencias insuficientes de ${itemLabel(item)}: disponibles ${item.stock}, se requieren ${-delta}.`] },
      `Existencias insuficientes de ${itemLabel(item)}: disponibles ${item.stock}, se requieren ${-delta}.`,
    );
  }
  await tx.equipmentMovement.create({
    data: {
      itemId,
      type,
      quantity: delta,
      date: expiryDateFromISO(opts.date ?? today()),
      responsible: opts.responsible ?? null,
      deliveryId: opts.deliveryId ?? null,
      notes: opts.notes ?? null,
      createdById: opts.userId ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// Inventario
// ---------------------------------------------------------------------------

export async function listItems(query: ItemsQuery) {
  const where: Prisma.EquipmentItemWhereInput = {
    ...(query.category ? { category: query.category } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { size: { contains: query.q, mode: "insensitive" } },
            { location: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  if (query.low) {
    // Prisma no compara dos columnas: se filtran en memoria (inventario pequeño).
    const all = await db.equipmentItem.findMany({ where: { ...where, active: true, minStock: { gt: 0 } }, orderBy: [{ category: "asc" }, { name: "asc" }] });
    const low = all.filter((i) => i.stock <= i.minStock);
    return paginated(low.slice((query.page - 1) * 20, query.page * 20), low.length, query.page);
  }
  const [items, total] = await db.$transaction([
    db.equipmentItem.findMany({ where, orderBy: [{ active: "desc" }, { category: "asc" }, { name: "asc" }, { size: "asc" }], ...paginationArgs(query.page) }),
    db.equipmentItem.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getItem(id: string) {
  const item = await db.equipmentItem.findUnique({
    where: { id },
    include: {
      movements: {
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { createdBy: { select: { name: true } }, delivery: { select: { person: { select: { id: true, firstName: true, lastName: true } } } } },
      },
    },
  });
  if (!item) throw new NotFoundError("El elemento no existe.");
  return item;
}

export function itemOptions() {
  return db.equipmentItem.findMany({
    where: { active: true },
    orderBy: [{ category: "asc" }, { name: "asc" }, { size: "asc" }],
    select: { id: true, category: true, name: true, size: true, stock: true },
  });
}

export async function saveItem(input: ItemInput, ctx: ServiceContext) {
  const data = {
    category: input.category,
    name: input.name,
    size: input.size ?? null,
    minStock: input.minStock,
    unit: input.unit ?? "Unidad",
    location: input.location ?? null,
    supplier: input.supplier ?? null,
    notes: input.notes ?? null,
    active: input.active,
  };
  if (!input.id) {
    return db.$transaction(async (tx) => {
      const item = await tx.equipmentItem.create({ data: { ...data, active: true }, select: { id: true } });
      if (input.stock > 0) await applyMovement(tx, item.id, "IN", input.stock, { notes: "Existencia inicial", userId: ctx.user.id });
      await audit(auditCtx(ctx), { action: "equipment.item_create", entityType: "EquipmentItem", entityId: item.id, after: { ...data, stock: input.stock } }, tx);
      return item;
    });
  }
  // Las existencias no se editan: cambian con ingresos, entregas, ajustes y bajas.
  const current = await getItem(input.id);
  const keys = Object.keys(data) as (keyof typeof data)[];
  const changes = diff(Object.fromEntries(keys.map((k) => [k, current[k]])), data);
  if (changes.changed) {
    await db.$transaction(async (tx) => {
      await tx.equipmentItem.update({ where: { id: input.id }, data });
      await audit(auditCtx(ctx), { action: "equipment.item_update", entityType: "EquipmentItem", entityId: input.id!, before: changes.before, after: changes.after }, tx);
    });
  }
  return { id: input.id };
}

export async function registerMovement(input: MovementInput, ctx: ServiceContext) {
  await db.$transaction(async (tx) => {
    await applyMovement(tx, input.itemId, input.type, input.quantity, {
      date: input.date,
      responsible: input.responsible ?? ctx.user.name,
      notes: input.notes ?? null,
      userId: ctx.user.id,
    });
    await audit(auditCtx(ctx), { action: "equipment.movement", entityType: "EquipmentItem", entityId: input.itemId, after: { type: input.type, quantity: input.quantity } }, tx);
  });
}

export function listMovements(page: number) {
  return Promise.all([
    db.equipmentMovement.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        item: { select: { id: true, category: true, name: true, size: true } },
        createdBy: { select: { name: true } },
        delivery: { select: { person: { select: { id: true, firstName: true, lastName: true } } } },
      },
      ...paginationArgs(page),
    }),
    db.equipmentMovement.count(),
  ]).then(([items, total]) => paginated(items, total, page));
}

// ---------------------------------------------------------------------------
// Entregas
// ---------------------------------------------------------------------------

export async function listDeliveries(query: DeliveriesQuery) {
  const where: Prisma.EquipmentDeliveryWhereInput = {
    ...(query.category ? { category: query.category } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          person: {
            OR: [
              { firstName: { contains: query.q, mode: "insensitive" } },
              { lastName: { contains: query.q, mode: "insensitive" } },
              { documentNumber: { contains: query.q.replace(/[.\s]/g, "").toUpperCase() } },
            ],
          },
        }
      : {}),
  };
  const [items, total] = await db.$transaction([
    db.equipmentDelivery.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        person: { select: { id: true, firstName: true, lastName: true, site: { select: { name: true } } } },
        item: { select: { id: true, stock: true } },
      },
      ...paginationArgs(query.page),
    }),
    db.equipmentDelivery.count({ where }),
  ]);
  return paginated(items, total, query.page);
}

export async function getDelivery(id: string) {
  const d = await db.equipmentDelivery.findUnique({
    where: { id },
    include: { person: { select: { id: true, firstName: true, lastName: true } }, item: { select: { id: true, name: true, size: true, stock: true } } },
  });
  if (!d) throw new NotFoundError("La entrega no existe.");
  return d;
}

/** Talla sugerida para una entrega según la hoja de vida de la persona. */
export async function suggestedSizes(personId: string) {
  const p = await db.person.findUnique({
    where: { id: personId },
    select: { shirtSize: true, pantsSize: true, bootSize: true, jacketSize: true, vestSize: true, helmetSize: true, gloveSize: true },
  });
  if (!p) return {};
  return Object.fromEntries(Object.entries(SIZE_FIELD_BY_CATEGORY).map(([cat, field]) => [cat, p[field] ?? null])) as Record<string, string | null>;
}

/**
 * Aplica el efecto de inventario de un cambio de estado de la entrega:
 * pasar a «Entregado» descuenta existencias del elemento correspondiente;
 * salir de «Entregado» las devuelve.
 */
async function syncDeliveryStock(
  tx: Tx,
  before: { status: string; itemId: string | null; quantity: number } | null,
  after: { id: string; status: string; itemId: string | null; category: string; size: string | null; quantity: number; deliveredOn: string | null; deliveredBy: string | null },
  userId: string,
) {
  // Elemento del que se descontó antes (si estaba entregada) y del que debe descontarse ahora.
  const prevItem = before?.status === "DELIVERED" ? before.itemId : null;
  let nextItem: string | null = null;
  if (after.status === "DELIVERED") {
    nextItem = after.itemId;
    if (!nextItem) {
      const items = await tx.equipmentItem.findMany({ where: { category: after.category }, select: { id: true, category: true, size: true, active: true } });
      nextItem = matchItem(items, after.category, after.size)?.id ?? null;
    }
  }
  if (prevItem === nextItem && before?.quantity === after.quantity) return nextItem ?? after.itemId;
  if (prevItem) await applyMovement(tx, prevItem, "ADJUSTMENT", Math.abs(before!.quantity), { deliveryId: after.id, notes: "Reversión de entrega", userId });
  if (nextItem) {
    await applyMovement(tx, nextItem, "DELIVERY", after.quantity, {
      date: after.deliveredOn ?? undefined,
      responsible: after.deliveredBy,
      deliveryId: after.id,
      notes: "Entrega a integrante",
      userId,
    });
  }
  return nextItem ?? after.itemId;
}

export async function saveDelivery(input: DeliveryInput, ctx: ServiceContext) {
  const person = await db.person.findFirst({ where: { id: input.personId, deletedAt: null }, select: { id: true } });
  if (!person) throw new ValidationError({ personId: ["La persona no existe"] });
  const delivered = input.status === "DELIVERED";
  const data = {
    personId: input.personId,
    category: input.category,
    size: input.size ?? null,
    quantity: input.quantity,
    itemId: input.itemId ?? null,
    status: input.status,
    deliveredOn: delivered ? (input.deliveredOn ?? today()) : null,
    deliveredBy: delivered ? (input.deliveredBy ?? ctx.user.name) : null,
    notes: input.notes ?? null,
  };
  if (data.itemId) {
    const item = await db.equipmentItem.findUnique({ where: { id: data.itemId }, select: { category: true } });
    if (!item) throw new ValidationError({ itemId: ["El elemento no existe"] });
    if (item.category !== data.category) throw new ValidationError({ itemId: ["El elemento del inventario es de otra categoría"] });
  }
  const current = input.id ? await getDelivery(input.id) : null;
  return db.$transaction(async (tx) => {
    const row = current
      ? { id: current.id }
      : await tx.equipmentDelivery.create({ data: { ...data, deliveredOn: null, deliveredBy: null, status: "PENDING", createdById: ctx.user.id }, select: { id: true } });
    const itemId = await syncDeliveryStock(
      tx,
      current ? { status: current.status, itemId: current.itemId, quantity: current.quantity } : null,
      { id: row.id, ...data },
      ctx.user.id,
    );
    const final = { ...data, itemId, deliveredOn: data.deliveredOn ? expiryDateFromISO(data.deliveredOn) : null };
    await tx.equipmentDelivery.update({ where: { id: row.id }, data: final });
    await audit(
      auditCtx(ctx),
      {
        action: current ? "equipment.delivery_update" : "equipment.delivery_create",
        entityType: "EquipmentDelivery",
        entityId: row.id,
        before: current ? { status: current.status, quantity: current.quantity, size: current.size, itemId: current.itemId } : undefined,
        after: { ...data, itemId: final.itemId },
      },
      tx,
    );
    return row;
  });
}

/** Marca una entrega pendiente como entregada hoy (botón rápido). */
export async function deliverNow(id: string, ctx: ServiceContext) {
  const d = await getDelivery(id);
  await saveDelivery(
    { id, personId: d.personId, category: d.category as DeliveryInput["category"], size: d.size ?? undefined, quantity: d.quantity, itemId: d.itemId ?? undefined, status: "DELIVERED", notes: d.notes ?? undefined },
    ctx,
  );
  return d.personId;
}

export async function deleteDelivery(id: string, ctx: ServiceContext) {
  const d = await getDelivery(id);
  await db.$transaction(async (tx) => {
    if (d.status === "DELIVERED" && d.itemId) await applyMovement(tx, d.itemId, "ADJUSTMENT", d.quantity, { notes: "Entrega eliminada", userId: ctx.user.id });
    await tx.equipmentDelivery.delete({ where: { id } });
    await audit(auditCtx(ctx), { action: "equipment.delivery_delete", entityType: "EquipmentDelivery", entityId: id, before: { personId: d.personId, category: d.category, status: d.status } }, tx);
  });
  return d.personId;
}

/**
 * Genera entregas pendientes del kit para los integrantes activos de los
 * grupos elegidos, con la talla de su hoja de vida. Omite a quien ya tiene
 * ese elemento (pendiente o entregado), salvo que sea reposición.
 */
export async function generateKit(input: KitInput, ctx: ServiceContext) {
  const members = await db.brigadeMember.findMany({
    where: { role: { in: input.roles }, status: "ACTIVE", person: { deletedAt: null, active: true, ...(input.siteId ? { siteId: input.siteId } : {}) } },
    distinct: ["personId"],
    select: {
      person: { select: { id: true, shirtSize: true, pantsSize: true, bootSize: true, jacketSize: true, vestSize: true, helmetSize: true, gloveSize: true } },
    },
  });
  const existing = new Set(
    (await db.equipmentDelivery.findMany({ where: { status: { not: "CANCELLED" }, personId: { in: members.map((m) => m.person.id) } }, select: { personId: true, category: true } })).map(
      (e) => `${e.personId}:${e.category}`,
    ),
  );
  const rows: Prisma.EquipmentDeliveryCreateManyInput[] = [];
  let skipped = 0;
  for (const { person } of members) {
    for (const category of input.categories) {
      if (existing.has(`${person.id}:${category}`) && !input.replacement) {
        skipped++;
        continue;
      }
      const field = sizeFieldFor(category);
      rows.push({ personId: person.id, category, size: field ? person[field] : null, quantity: 1, status: "PENDING", notes: input.notes ?? "Generado desde kit de dotación", createdById: ctx.user.id });
    }
  }
  await db.$transaction(async (tx) => {
    if (rows.length) await tx.equipmentDelivery.createMany({ data: rows });
    await audit(auditCtx(ctx), { action: "equipment.kit", entityType: "EquipmentDelivery", entityId: "kit", after: { ...input, created: rows.length, skipped } }, tx);
  });
  return { created: rows.length, skipped, people: members.length };
}

/** Entregas de una persona (hoja de vida). */
export function personDeliveries(personId: string) {
  return db.equipmentDelivery.findMany({
    where: { personId },
    orderBy: [{ status: "asc" }, { deliveredOn: "desc" }, { createdAt: "desc" }],
    select: { id: true, category: true, size: true, quantity: true, status: true, deliveredOn: true },
  });
}

// ---------------------------------------------------------------------------
// Consolidado de tallas y pedido
// ---------------------------------------------------------------------------

export async function sizesReport(siteId?: string) {
  const people = await db.person.findMany({
    where: { deletedAt: null, active: true, memberships: { some: { role: "BRIGADIER", status: "ACTIVE" } }, ...(siteId ? { siteId } : {}) },
    select: { shirtSize: true, pantsSize: true, bootSize: true, jacketSize: true, vestSize: true, helmetSize: true, gloveSize: true },
  });
  const sizes = Object.entries(SIZE_FIELD_BY_CATEGORY).map(([category, field]) => {
    const counts = new Map<string, number>();
    let missing = 0;
    for (const p of people) {
      const v = p[field]?.trim();
      if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
      else missing++;
    }
    return { category, counts: [...counts.entries()].sort((a, b) => compareSizes(a[0], b[0])), missing };
  });

  const [pending, items] = await Promise.all([
    db.equipmentDelivery.groupBy({ by: ["category", "size"], where: { status: "PENDING", ...(siteId ? { person: { siteId } } : {}) }, _sum: { quantity: true } }),
    db.equipmentItem.findMany({ select: { id: true, category: true, size: true, stock: true, minStock: true, name: true, active: true } }),
  ]);
  const order = pending
    .map((p) => {
      const item = matchItem(items, p.category, p.size);
      const need = p._sum.quantity ?? 0;
      return { category: p.category, size: p.size ?? "—", pending: need, stock: item?.stock ?? 0, toOrder: Math.max(0, need - (item?.stock ?? 0)) };
    })
    .sort((a, b) => EQUIPMENT_CATEGORIES.indexOf(a.category as never) - EQUIPMENT_CATEGORIES.indexOf(b.category as never) || compareSizes(a.size, b.size));
  const lowStock = items.filter((i) => i.active && i.minStock > 0 && i.stock <= i.minStock);
  return { brigadiers: people.length, sizes, order, lowStock };
}

export async function equipmentSummary() {
  const [pending, items] = await Promise.all([
    db.equipmentDelivery.aggregate({ where: { status: "PENDING" }, _sum: { quantity: true }, _count: { _all: true } }),
    db.equipmentItem.findMany({ where: { active: true }, select: { stock: true, minStock: true } }),
  ]);
  return {
    pendingDeliveries: pending._count._all,
    pendingUnits: pending._sum.quantity ?? 0,
    items: items.length,
    units: items.reduce((a, i) => a + i.stock, 0),
    lowStock: items.filter((i) => i.minStock > 0 && i.stock <= i.minStock).length,
  };
}

export const deliveredOnISO = (d: Date | null) => (d ? expiryISO(d) : null);
