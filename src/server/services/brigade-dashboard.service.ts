import "server-only";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { nextBirthday } from "@/lib/brigade-alerts";
import { fullName } from "@/lib/validation/people";
import { addDaysISO, todayISO } from "@/lib/utils";
import type { BrigadeRole } from "@/generated/prisma/client";
import type { TrainingStatus } from "@/lib/brigade";
import type { CurrentUser } from "@/server/auth/current-user";
import type { PermissionCode } from "@/lib/permissions";

const HORIZON_DAYS = 30;

export interface UpcomingActivity {
  kind: "training" | "drill" | "meeting";
  id: string;
  name: string;
  date: string;
  time: string | null;
  href: string;
}

/**
 * Tablero de la brigada: integrantes, estado de formación, próximas
 * actividades (30 días), compromisos, dotación, cumpleaños y certificados.
 * Cada bloque se consulta solo si el usuario tiene permiso para verlo.
 */
export async function brigadeDashboard(user: CurrentUser) {
  const can = (...codes: PermissionCode[]) => codes.some((c) => user.permissions.has(c));
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const todayNoon = expiryDateFromISO(today);
  const horizon = expiryDateFromISO(addDaysISO(today, HORIZON_DAYS));
  const yearStart = expiryDateFromISO(`${today.slice(0, 4)}-01-01`);
  const activeMember = {
    deletedAt: null,
    active: true,
    memberships: { some: { status: "ACTIVE" as const } },
  };

  const [byRole, training, sessions, drills, meetings, commitments, equipment, birthdays, certificates, yearly] = await Promise.all([
    db.brigadeMember.groupBy({
      by: ["role"],
      where: { status: "ACTIVE", person: { deletedAt: null, active: true } },
      _count: { _all: true },
    }),
    can("training.read", "training.manage")
      ? db.brigadeMember.groupBy({
          by: ["trainingStatus"],
          where: {
            role: "BRIGADIER",
            status: "ACTIVE",
            person: { deletedAt: null, active: true },
          },
          _count: { _all: true },
        })
      : null,
    can("training.read", "training.manage")
      ? db.trainingSession.findMany({
          where: {
            status: { in: ["PROGRAMMED", "RESCHEDULED"] },
            date: { gte: todayNoon, lte: horizon },
          },
          select: { id: true, name: true, date: true, time: true },
          orderBy: { date: "asc" },
          take: 10,
        })
      : [],
    can("drills.read", "drills.manage")
      ? db.drill.findMany({
          where: {
            status: { in: ["PROGRAMMED", "RESCHEDULED"] },
            date: { gte: todayNoon, lte: horizon },
          },
          select: { id: true, name: true, date: true, time: true },
          orderBy: { date: "asc" },
          take: 10,
        })
      : [],
    can("committee.read", "committee.manage")
      ? db.committeeMeeting.findMany({
          where: { date: { gte: todayNoon, lte: horizon } },
          select: { id: true, topic: true, date: true, time: true },
          orderBy: { date: "asc" },
          take: 10,
        })
      : [],
    can("committee.read", "committee.manage")
      ? Promise.all([
          db.commitment.count({
            where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
          }),
          db.commitment.count({
            where: {
              status: { in: ["PENDING", "IN_PROGRESS"] },
              dueDate: { lt: todayNoon },
            },
          }),
        ])
      : null,
    can("equipment.read", "equipment.manage")
      ? Promise.all([
          db.equipmentDelivery.count({ where: { status: "PENDING" } }),
          db.equipmentItem.findMany({
            where: { active: true, minStock: { gt: 0 } },
            select: { stock: true, minStock: true },
          }),
        ])
      : null,
    // La fecha de nacimiento es un dato sensible: solo con permiso (se muestra día y mes).
    can("people.read.sensitive", "brigade.manage")
      ? db.person.findMany({
          where: { ...activeMember, birthDate: { not: null } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            birthDate: true,
          },
        })
      : [],
    can("training.read", "training.manage")
      ? db.trainingRecord.findMany({
          where: {
            status: "APPROVED",
            expiresAt: { gte: todayNoon, lte: horizon },
            person: activeMember,
          },
          select: {
            id: true,
            course: true,
            expiresAt: true,
            person: { select: { id: true, firstName: true, lastName: true } },
          },
          orderBy: { expiresAt: "asc" },
          take: 10,
        })
      : [],
    Promise.all([
      can("training.read", "training.manage")
        ? db.trainingSession.count({
            where: { status: "DONE", date: { gte: yearStart } },
          })
        : null,
      can("drills.read", "drills.manage")
        ? db.drill.count({
            where: { status: "DONE", date: { gte: yearStart } },
          })
        : null,
    ]),
  ]);

  const members = Object.fromEntries(byRole.map((r) => [r.role, r._count._all])) as Partial<Record<BrigadeRole, number>>;
  const trainingCounts = training
    ? (Object.fromEntries(training.map((t) => [t.trainingStatus ?? "NONE", t._count._all])) as Partial<Record<TrainingStatus | "NONE", number>>)
    : null;
  const upcoming: UpcomingActivity[] = [
    ...sessions.map((s) => ({
      kind: "training" as const,
      id: s.id,
      name: s.name,
      date: expiryISO(s.date),
      time: s.time,
      href: `/brigade/training/${s.id}`,
    })),
    ...drills.map((d) => ({
      kind: "drill" as const,
      id: d.id,
      name: d.name,
      date: expiryISO(d.date),
      time: d.time,
      href: `/brigade/drills/${d.id}`,
    })),
    ...meetings.map((m) => ({
      kind: "meeting" as const,
      id: m.id,
      name: m.topic,
      date: expiryISO(m.date),
      time: m.time,
      href: `/brigade/committee/${m.id}`,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""))
    .slice(0, 10);

  const upcomingBirthdays = birthdays
    .map((p) => ({
      id: p.id,
      name: fullName(p),
      ...nextBirthday(expiryISO(p.birthDate!), today),
    }))
    .filter((b) => b.days <= HORIZON_DAYS)
    .sort((a, b) => a.days - b.days)
    .slice(0, 10);

  return {
    today,
    horizonDays: HORIZON_DAYS,
    members: {
      brigadiers: members.BRIGADIER ?? 0,
      coordinators: members.EVAC_COORDINATOR ?? 0,
      committee: members.COMMITTEE ?? 0,
    },
    training: trainingCounts,
    upcoming,
    commitments: commitments ? { open: commitments[0], overdue: commitments[1] } : null,
    equipment: equipment
      ? {
          pending: equipment[0],
          lowStock: equipment[1].filter((i) => i.stock <= i.minStock).length,
        }
      : null,
    birthdays: can("people.read.sensitive", "brigade.manage") ? upcomingBirthdays : null,
    certificates: certificates.map((c) => ({
      id: c.id,
      course: c.course,
      expiresAt: expiryISO(c.expiresAt!),
      personId: c.person.id,
      personName: fullName(c.person),
    })),
    year: { trainings: yearly[0], drills: yearly[1] },
  };
}
