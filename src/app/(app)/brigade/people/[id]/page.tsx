import Link from "next/link";
import { FileSpreadsheet, FileText, Pencil, Plus } from "lucide-react";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { env } from "@/lib/env";
import {
  ageOn,
  BRIGADE_ROLES,
  BRIGADE_ROLE_INFO,
  MEMBER_STATUS_LABELS,
  MEMBER_STATUS_TONES,
  TRAINING_STATUS_LABELS,
  TRAINING_STATUS_TONES,
  type TrainingStatus,
} from "@/lib/brigade";
import { formatDate, formatDateTime, todayISO } from "@/lib/utils";
import { DOCUMENT_TYPE_LABELS, fullName } from "@/lib/validation/people";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { memberships } from "@/server/services/brigade.service";
import { personRecords } from "@/server/services/training.service";
import { personDrills } from "@/server/services/drills.service";
import { DRILL_STATUS_LABELS } from "@/lib/drills";
import { personCommitments } from "@/server/services/committee.service";
import { personDeliveries } from "@/server/services/equipment.service";
import { DELIVERY_STATUS_LABELS, DELIVERY_STATUS_TONES, deliverySummary, SUMMARY_LABELS, SUMMARY_TONES } from "@/lib/equipment";
import { COMMITMENT_STATUS_LABELS, COMMITMENT_STATUS_TONES, isCommitmentOverdue } from "@/lib/committee";
import { RECORD_STATUS_LABELS, RECORD_STATUS_TONES } from "@/lib/training";
import { expiryISO } from "@/lib/expiry";
import { canSeeSensitive, getPerson, maskDocument } from "@/server/services/people.service";

export const metadata = { title: "Persona" };

const ADD_LABEL = {
  BRIGADIER: "Agregar como brigadista",
  EVAC_COORDINATOR: "Agregar como coordinador",
  COMMITTEE: "Agregar al comité",
} as const;

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function PersonPage({ params }: PageProps<"/brigade/people/[id]">) {
  const user = await requirePagePermission("people.read", "people.manage");
  const { id } = await params;
  const p = await orNotFound(getPerson(id));
  const roles = user.permissions.has("brigade.read") || user.permissions.has("brigade.manage") ? await memberships(p.id) : [];
  const canManageBrigade = user.permissions.has("brigade.manage");
  const missingRoles = BRIGADE_ROLES.filter((r) => !roles.some((m) => m.role === r));
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const age = ageOn(p.birthDate, today);
  const canTraining = user.permissions.has("training.read") || user.permissions.has("training.manage");
  const records = canTraining ? await personRecords(p.id) : [];
  const canDrills = user.permissions.has("drills.read") || user.permissions.has("drills.manage");
  const drills = canDrills ? await personDrills(p.id) : [];
  const canCommittee = user.permissions.has("committee.read") || user.permissions.has("committee.manage");
  const commitments = canCommittee ? await personCommitments(p.id) : [];
  const canEquipment = user.permissions.has("equipment.read") || user.permissions.has("equipment.manage");
  const deliveries = canEquipment ? await personDeliveries(p.id) : [];
  const equipmentState = deliverySummary(deliveries);
  const sensitive = canSeeSensitive(user);
  const hidden = <span className="text-subtle">Restringido</span>;
  const docType = p.documentType
    ? (DOCUMENT_TYPE_LABELS[p.documentType as keyof typeof DOCUMENT_TYPE_LABELS] ?? p.documentType)
    : null;

  return (
    <>
      <PageHeader
        title={fullName(p)}
        description={[p.jobTitle, p.process?.name, p.site?.name].filter(Boolean).join(" · ") || undefined}
        back={{ href: "/brigade/people", label: "Personas" }}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/api/reports/person/${p.id}`} variant="outline" prefetch={false}>
              <FileText className="h-4 w-4" aria-hidden /> Hoja de vida PDF
            </ButtonLink>
            <ButtonLink href={`/api/reports/person/${p.id}?format=xlsx`} variant="outline" prefetch={false}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel
            </ButtonLink>
            {user.permissions.has("people.manage") && (
              <ButtonLink href={`/brigade/people/${p.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </ButtonLink>
            )}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Datos" />
            <CardBody>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <Field
                  label="Documento"
                  value={`${docType ? `${docType} ` : ""}${sensitive ? p.documentNumber : maskDocument(p.documentNumber)}`}
                />
                <Field
                  label="Fecha de nacimiento"
                  value={sensitive ? `${formatDate(p.birthDate)}${age !== null ? ` (${age} años)` : ""}` : hidden}
                />
                <Field label="Correo corporativo" value={p.corporateEmail} />
                <Field label="Correo personal" value={sensitive ? p.personalEmail : hidden} />
                <Field label="Celular" value={p.mobile} />
                <Field label="Extensión" value={p.extension} />
                <Field label="Sede" value={p.site?.name} />
                <Field label="Área / proceso" value={p.process?.name} />
                <Field label="Cargo" value={p.jobTitle} />
                <Field label="Departamento" value={p.department} />
                <Field label="Empresa" value={p.company} />
                <Field label="Jefe inmediato" value={p.bossName} />
                <Field label="Fecha de ingreso" value={formatDate(p.hireDate)} />
                <Field label="Tipo de contrato" value={p.contractType} />
                <Field label="Estado laboral" value={p.employmentStatus} />
              </dl>
              <h3 className="mt-6 border-t border-border pt-4 text-sm font-semibold">Salud y contacto de emergencia</h3>
              <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
                <Field label="Grupo sanguíneo (RH)" value={sensitive ? p.bloodType : hidden} />
                <Field label="EPS / ARL" value={[p.eps, p.arl].filter(Boolean).join(" · ")} />
                <Field label="Contacto de emergencia" value={sensitive ? p.emergencyContact : hidden} />
                <Field label="Teléfono de emergencia" value={sensitive ? p.emergencyPhone : hidden} />
                <div className="sm:col-span-2">
                  <Field label="Restricciones / recomendaciones médicas" value={sensitive ? p.medicalRestrictions : hidden} />
                </div>
              </dl>
              <h3 className="mt-6 border-t border-border pt-4 text-sm font-semibold">Tallas de dotación</h3>
              <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <Field label="Camiseta" value={p.shirtSize} />
                <Field label="Pantalón" value={p.pantsSize} />
                <Field label="Botas" value={p.bootSize} />
                <Field label="Chaqueta" value={p.jacketSize} />
                <Field label="Chaleco" value={p.vestSize} />
                <Field label="Casco" value={p.helmetSize} />
                <Field label="Guantes" value={p.gloveSize} />
              </dl>
              {p.notes && <p className="mt-4 whitespace-pre-line border-t border-border pt-4 text-sm text-muted">{p.notes}</p>}
            </CardBody>
          </Card>
          {canTraining && (
            <Card>
              <CardHeader
                title="Formación"
                description="Historial de capacitaciones y certificados."
                actions={
                  user.permissions.has("training.manage") && (
                    <ButtonLink href={`/brigade/people/${p.id}/training/new`} variant="outline" size="sm">
                      <Plus className="h-4 w-4" aria-hidden /> Registrar
                    </ButtonLink>
                  )
                }
              />
              {records.length === 0 ? (
                <CardBody className="text-sm text-muted">Sin formación registrada.</CardBody>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {records.map((r) => {
                    const exp = r.expiresAt ? expiryISO(r.expiresAt) : null;
                    const expired = r.status === "APPROVED" && exp !== null && exp < today;
                    const href = r.session
                      ? `/brigade/training/${r.session.id}`
                      : user.permissions.has("training.manage")
                        ? `/brigade/people/${p.id}/training/${r.id}`
                        : null;
                    const title = href ? (
                      <Link href={href} className="font-medium hover:underline">
                        {r.course}
                      </Link>
                    ) : (
                      <span className="font-medium">{r.course}</span>
                    );
                    return (
                      <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-6">
                        <div className="min-w-0">
                          {title}
                          <span className="block text-xs text-subtle">
                            {[
                              formatDate(r.date),
                              r.hours ? `${r.hours} h` : null,
                              r.institution,
                              r.session ? "Capacitación interna" : "Registro manual",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                        <span className="flex flex-wrap gap-1">
                          <Badge tone={RECORD_STATUS_TONES[r.status]}>{RECORD_STATUS_LABELS[r.status]}</Badge>
                          {exp && (
                            <Badge tone={expired ? "danger" : "neutral"}>
                              {expired ? "Venció" : "Vence"} {formatDate(r.expiresAt)}
                            </Badge>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}
          {canDrills && (
            <Card>
              <CardHeader title="Simulacros" description="Participación en simulacros y actividades de emergencia." />
              {drills.length === 0 ? (
                <CardBody className="text-sm text-muted">Sin participación registrada.</CardBody>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {drills.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-6">
                      <div className="min-w-0">
                        <Link href={`/brigade/drills/${x.drill.id}`} className="font-medium hover:underline">
                          {x.drill.name}
                        </Link>
                        <span className="block text-xs text-subtle">
                          {[formatDate(x.drill.date), x.drill.activityType, x.role, x.performance && `Desempeño: ${x.performance}`].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      {x.drill.status === "DONE" ? (
                        <Badge tone={x.attended ? "success" : "neutral"}>{x.attended ? "Asistió" : "No asistió"}</Badge>
                      ) : (
                        <Badge tone="info">{DRILL_STATUS_LABELS[x.drill.status]}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {canEquipment && (
            <Card>
              <CardHeader
                title="Dotación"
                description={equipmentState ? undefined : "Elementos entregados y pendientes."}
                actions={
                  <span className="flex items-center gap-2">
                    {equipmentState && <Badge tone={SUMMARY_TONES[equipmentState]}>Entrega {SUMMARY_LABELS[equipmentState].toLowerCase()}</Badge>}
                    {user.permissions.has("equipment.manage") && (
                      <ButtonLink href={`/brigade/equipment/deliveries/new?person=${p.id}`} variant="outline" size="sm">
                        <Plus className="h-4 w-4" aria-hidden /> Entrega
                      </ButtonLink>
                    )}
                  </span>
                }
              />
              {deliveries.length === 0 ? (
                <CardBody className="text-sm text-muted">Sin entregas registradas.</CardBody>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {deliveries.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
                      <Link href={`/brigade/equipment/deliveries/${d.id}`} className="font-medium hover:underline">
                        {d.category}
                        {d.size ? ` · ${d.size}` : ""}
                        {d.quantity > 1 ? ` ×${d.quantity}` : ""}
                      </Link>
                      <span className="flex items-center gap-2 text-xs text-subtle">
                        {d.deliveredOn && formatDate(d.deliveredOn)}
                        <Badge tone={DELIVERY_STATUS_TONES[d.status]}>{DELIVERY_STATUS_LABELS[d.status]}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {canCommittee && commitments.length > 0 && (
            <Card>
              <CardHeader title="Compromisos del comité" description="Tareas a cargo de la persona." />
              <ul className="divide-y divide-border text-sm">
                {commitments.map((c) => {
                  const overdue = isCommitmentOverdue({ status: c.status, dueDate: c.dueDate ? expiryISO(c.dueDate) : null }, today);
                  return (
                    <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-6">
                      <div className="min-w-0 flex-1">
                        <Link href={`/brigade/committee/commitments/${c.id}`} className="font-medium hover:underline">
                          {c.description}
                        </Link>
                        <span className="block text-xs text-subtle">{[c.dueDate && `Vence ${formatDate(c.dueDate)}`, `${c.progress} %`].filter(Boolean).join(" · ")}</span>
                      </div>
                      <span className="flex gap-1">
                        <Badge tone={COMMITMENT_STATUS_TONES[c.status]}>{COMMITMENT_STATUS_LABELS[c.status]}</Badge>
                        {overdue && <Badge tone="danger">Vencido</Badge>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Estado y acceso" />
            <CardBody className="space-y-3 text-sm">
              <ActiveBadge active={p.active} />
              {p.user ? (
                <p>
                  Usuario:{" "}
                  {user.permissions.has("users.manage") ? (
                    <Link href={`/admin/users/${p.user.id}`} className="font-medium text-primary hover:underline">
                      {p.user.email}
                    </Link>
                  ) : (
                    <span className="font-medium">{p.user.email}</span>
                  )}{" "}
                  {!p.user.active && <Badge>inactivo</Badge>}
                </p>
              ) : (
                <p className="text-muted">Sin usuario: no ingresa al sistema.</p>
              )}
              <p className="text-xs text-subtle">
                Registrada {formatDateTime(p.createdAt)}
                {p.createdBy ? ` por ${p.createdBy.name}` : ""} · Actualizada {formatDateTime(p.updatedAt)}
              </p>
            </CardBody>
          </Card>
          {(user.permissions.has("brigade.read") || canManageBrigade) && (
            <Card>
              <CardHeader title="Brigada" description="Roles de la persona en la brigada de emergencias." />
              <CardBody className="space-y-4 text-sm">
                {roles.length === 0 && <p className="text-muted">No pertenece a la brigada.</p>}
                {roles.map((m) => {
                  const info = BRIGADE_ROLE_INFO[m.role];
                  const detail =
                    m.role === "BRIGADIER"
                      ? [m.brigadeType, m.specialty, m.trainingLevel].filter(Boolean).join(" · ")
                      : m.role === "COMMITTEE"
                        ? [m.committeeRole, m.responsibilities].filter(Boolean).join(" · ")
                        : [
                            m.assignedArea,
                            m.building && `Edificio ${m.building}`,
                            m.floor && `Piso ${m.floor}`,
                            m.meetingPoint && `Punto de encuentro: ${m.meetingPoint}`,
                            m.substitute
                              ? `Suplente: ${m.substitute.person.firstName} ${m.substitute.person.lastName}`
                              : m.substituteName && `Suplente: ${m.substituteName}`,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                  return (
                    <div key={m.id} className="rounded-lg border border-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                          {info.label} · <span className="tabular-nums">{m.code}</span>
                        </span>
                        <Badge tone={MEMBER_STATUS_TONES[m.status]}>{MEMBER_STATUS_LABELS[m.status]}</Badge>
                      </div>
                      {detail && <p className="mt-1 text-muted">{detail}</p>}
                      <p className="mt-1 text-xs text-subtle">
                        {m.role === "BRIGADIER" ? "Vinculación" : "Designación"}: {formatDate(m.joinedAt)}
                        {m.status !== "ACTIVE" && m.statusReason && ` · ${m.statusReason} (${formatDate(m.statusDate)})`}
                      </p>
                      {m.trainingStatus && (
                        <p className="mt-1">
                          <Badge tone={TRAINING_STATUS_TONES[m.trainingStatus as TrainingStatus]}>
                            Capacitación: {TRAINING_STATUS_LABELS[m.trainingStatus as TrainingStatus]}
                          </Badge>
                        </p>
                      )}
                      {canManageBrigade && (
                        <Link
                          href={`/brigade/members/${info.slug}/${m.id}`}
                          className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
                        >
                          Editar
                        </Link>
                      )}
                    </div>
                  );
                })}
                {canManageBrigade && p.active && missingRoles.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {missingRoles.map((r) => (
                      <ButtonLink
                        key={r}
                        href={`/brigade/members/${BRIGADE_ROLE_INFO[r].slug}/new?person=${p.id}`}
                        variant="outline"
                        size="sm"
                      >
                        <Plus className="h-4 w-4" aria-hidden /> {ADD_LABEL[r]}
                      </ButtonLink>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
