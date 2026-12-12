import "server-only";
import ExcelJS from "exceljs";
import { db } from "@/server/db";
import { env } from "@/lib/env";
import { audit, diff } from "@/server/audit";
import { DomainError } from "@/server/errors";
import { expiryDateFromISO, expiryISO } from "@/lib/expiry";
import { BRIGADE_ROLE_INFO, BRIGADE_ROLES, nextMemberCode, OPTIONS } from "@/lib/brigade";
import { cellText, findByCodeOrName, normalizeKey, parseDateCell } from "@/lib/import-parsing";
import { parseYesNo, splitOptions } from "@/lib/import-questions";
import { DOCUMENT_TYPES, personSchema, SENSITIVE_PERSON_FIELDS, type PersonInput } from "@/lib/validation/people";
import { todayISO } from "@/lib/utils";
import type { BrigadeRole } from "@/generated/prisma/client";
import { auditCtx, type ServiceContext } from "@/server/services/context";
import { addDropdown, addTemplateSheet, isExampleRow, readSheet, type RowIssue, type SheetColumn } from "@/server/services/import-sheets";
import { comparablePerson, personData, pickPersonFields } from "@/server/services/people.service";
import { parseBrigadeRole, parseDocumentType } from "@/lib/import-people";
import { notifyMemberWelcome } from "@/server/services/brigade-alerts.service";

export const MAX_PEOPLE_ROWS = 2000;

/** Columnas de la hoja «Personas» (el * indica obligatorio). */
export const PEOPLE_COLUMNS = [
  { key: "tipo documento", header: "Tipo documento", width: 10 },
  { key: "documento", header: "Documento*", width: 16 },
  { key: "nombres", header: "Nombres*", width: 20 },
  { key: "apellidos", header: "Apellidos*", width: 20 },
  { key: "fecha nacimiento", header: "Fecha nacimiento", width: 14 },
  { key: "correo corporativo", header: "Correo corporativo", width: 28 },
  { key: "correo personal", header: "Correo personal", width: 26 },
  { key: "celular", header: "Celular", width: 14 },
  { key: "extension", header: "Extensión", width: 10 },
  { key: "empresa", header: "Empresa", width: 18 },
  { key: "sede", header: "Sede", width: 20 },
  { key: "proceso", header: "Proceso / área", width: 20 },
  { key: "area", header: "Departamento", width: 18 },
  { key: "cargo", header: "Cargo", width: 22 },
  { key: "jefe", header: "Jefe inmediato", width: 22 },
  { key: "fecha ingreso", header: "Fecha ingreso", width: 14 },
  { key: "tipo contrato", header: "Tipo contrato", width: 18 },
  { key: "estado laboral", header: "Estado laboral", width: 14 },
  { key: "rh", header: "RH", width: 6 },
  { key: "eps", header: "EPS", width: 16 },
  { key: "arl", header: "ARL", width: 16 },
  { key: "contacto emergencia", header: "Contacto emergencia", width: 24 },
  { key: "telefono emergencia", header: "Teléfono emergencia", width: 16 },
  { key: "restricciones medicas", header: "Restricciones médicas", width: 26 },
  { key: "talla camiseta", header: "Talla camiseta", width: 10 },
  { key: "talla pantalon", header: "Talla pantalón", width: 10 },
  { key: "talla botas", header: "Talla botas", width: 10 },
  { key: "talla chaqueta", header: "Talla chaqueta", width: 10 },
  { key: "talla chaleco", header: "Talla chaleco", width: 10 },
  { key: "talla casco", header: "Talla casco", width: 10 },
  { key: "talla guantes", header: "Talla guantes", width: 10 },
  { key: "activo", header: "Activo", width: 8 },
  {
    key: "roles brigada",
    header: "Roles en la brigada (separados por /)",
    width: 30,
  },
  { key: "tipo brigada", header: "Tipo de brigada", width: 22 },
  { key: "rol comite", header: "Rol en el comité", width: 22 },
  { key: "area asignada", header: "Área asignada (coordinador)", width: 22 },
  { key: "fecha vinculacion", header: "Fecha vinculación", width: 14 },
  { key: "observaciones", header: "Observaciones", width: 30 },
] as const satisfies readonly SheetColumn[];

type Key = (typeof PEOPLE_COLUMNS)[number]["key"];

/** Columna de texto → campo de la ficha. */
const TEXT_FIELDS: [Key, keyof PersonInput][] = [
  ["nombres", "firstName"],
  ["apellidos", "lastName"],
  ["correo corporativo", "corporateEmail"],
  ["correo personal", "personalEmail"],
  ["celular", "mobile"],
  ["extension", "extension"],
  ["empresa", "company"],
  ["area", "department"],
  ["cargo", "jobTitle"],
  ["jefe", "bossName"],
  ["tipo contrato", "contractType"],
  ["estado laboral", "employmentStatus"],
  ["rh", "bloodType"],
  ["eps", "eps"],
  ["arl", "arl"],
  ["contacto emergencia", "emergencyContact"],
  ["telefono emergencia", "emergencyPhone"],
  ["restricciones medicas", "medicalRestrictions"],
  ["talla camiseta", "shirtSize"],
  ["talla pantalon", "pantsSize"],
  ["talla botas", "bootSize"],
  ["talla chaqueta", "jacketSize"],
  ["talla chaleco", "vestSize"],
  ["talla casco", "helmetSize"],
  ["talla guantes", "gloveSize"],
  ["observaciones", "notes"],
];
const DATE_FIELDS: [Key, "birthDate" | "hireDate"][] = [
  ["fecha nacimiento", "birthDate"],
  ["fecha ingreso", "hireDate"],
];

const FIELD_LABELS: Partial<Record<keyof PersonInput, string>> = {
  documentNumber: "Documento",
  firstName: "Nombres",
  lastName: "Apellidos",
  corporateEmail: "Correo corporativo",
  personalEmail: "Correo personal",
  mobile: "Celular",
  emergencyPhone: "Teléfono emergencia",
  birthDate: "Fecha nacimiento",
  hireDate: "Fecha ingreso",
};

const SENSITIVE = new Set<string>(SENSITIVE_PERSON_FIELDS.filter((f) => f !== "documentNumber"));

const normalizeDoc = (v: string) => v.replace(/[.\s]/g, "").toUpperCase();

// ---------------------------------------------------------------------------
// Plantilla
// ---------------------------------------------------------------------------

export async function buildPeopleTemplate(): Promise<Buffer> {
  const [sites, processes] = await Promise.all([
    db.site.findMany({
      where: { deletedAt: null },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    db.process.findMany({
      where: { deletedAt: null, active: true },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Brigada y Emergencias · Prebel";
  const help = wb.addWorksheet("Instrucciones");
  help.columns = [{ width: 120 }];
  [
    "CARGA MASIVA DE PERSONAS E INTEGRANTES DE LA BRIGADA",
    "",
    "Una fila por persona. No cambies los encabezados. Las columnas con * son obligatorias. Fechas en formato dd/mm/aaaa.",
    "",
    "PERSONAS: se identifican por el número de documento.",
    "   · Si el documento NO existe, se crea la persona con los datos de la fila.",
    "   · Si YA existe, solo se actualizan las celdas que tengan valor: las vacías conservan lo guardado (nada se borra).",
    "   · Si el correo corporativo coincide con un usuario sin persona enlazada, se enlaza automáticamente.",
    "   · Los datos de salud y contacto de emergencia solo se importan si tienes permiso para ver datos sensibles.",
    "",
    "ROLES EN LA BRIGADA (opcional): Brigadista, Coordinador de evacuación y/o Comité, separados por / .",
    "   · Se vincula a la persona con cada rol que aún no tenga y se le asigna el siguiente código (BRG-001, CEV-001, CME-001).",
    "   · Los roles que ya tiene se conservan sin cambios (edítalos desde la ficha del integrante).",
    "   · Para el comité, «Rol en el comité» es obligatorio (Presidente, Secretario(a), Miembro…).",
    "   · «Tipo de brigada» aplica a brigadistas y «Área asignada» a coordinadores de evacuación.",
    "",
    "Al subir el archivo verás una vista previa con los errores por fila; solo se importa cuando todo está correcto, en una sola operación.",
  ].forEach((line, i) => {
    const row = help.addRow([line]);
    if (i === 0) row.font = { bold: true, size: 14 };
  });

  const ws = addTemplateSheet(wb, "Personas", PEOPLE_COLUMNS, {
    "tipo documento": "CC",
    documento: "1036555123",
    nombres: "Carlos",
    apellidos: "Ramírez Soto",
    "fecha nacimiento": "15/04/1990",
    "correo corporativo": "carlos.ramirez@miempresa.com",
    celular: "3001234567",
    sede: sites[0]?.name ?? "Sede Principal",
    proceso: processes[0]?.name ?? "",
    cargo: "Operario",
    rh: "O+",
    "talla camiseta": "L",
    "talla botas": "41",
    activo: "Sí",
    "roles brigada": "Brigadista",
    "tipo brigada": "Integral",
    observaciones: "Fila de ejemplo: bórrala o reemplázala",
  });

  const lists = wb.addWorksheet("Listas");
  const listColumns: [string, readonly string[]][] = [
    ["Sedes", sites.map((s) => s.name)],
    ["Procesos", processes.map((p) => p.name)],
    ["Tipo documento", DOCUMENT_TYPES],
    ["Roles en la brigada", BRIGADE_ROLES.map((r) => BRIGADE_ROLE_INFO[r].label)],
    ["Tipo de brigada", OPTIONS.brigadeType],
    ["Rol en el comité", OPTIONS.committeeRole],
    ["RH", OPTIONS.bloodType],
    ["Estado laboral", OPTIONS.employmentStatus],
    ["Tipo contrato", OPTIONS.contractType],
    ["Sí / No", ["Sí", "No"]],
  ];
  listColumns.forEach(([title, values], c) => {
    lists.getColumn(c + 1).width = 30;
    lists.getCell(1, c + 1).value = title;
    lists.getCell(1, c + 1).font = { bold: true };
    values.forEach((v, r) => (lists.getCell(r + 2, c + 1).value = v));
  });
  const range = (c: number, count: number) => {
    const col = String.fromCharCode(65 + c);
    return `Listas!$${col}$2:$${col}$${Math.max(2, count + 1)}`;
  };
  addDropdown(ws, "sede", range(0, sites.length));
  addDropdown(ws, "proceso", range(1, processes.length));
  addDropdown(ws, "tipo documento", range(2, DOCUMENT_TYPES.length));
  addDropdown(ws, "tipo brigada", range(4, OPTIONS.brigadeType.length));
  addDropdown(ws, "rol comite", range(5, OPTIONS.committeeRole.length));
  addDropdown(ws, "rh", range(6, OPTIONS.bloodType.length));
  addDropdown(ws, "estado laboral", range(7, OPTIONS.employmentStatus.length));
  addDropdown(ws, "tipo contrato", range(8, OPTIONS.contractType.length));
  addDropdown(ws, "activo", range(9, 2));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------------------
// Análisis (vista previa)
// ---------------------------------------------------------------------------

interface MemberPlan {
  role: BrigadeRole;
  joinedAt: string | null;
  brigadeType: string | null;
  committeeRole: string | null;
  assignedArea: string | null;
}

interface PersonPlan {
  row: number;
  existingId: string | null;
  input: PersonInput;
  members: MemberPlan[];
}

export interface PeoplePreview {
  sections: { key: string; title: string; rows: RowIssue[] }[];
  summary: { create: number; update: number; errors: number; rows: number };
}

export async function analyzePeopleImport(buffer: Buffer | ArrayBuffer, ctx: ServiceContext) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as ArrayBuffer);
  } catch {
    throw new DomainError("El archivo no es un Excel (.xlsx) válido.");
  }
  if (!wb.worksheets.some((w) => normalizeKey(w.name) === "personas")) {
    throw new DomainError("El archivo no tiene la hoja «Personas». Descarga la plantilla y vuelve a intentarlo.");
  }
  const rows = readSheet(wb, "Personas", PEOPLE_COLUMNS).filter((r) => !isExampleRow(r.values.observaciones));
  if (rows.length === 0) throw new DomainError("La hoja «Personas» no tiene filas para importar.");
  if (rows.length > MAX_PEOPLE_ROWS) throw new DomainError(`El archivo supera el máximo de ${MAX_PEOPLE_ROWS} filas.`);

  const canSensitive = ctx.user.permissions.has("people.read.sensitive");
  const canBrigade = ctx.user.permissions.has("brigade.manage");
  const docs = rows.map((r) => normalizeDoc(cellText(r.values.documento))).filter(Boolean);
  const emails = rows.map((r) => cellText(r.values["correo corporativo"]).toLowerCase()).filter(Boolean);

  const [sites, processes, existing, users] = await Promise.all([
    db.site.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
    }),
    db.process.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
    }),
    db.person.findMany({
      where: { documentNumber: { in: docs } },
      include: { memberships: { select: { role: true, code: true } } },
    }),
    emails.length
      ? db.user.findMany({
          where: { deletedAt: null, email: { in: emails }, person: null },
          select: { id: true, email: true, name: true },
        })
      : [],
  ]);

  const issues: RowIssue[] = [];
  const memberIssues: RowIssue[] = [];
  const plans: PersonPlan[] = [];
  const seenDocs = new Set<string>();
  const claimedUsers = new Set<string>();

  for (const { row, values } of rows) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const v = (k: Key) => cellText(values[k]);
    const doc = normalizeDoc(v("documento"));
    if (!doc) errors.push("Falta el documento");
    else if (seenDocs.has(doc)) errors.push("Documento repetido en el archivo");
    seenDocs.add(doc);

    const current = existing.find((p) => p.documentNumber === doc);
    if (current?.deletedAt) errors.push("La persona con ese documento fue eliminada: restáurala antes de importar");

    // Base: lo guardado (si existe); encima, solo las celdas con valor.
    const base = current ? pickPersonFields(current) : null;
    const candidate: Record<string, unknown> = base
      ? Object.fromEntries(Object.entries(base).map(([k, val]) => [k, val instanceof Date ? expiryISO(val) : val === null ? undefined : val]))
      : {};
    candidate.documentNumber = doc || v("documento");
    let ignoredSensitive = false;

    const docType = parseDocumentType(v("tipo documento"));
    if (docType === null) errors.push(`Tipo de documento «${v("tipo documento")}» no válido (CC, CE, TI, PA, PPT)`);
    else if (docType) candidate.documentType = docType;

    for (const [key, field] of TEXT_FIELDS) {
      const text = v(key);
      if (!text) continue;
      if (SENSITIVE.has(field) && !canSensitive) {
        ignoredSensitive = true;
        continue;
      }
      candidate[field] = text;
    }
    for (const [key, field] of DATE_FIELDS) {
      try {
        const iso = parseDateCell(values[key]);
        if (!iso) continue;
        if (SENSITIVE.has(field) && !canSensitive) {
          ignoredSensitive = true;
          continue;
        }
        candidate[field] = iso;
      } catch (e) {
        errors.push(`${FIELD_LABELS[field]}: ${(e as Error).message}`);
      }
    }
    if (ignoredSensitive) warnings.push("Se ignoran los datos sensibles (salud, nacimiento, contacto de emergencia): no tienes permiso");

    if (v("sede")) {
      const site = findByCodeOrName(sites, v("sede"));
      if (!site) errors.push(`Sede «${v("sede")}» no existe`);
      else candidate.siteId = site.id;
    }
    if (v("proceso")) {
      const process = findByCodeOrName(processes, v("proceso"));
      if (!process) errors.push(`Proceso «${v("proceso")}» no existe`);
      else candidate.processId = process.id;
    }
    const active = parseYesNo(v("activo"), current ? current.active : true);
    if (active === null) errors.push("Activo: escribe Sí o No");
    candidate.active = active ?? true;

    // Enlace automático con un usuario por correo corporativo.
    if (!candidate.userId && candidate.corporateEmail) {
      const email = String(candidate.corporateEmail).toLowerCase();
      const user = users.find((u) => u.email === email);
      if (user && !claimedUsers.has(user.id)) {
        candidate.userId = user.id;
        claimedUsers.add(user.id);
        warnings.push(`Se enlazará con el usuario ${user.name}`);
      }
    }

    const parsed = personSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "") as keyof PersonInput;
        errors.push(`${FIELD_LABELS[field] ?? field}: ${issue.message}`);
      }
    }

    // Roles en la brigada
    const members: MemberPlan[] = [];
    let joinedAt: string | null = null;
    try {
      joinedAt = parseDateCell(values["fecha vinculacion"]);
    } catch (e) {
      errors.push(`Fecha vinculación: ${(e as Error).message}`);
    }
    for (const r of splitOptions(v("roles brigada"))) {
      const role = parseBrigadeRole(r);
      if (!role) {
        errors.push(`Rol «${r}» no válido (Brigadista, Coordinador de evacuación o Comité)`);
        continue;
      }
      const has = current?.memberships.find((m) => m.role === role);
      if (has) {
        warnings.push(`Ya es ${BRIGADE_ROLE_INFO[role].label.toLowerCase()} (${has.code}): se conserva`);
        continue;
      }
      const memberErrors: string[] = [];
      if (!canBrigade) memberErrors.push("No tienes permiso para vincular integrantes de la brigada");
      if (active === false) memberErrors.push("La persona está inactiva: no se puede vincular a la brigada");
      const committeeRole = role === "COMMITTEE" ? v("rol comite") || null : null;
      if (role === "COMMITTEE" && !committeeRole) memberErrors.push("Indica el «Rol en el comité»");
      errors.push(...memberErrors);
      memberIssues.push({
        row,
        code: `${doc} · ${BRIGADE_ROLE_INFO[role].label}`,
        action: memberErrors.length ? "error" : "create",
        errors: memberErrors,
        warnings: [],
      });
      members.push({
        role,
        joinedAt,
        brigadeType: role === "BRIGADIER" ? v("tipo brigada").slice(0, 80) || null : null,
        committeeRole: committeeRole?.slice(0, 80) ?? null,
        assignedArea: role === "EVAC_COORDINATOR" ? v("area asignada").slice(0, 120) || null : null,
      });
    }

    const uniqueErrors = [...new Set(errors)];
    issues.push({
      row,
      code: doc
        ? `${doc}${v("nombres") || current ? ` · ${v("nombres") || current?.firstName} ${v("apellidos") || current?.lastName || ""}`.trimEnd() : ""}`
        : "",
      action: uniqueErrors.length ? "error" : current ? "update" : "create",
      errors: uniqueErrors,
      warnings,
    });
    if (!uniqueErrors.length && parsed.success)
      plans.push({
        row,
        existingId: current?.id ?? null,
        input: parsed.data,
        members,
      });
  }

  const sections = [
    { key: "people", title: "Personas", rows: issues },
    ...(memberIssues.length
      ? [
          {
            key: "members",
            title: "Integrantes de la brigada",
            rows: memberIssues,
          },
        ]
      : []),
  ];
  const preview: PeoplePreview = {
    sections,
    summary: {
      create: issues.filter((i) => i.action === "create").length,
      update: issues.filter((i) => i.action === "update").length,
      errors: issues.filter((i) => i.action === "error").length,
      rows: issues.length,
    },
  };
  return { preview, plans };
}

// ---------------------------------------------------------------------------
// Aplicación
// ---------------------------------------------------------------------------

export async function applyPeopleImport(buffer: Buffer | ArrayBuffer, ctx: ServiceContext) {
  const { preview, plans } = await analyzePeopleImport(buffer, ctx);
  if (preview.summary.errors > 0) throw new DomainError("El archivo tiene filas con error. Corrígelas y vuelve a validar.");
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const result = { created: 0, updated: 0, unchanged: 0, members: 0 };

  await db.$transaction(
    async (tx) => {
      const codes = new Map<BrigadeRole, string[]>();
      for (const role of BRIGADE_ROLES) {
        const prefix = BRIGADE_ROLE_INFO[role].prefix;
        const rows = await tx.brigadeMember.findMany({
          where: { code: { startsWith: `${prefix}-` } },
          select: { code: true },
        });
        codes.set(
          role,
          rows.map((r) => r.code),
        );
      }

      for (const plan of plans) {
        const values = personData(plan.input);
        let personId = plan.existingId;
        if (!personId) {
          const person = await tx.person.create({
            data: { ...values, createdById: ctx.user.id },
            select: { id: true },
          });
          personId = person.id;
          await audit(
            auditCtx(ctx),
            {
              action: "person.create",
              entityType: "Person",
              entityId: personId,
              after: { ...comparablePerson(values), source: "import" },
            },
            tx,
          );
          result.created++;
        } else {
          const current = await tx.person.findUniqueOrThrow({
            where: { id: personId },
          });
          const changes = diff(comparablePerson(pickPersonFields(current)), comparablePerson(values));
          if (changes.changed) {
            await tx.person.update({ where: { id: personId }, data: values });
            await audit(
              auditCtx(ctx),
              {
                action: "person.update",
                entityType: "Person",
                entityId: personId,
                before: changes.before,
                after: { ...changes.after, source: "import" },
              },
              tx,
            );
            result.updated++;
          } else result.unchanged++;
        }

        for (const m of plan.members) {
          const list = codes.get(m.role)!;
          const code = nextMemberCode(BRIGADE_ROLE_INFO[m.role].prefix, list);
          list.push(code);
          const data = {
            status: "ACTIVE" as const,
            joinedAt: m.joinedAt ? expiryDateFromISO(m.joinedAt) : expiryDateFromISO(today),
            brigadeType: m.brigadeType,
            committeeRole: m.committeeRole,
            assignedArea: m.assignedArea,
          };
          const member = await tx.brigadeMember.create({
            data: { ...data, personId, role: m.role, code },
            select: { id: true },
          });
          await audit(
            auditCtx(ctx),
            {
              action: "brigade.member_create",
              entityType: "BrigadeMember",
              entityId: member.id,
              after: {
                ...data,
                joinedAt: expiryISO(data.joinedAt),
                code,
                role: m.role,
                personId,
                source: "import",
              },
            },
            tx,
          );
          await notifyMemberWelcome({ id: member.id, code, role: m.role, personId }, ctx.user.id, tx);
          result.members++;
        }
      }
      await audit(
        auditCtx(ctx),
        {
          action: "people.import",
          entityType: "Person",
          entityId: null,
          after: result,
        },
        tx,
      );
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  return result;
}
