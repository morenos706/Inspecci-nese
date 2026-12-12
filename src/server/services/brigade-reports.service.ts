import "server-only";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { expiryISO } from "@/lib/expiry";
import { ageOn, BRIGADE_ROLE_INFO, BRIGADE_ROLES, MEMBER_STATUS_LABELS, TRAINING_STATUS_LABELS, type TrainingStatus } from "@/lib/brigade";
import { COMMITMENT_STATUS_LABELS } from "@/lib/committee";
import { DRILL_STATUS_LABELS } from "@/lib/drills";
import { DELIVERY_STATUS_LABELS } from "@/lib/equipment";
import { RECORD_STATUS_LABELS } from "@/lib/training";
import { fullName } from "@/lib/validation/people";
import { formatDate, todayISO } from "@/lib/utils";
import type { BrigadeRole } from "@/generated/prisma/client";
import type { CurrentUser } from "@/server/auth/current-user";
import type { ReportColumn, ReportSection, TableReport } from "@/server/reports/types";
import { canSeeSensitive, getPerson, maskDocument } from "@/server/services/people.service";
import { memberships } from "@/server/services/brigade.service";
import { personRecords } from "@/server/services/training.service";
import { personDrills } from "@/server/services/drills.service";
import { personCommitments } from "@/server/services/committee.service";
import { personDeliveries } from "@/server/services/equipment.service";

const d = (v: Date | null | undefined) => (v ? formatDate(v) : "");
const yesNo = (v: boolean | null) => (v === null ? "" : v ? "Sí" : "No");
const trainingLabel = (s: string | null) => (s ? (TRAINING_STATUS_LABELS[s as TrainingStatus] ?? s) : "");

/**
 * Consolidado de la brigada: una hoja por rol con los datos de la persona y
 * del rol. Los datos sensibles (documento completo, RH, contacto de
 * emergencia) solo se incluyen con people.read.sensitive.
 */
export async function buildBrigadeRoster(user: CurrentUser, role?: BrigadeRole, includeInactive = false): Promise<TableReport> {
  const sensitive = canSeeSensitive(user);
  const members = await db.brigadeMember.findMany({
    where: {
      ...(role ? { role } : {}),
      ...(includeInactive ? {} : { status: "ACTIVE" }),
      person: { deletedAt: null },
    },
    orderBy: [{ role: "asc" }, { code: "asc" }],
    include: {
      person: {
        include: {
          site: { select: { name: true } },
          process: { select: { name: true } },
        },
      },
      substitute: { select: { code: true } },
    },
  });

  const base: ReportColumn[] = [
    { header: "Código", width: 9 },
    { header: "Nombre", width: 22 },
    { header: "Documento", width: 12 },
    { header: "Estado", width: 9 },
    { header: "Sede", width: 14 },
    { header: "Proceso / área", width: 16 },
    { header: "Cargo", width: 16 },
    { header: "Celular", width: 12 },
    { header: "Correo", width: 22 },
  ];
  const extra: Record<BrigadeRole, ReportColumn[]> = {
    BRIGADIER: [
      { header: "Tipo de brigada", width: 16 },
      { header: "Especialidad", width: 14 },
      { header: "Nivel", width: 10 },
      { header: "Formación", width: 10 },
    ],
    EVAC_COORDINATOR: [
      { header: "Área asignada", width: 16 },
      { header: "Zona", width: 14 },
      { header: "Punto de encuentro", width: 16 },
      { header: "Personas a cargo", width: 8, align: "right" },
      { header: "Suplente", width: 10 },
    ],
    COMMITTEE: [
      { header: "Rol en el comité", width: 18 },
      { header: "Responsabilidades", width: 28 },
    ],
  };
  const sensitiveCols: ReportColumn[] = sensitive
    ? [
        { header: "RH", width: 5 },
        { header: "EPS", width: 12 },
        { header: "Contacto de emergencia", width: 18 },
        { header: "Teléfono de emergencia", width: 12 },
      ]
    : [];

  const sections: ReportSection[] = BRIGADE_ROLES.filter((r) => !role || r === role).map((r) => ({
    heading: BRIGADE_ROLE_INFO[r].plural,
    columns: [...base, ...extra[r], ...sensitiveCols],
    rows: members
      .filter((m) => m.role === r)
      .map((m) => {
        const p = m.person;
        const roleCells =
          r === "BRIGADIER"
            ? [m.brigadeType, m.specialty, m.trainingLevel, trainingLabel(m.trainingStatus)]
            : r === "EVAC_COORDINATOR"
              ? [m.assignedArea, m.responsibilityZone, m.meetingPoint, m.peopleInCharge, m.substitute?.code ?? m.substituteName]
              : [m.committeeRole, m.responsibilities];
        return [
          m.code,
          fullName(p),
          sensitive ? `${p.documentType ?? ""} ${p.documentNumber}`.trim() : maskDocument(p.documentNumber),
          MEMBER_STATUS_LABELS[m.status],
          p.site?.name ?? "",
          p.process?.name ?? p.department ?? "",
          p.jobTitle ?? "",
          p.mobile ?? "",
          p.corporateEmail ?? "",
          ...roleCells.map((c) => c ?? ""),
          ...(sensitive ? [p.bloodType ?? "", p.eps ?? "", p.emergencyContact ?? "", p.emergencyPhone ?? ""] : []),
        ];
      }),
  }));

  const count = (r: BrigadeRole) => members.filter((m) => m.role === r).length;
  return {
    fileName: `consolidado-brigada-${todayISO(new Date(), env.APP_TIMEZONE)}`,
    title: role ? `Consolidado · ${BRIGADE_ROLE_INFO[role].plural}` : "Consolidado de la brigada de emergencias",
    subtitle: includeInactive ? "Todos los estados" : "Integrantes activos",
    summary: BRIGADE_ROLES.filter((r) => !role || r === role).map((r) => [BRIGADE_ROLE_INFO[r].plural, String(count(r))]),
    sections,
    landscape: true,
  };
}

/** Hoja de vida de una persona: datos, roles, formación, simulacros, compromisos y dotación. */
export async function buildPersonCv(personId: string, user: CurrentUser): Promise<TableReport> {
  const sensitive = canSeeSensitive(user);
  const [p, roles, records, drills, commitments, deliveries] = await Promise.all([
    getPerson(personId),
    memberships(personId),
    personRecords(personId),
    personDrills(personId),
    personCommitments(personId),
    personDeliveries(personId),
  ]);
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const age = sensitive ? ageOn(p.birthDate, today) : null;

  const summary: [string, string][] = [
    ["Documento", sensitive ? `${p.documentType ?? ""} ${p.documentNumber}`.trim() : maskDocument(p.documentNumber)],
    ...(sensitive
      ? ([["Fecha de nacimiento", p.birthDate ? `${d(p.birthDate)}${age !== null ? ` (${age} años)` : ""}` : "—"]] as [string, string][])
      : []),
    ["Empresa", p.company ?? "—"],
    ["Sede", p.site?.name ?? "—"],
    ["Proceso / área", p.process?.name ?? p.department ?? "—"],
    ["Cargo", p.jobTitle ?? "—"],
    ["Jefe inmediato", p.bossName ?? "—"],
    ["Fecha de ingreso", d(p.hireDate) || "—"],
    ["Tipo de contrato", p.contractType ?? "—"],
    ["Estado laboral", p.employmentStatus ?? "—"],
    ["Celular", p.mobile ?? "—"],
    ["Extensión", p.extension ?? "—"],
    ["Correo corporativo", p.corporateEmail ?? "—"],
    ...(sensitive
      ? ([
          ["Correo personal", p.personalEmail ?? "—"],
          ["RH", p.bloodType ?? "—"],
          ["EPS", p.eps ?? "—"],
          ["ARL", p.arl ?? "—"],
          ["Contacto de emergencia", p.emergencyContact ?? "—"],
          ["Teléfono de emergencia", p.emergencyPhone ?? "—"],
          ["Restricciones médicas", p.medicalRestrictions ?? "Ninguna registrada"],
        ] as [string, string][])
      : []),
    [
      "Tallas",
      [
        ["Camiseta", p.shirtSize],
        ["Pantalón", p.pantsSize],
        ["Botas", p.bootSize],
        ["Chaqueta", p.jacketSize],
        ["Chaleco", p.vestSize],
        ["Casco", p.helmetSize],
        ["Guantes", p.gloveSize],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => `${k} ${v}`)
        .join(" · ") || "—",
    ],
  ];

  const all: ReportSection[] = [
    {
      heading: "Roles en la brigada",
      columns: [
        { header: "Código", width: 9 },
        { header: "Rol", width: 18 },
        { header: "Estado", width: 9 },
        { header: "Vinculación", width: 10 },
        { header: "Detalle", width: 30 },
        { header: "Formación", width: 10 },
      ],
      rows: roles.map((m) => [
        m.code,
        BRIGADE_ROLE_INFO[m.role].label,
        MEMBER_STATUS_LABELS[m.status],
        d(m.joinedAt),
        [m.brigadeType, m.specialty, m.assignedArea, m.meetingPoint, m.committeeRole].filter(Boolean).join(" · "),
        trainingLabel(m.trainingStatus),
      ]),
    },
    {
      heading: "Formación",
      columns: [
        { header: "Curso", width: 26 },
        { header: "Fecha", width: 10 },
        { header: "Horas", width: 6, align: "right" },
        { header: "Institución", width: 16 },
        { header: "Estado", width: 10 },
        { header: "Vence", width: 10 },
      ],
      rows: records.map((r) => [
        r.course,
        d(r.date),
        r.hours ?? "",
        r.institution ?? "",
        RECORD_STATUS_LABELS[r.status],
        r.expiresAt ? `${d(r.expiresAt)}${r.status === "APPROVED" && expiryISO(r.expiresAt) < today ? " (vencido)" : ""}` : "",
      ]),
    },
    {
      heading: "Simulacros",
      columns: [
        { header: "Actividad", width: 26 },
        { header: "Tipo", width: 14 },
        { header: "Fecha", width: 10 },
        { header: "Estado", width: 10 },
        { header: "Rol", width: 14 },
        { header: "Asistió", width: 7 },
      ],
      rows: drills.map((x) => [
        x.drill.name,
        x.drill.activityType,
        d(x.drill.date),
        DRILL_STATUS_LABELS[x.drill.status],
        x.role ?? "",
        yesNo(x.attended),
      ]),
    },
    {
      heading: "Compromisos del comité",
      columns: [
        { header: "N.º", width: 6 },
        { header: "Compromiso", width: 34 },
        { header: "Fecha límite", width: 10 },
        { header: "Estado", width: 10 },
        { header: "Avance", width: 7, align: "right" },
      ],
      rows: commitments.map((c) => [c.number, c.description, d(c.dueDate), COMMITMENT_STATUS_LABELS[c.status], `${c.progress} %`]),
    },
    {
      heading: "Dotación",
      columns: [
        { header: "Elemento", width: 18 },
        { header: "Talla", width: 8 },
        { header: "Cantidad", width: 8, align: "right" },
        { header: "Estado", width: 10 },
        { header: "Entregado", width: 10 },
      ],
      rows: deliveries.map((x) => [x.category, x.size ?? "", x.quantity, DELIVERY_STATUS_LABELS[x.status], d(x.deliveredOn)]),
    },
  ];
  const sections = all.filter((s) => s.rows.length > 0);

  return {
    fileName: `hoja-de-vida-${fullName(p)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`,
    title: `Hoja de vida · ${fullName(p)}`,
    subtitle: roles.length ? roles.map((m) => `${m.code} ${BRIGADE_ROLE_INFO[m.role].label}`).join(" · ") : "Sin roles en la brigada",
    summary,
    sections,
    landscape: false,
  };
}
