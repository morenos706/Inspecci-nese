import "server-only";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { BRIGADE_ALERT_DAYS, daysBetweenISO, nextBirthday, weekBucket, whenLabel } from "@/lib/brigade-alerts";
import { BRIGADE_ROLE_INFO, MEMBER_STATUS_LABELS } from "@/lib/brigade";
import { fullName } from "@/lib/validation/people";
import { addDaysISO, formatDate, todayISO } from "@/lib/utils";
import { notify } from "@/server/services/notifications.service";
import type { BrigadeRole, MemberStatus, Prisma } from "@/generated/prisma/client";
import type { PermissionCode } from "@/lib/permissions";

type Tx = Prisma.TransactionClient | typeof db;

const ACTIVE_MEMBER: Prisma.PersonWhereInput = {
  deletedAt: null,
  active: true,
  memberships: { some: { status: "ACTIVE" } },
};
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Usuarios activos con alguno de los permisos (los administradores los tienen todos). */
export async function usersWith(...codes: PermissionCode[]): Promise<string[]> {
  const users = await db.user.findMany({
    where: {
      active: true,
      deletedAt: null,
      roles: {
        some: {
          role: {
            active: true,
            permissions: { some: { permission: { code: { in: codes } } } },
          },
        },
      },
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

/**
 * Alertas programadas de la brigada (equivalentes a los avisos de SIGBE).
 * Son idempotentes gracias a `dedupeKey`: el job puede correr cada hora.
 *  - Cumpleaños a 7 días → coordinadores; el mismo día, saludo a la persona.
 *  - Certificados que vencen en ≤ 30 días (y a 7) o ya vencidos sin renovar.
 *  - Capacitaciones y simulacros en ≤ 3 días → convocados con usuario.
 *  - Compromisos del comité que vencen en ≤ 5 días o vencidos (semanal).
 *  - Dotación: entregas pendientes de más de 15 días y existencias bajas (semanal).
 *  - Formación pendiente o vencida de brigadistas activos (semanal).
 */
export async function generateBrigadeAlerts(now = new Date()) {
  const today = todayISO(now, env.APP_TIMEZONE);
  const week = weekBucket(today);
  const result = {
    birthdays: 0,
    certificates: 0,
    trainings: 0,
    drills: 0,
    commitments: 0,
    equipment: 0,
    pendingTraining: 0,
  };

  const [coordinators, trainingManagers, drillManagers, committeeManagers, equipmentManagers] = await Promise.all([
    usersWith("brigade.manage"),
    usersWith("training.manage"),
    usersWith("drills.manage"),
    usersWith("committee.manage"),
    usersWith("equipment.manage"),
  ]);

  // --- Cumpleaños --------------------------------------------------------------
  const people = await db.person.findMany({
    where: { ...ACTIVE_MEMBER, birthDate: { not: null } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      birthDate: true,
      userId: true,
    },
  });
  for (const p of people) {
    const { date, days } = nextBirthday(expiryISO(p.birthDate!), today);
    if (days > BRIGADE_ALERT_DAYS.birthday) continue;
    const name = fullName(p);
    result.birthdays += await notify({
      userIds: coordinators,
      excludeUserId: p.userId,
      type: "brigade.birthday",
      title: `Cumpleaños de ${name} ${whenLabel(days)}`,
      body: `${name} cumple años el ${formatDate(`${date}T12:00:00Z`)}. ¡No olvides felicitarle!`,
      link: `/brigade/people/${p.id}`,
      dedupeKey: `brigade.birthday:${p.id}:${date}`,
    });
    if (days === 0) {
      result.birthdays += await notify({
        userIds: [p.userId],
        type: "brigade.birthday_greeting",
        title: `¡Feliz cumpleaños, ${p.firstName}!`,
        body: "La Brigada de Emergencias te desea un excelente día. Gracias por cuidar de todos.",
        dedupeKey: `brigade.birthday_greeting:${p.id}:${date}`,
      });
    }
  }

  // --- Certificados por vencer o vencidos sin renovar --------------------------
  const horizon = expiryDateFromISO(addDaysISO(today, BRIGADE_ALERT_DAYS.certificate));
  const lookback = expiryDateFromISO(addDaysISO(today, -BRIGADE_ALERT_DAYS.certificate));
  const expiring = await db.trainingRecord.findMany({
    where: {
      status: "APPROVED",
      expiresAt: { gte: lookback, lte: horizon },
      person: ACTIVE_MEMBER,
    },
    select: {
      id: true,
      personId: true,
      course: true,
      expiresAt: true,
      person: { select: { firstName: true, lastName: true, userId: true } },
    },
  });
  if (expiring.length) {
    const others = await db.trainingRecord.findMany({
      where: {
        status: "APPROVED",
        personId: { in: [...new Set(expiring.map((r) => r.personId))] },
      },
      select: { id: true, personId: true, course: true, expiresAt: true },
    });
    for (const r of expiring) {
      const expISO = expiryISO(r.expiresAt!);
      // Renovado: otro registro aprobado del mismo curso que vence después (o no vence).
      const renewed = others.some(
        (o) => o.id !== r.id && o.personId === r.personId && norm(o.course) === norm(r.course) && (!o.expiresAt || expiryISO(o.expiresAt) > expISO),
      );
      if (renewed) continue;
      const days = daysBetweenISO(today, expISO);
      const name = fullName(r.person);
      const isExpired = days < 0;
      const stage = isExpired ? "expired" : days <= 7 ? "7" : "30";
      result.certificates += await notify({
        userIds: [r.person.userId, ...trainingManagers],
        type: isExpired ? "training.certificate_expired" : "training.certificate_expiring",
        title: isExpired ? `Certificado vencido: ${r.course} (${name})` : `El certificado de ${r.course} de ${name} vence ${whenLabel(days)}`,
        body: `Fecha de vencimiento: ${formatDate(r.expiresAt)}. Programa la recertificación para mantener la brigada habilitada.`,
        link: `/brigade/people/${r.personId}`,
        dedupeKey: `training.certificate:${r.id}:${expISO}:${stage}`,
      });
    }
  }

  // --- Capacitaciones próximas -------------------------------------------------
  const soon = (d: number) => ({
    gte: expiryDateFromISO(today),
    lte: expiryDateFromISO(addDaysISO(today, d)),
  });
  const sessions = await db.trainingSession.findMany({
    where: {
      status: { in: ["PROGRAMMED", "RESCHEDULED"] },
      date: soon(BRIGADE_ALERT_DAYS.training),
    },
    select: {
      id: true,
      name: true,
      date: true,
      time: true,
      place: true,
      participants: { select: { person: { select: { userId: true } } } },
    },
  });
  for (const s of sessions) {
    const dateISO = expiryISO(s.date);
    const where = [s.time && `a las ${s.time}`, s.place && `en ${s.place}`].filter(Boolean).join(" ");
    result.trainings += await notify({
      userIds: s.participants.map((p) => p.person.userId),
      type: "training.session_soon",
      title: `Capacitación ${whenLabel(daysBetweenISO(today, dateISO))}: ${s.name}`,
      body: `Estás convocado(a) el ${formatDate(s.date)}${where ? ` ${where}` : ""}. Confirma tu asistencia con la coordinación de la brigada.`,
      link: `/brigade/training/${s.id}`,
      dedupeKey: `training.session_soon:${s.id}:${dateISO}`,
    });
  }

  // --- Simulacros próximos -----------------------------------------------------
  const drills = await db.drill.findMany({
    where: {
      status: { in: ["PROGRAMMED", "RESCHEDULED"] },
      date: soon(BRIGADE_ALERT_DAYS.drill),
    },
    select: {
      id: true,
      name: true,
      activityType: true,
      date: true,
      time: true,
      participants: { select: { person: { select: { userId: true } } } },
    },
  });
  for (const d of drills) {
    const dateISO = expiryISO(d.date);
    result.drills += await notify({
      userIds: [...d.participants.map((p) => p.person.userId), ...drillManagers],
      type: "drill.soon",
      title: `${d.activityType} ${whenLabel(daysBetweenISO(today, dateISO))}: ${d.name}`,
      body: `Programado para el ${formatDate(d.date)}${d.time ? ` a las ${d.time}` : ""}. Revisa tu rol y el punto de encuentro.`,
      link: `/brigade/drills/${d.id}`,
      dedupeKey: `drill.soon:${d.id}:${dateISO}`,
    });
  }

  // --- Compromisos del comité --------------------------------------------------
  const commitments = await db.commitment.findMany({
    where: {
      status: { in: ["PENDING", "IN_PROGRESS"] },
      dueDate: {
        not: null,
        lte: expiryDateFromISO(addDaysISO(today, BRIGADE_ALERT_DAYS.commitment)),
      },
    },
    select: {
      id: true,
      number: true,
      description: true,
      dueDate: true,
      progress: true,
      responsibleName: true,
      responsible: {
        select: { firstName: true, lastName: true, userId: true },
      },
    },
  });
  for (const c of commitments) {
    const dueISO = expiryISO(c.dueDate!);
    const days = daysBetweenISO(today, dueISO);
    const who = c.responsible ? fullName(c.responsible) : (c.responsibleName ?? "Sin responsable");
    const overdue = days < 0;
    result.commitments += await notify({
      userIds: [c.responsible?.userId, ...(overdue ? committeeManagers : [])],
      type: overdue ? "commitment.overdue" : "commitment.due_soon",
      title: overdue
        ? `Compromiso #${c.number} vencido hace ${-days} día${days === -1 ? "" : "s"}`
        : `El compromiso #${c.number} vence ${whenLabel(days)}`,
      body: `${c.description}\nResponsable: ${who}. Avance: ${c.progress} %. Fecha límite: ${formatDate(c.dueDate)}.`,
      link: `/brigade/committee/commitments/${c.id}`,
      dedupeKey: overdue ? `commitment.overdue:${c.id}:${dueISO}:w${week}` : `commitment.due_soon:${c.id}:${dueISO}`,
    });
  }

  // --- Dotación: pendientes antiguas y existencias bajas (resumen semanal) -----
  const pendingSince = new Date(now.getTime() - BRIGADE_ALERT_DAYS.deliveryPending * 86_400_000);
  const [oldPending, items] = await Promise.all([
    db.equipmentDelivery.count({
      where: { status: "PENDING", createdAt: { lt: pendingSince } },
    }),
    db.equipmentItem.findMany({
      where: { active: true, minStock: { gt: 0 } },
      select: { name: true, size: true, stock: true, minStock: true },
    }),
  ]);
  const low = items.filter((i) => i.stock <= i.minStock); // mismo criterio que el inventario
  if (oldPending > 0 || low.length > 0) {
    const lines = [
      oldPending > 0 && `• ${oldPending} entrega(s) pendiente(s) hace más de ${BRIGADE_ALERT_DAYS.deliveryPending} días.`,
      ...low.slice(0, 6).map((i) => `• Existencias bajas: ${i.name}${i.size ? ` talla ${i.size}` : ""} (${i.stock} de ${i.minStock}).`),
      low.length > 6 && `• … y ${low.length - 6} referencia(s) más con existencias bajas.`,
    ].filter(Boolean);
    result.equipment += await notify({
      userIds: equipmentManagers,
      type: "equipment.digest",
      title: "Dotación: entregas pendientes y existencias bajas",
      body: lines.join("\n"),
      link: oldPending > 0 ? "/brigade/equipment/deliveries?status=PENDING" : "/brigade/equipment?low=1",
      dedupeKey: `equipment.digest:w${week}`,
    });
  }

  // --- Formación pendiente (resumen semanal) -----------------------------------
  const pending = await db.brigadeMember.groupBy({
    by: ["trainingStatus"],
    where: {
      role: "BRIGADIER",
      status: "ACTIVE",
      trainingStatus: { in: ["PENDING", "EXPIRED"] },
      person: { deletedAt: null, active: true },
    },
    _count: { _all: true },
  });
  const pendingCount = pending.find((p) => p.trainingStatus === "PENDING")?._count._all ?? 0;
  const expiredCount = pending.find((p) => p.trainingStatus === "EXPIRED")?._count._all ?? 0;
  if (pendingCount + expiredCount > 0) {
    result.pendingTraining += await notify({
      userIds: trainingManagers,
      type: "training.pending_digest",
      title: `Formación: ${pendingCount} brigadista(s) pendiente(s) y ${expiredCount} con certificación vencida`,
      body: "Revisa la lista de formación pendiente y programa las capacitaciones necesarias.",
      link: "/brigade/training/pending",
      dedupeKey: `training.pending_digest:w${week}`,
    });
  }

  return result;
}

/** Bienvenida a la brigada (al vincular a una persona con usuario). */
export async function notifyMemberWelcome(member: { id: string; code: string; role: BrigadeRole; personId: string }, actorId: string, tx: Tx) {
  const person = await tx.person.findUnique({
    where: { id: member.personId },
    select: { firstName: true, userId: true },
  });
  if (!person?.userId) return 0;
  const role = BRIGADE_ROLE_INFO[member.role].label.toLowerCase();
  return notify(
    {
      userIds: [person.userId],
      excludeUserId: actorId,
      type: "brigade.welcome",
      title: `¡Bienvenido(a), ${person.firstName}! Ya eres ${role}`,
      body: `Quedaste registrado(a) como ${role} con el código ${member.code}. Consulta tu hoja de vida, formación y dotación en la aplicación.`,
      link: `/brigade/people/${member.personId}`,
      dedupeKey: `brigade.welcome:${member.id}`,
    },
    tx,
  );
}

/** Cambio de estado de un integrante → la persona y los coordinadores. */
export async function notifyMemberStatus(
  member: { id: string; code: string; role: BrigadeRole; personId: string },
  from: MemberStatus,
  to: MemberStatus,
  reason: string | null,
  actorId: string,
  tx: Tx,
) {
  const [person, coordinators] = await Promise.all([
    tx.person.findUnique({
      where: { id: member.personId },
      select: { firstName: true, lastName: true, userId: true },
    }),
    usersWith("brigade.manage"),
  ]);
  if (!person) return 0;
  const role = BRIGADE_ROLE_INFO[member.role].label.toLowerCase();
  return notify(
    {
      userIds: [person.userId, ...coordinators],
      excludeUserId: actorId,
      type: "brigade.status_change",
      title: `${fullName(person)} (${member.code}): ${MEMBER_STATUS_LABELS[from]} → ${MEMBER_STATUS_LABELS[to]}`,
      body: `Cambio de estado como ${role}.${reason ? `\nMotivo: ${reason}` : ""}`,
      link: `/brigade/people/${member.personId}`,
    },
    tx,
  );
}
