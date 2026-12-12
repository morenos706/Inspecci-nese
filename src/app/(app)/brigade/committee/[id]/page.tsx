import Link from "next/link";
import { FileDown, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AddAttendeeForm, AttendanceForm } from "@/components/committee/attendance";
import { COMMITMENT_STATUS_LABELS, COMMITMENT_STATUS_TONES, isCommitmentOverdue } from "@/lib/committee";
import { env } from "@/lib/env";
import { expiryISO } from "@/lib/expiry";
import { formatDate, formatDateTime, formatNumber, todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { deleteMeetingAction } from "@/server/actions/committee.actions";
import { orNotFound } from "@/server/page-helpers";
import { getMeeting } from "@/server/services/committee.service";

export const metadata = { title: "Reunión del comité" };

export default async function MeetingPage({ params }: PageProps<"/brigade/committee/[id]">) {
  const user = await requirePagePermission("committee.read", "committee.manage");
  const { id } = await params;
  const m = await orNotFound(getMeeting(id));
  const canManage = user.permissions.has("committee.manage");
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const present = m.attendees.filter((a) => a.attended).length;

  return (
    <>
      <PageHeader
        title={m.topic}
        description={`${m.minutesNumber ?? formatNumber(m.number)} · ${m.type} · ${formatDate(m.date)}${m.time ? ` ${m.time}` : ""}${m.place ? ` · ${m.place}` : ""}`}
        back={{ href: "/brigade/committee", label: "Comité" }}
        actions={
          <>
            <ButtonLink href={`/api/reports/minutes/${m.id}`} variant="outline" prefetch={false}>
              <FileDown className="h-4 w-4" aria-hidden /> Acta PDF
            </ButtonLink>
            {canManage && (
              <ButtonLink href={`/brigade/committee/${m.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" aria-hidden /> Editar acta
              </ButtonLink>
            )}
            {canManage && m.commitments.length === 0 && (
              <ConfirmButton
                action={deleteMeetingAction.bind(null, m.id)}
                title="Eliminar reunión"
                description="Se eliminará la reunión, su acta y la lista de asistencia. Esta acción no se puede deshacer."
                confirmLabel="Eliminar"
                variant="ghost"
                ariaLabel="Eliminar reunión"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </ConfirmButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Acta" />
            <CardBody className="space-y-4 text-sm">
              {m.agenda || m.conclusions || m.attendeesText ? (
                (
                  [
                    ["Otros asistentes / invitados", m.attendeesText],
                    ["Desarrollo / orden del día", m.agenda],
                    ["Conclusiones", m.conclusions],
                  ] as [string, string | null][]
                )
                  .filter(([, v]) => v)
                  .map(([label, v]) => (
                    <div key={label}>
                      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
                      <p className="whitespace-pre-line">{v}</p>
                    </div>
                  ))
              ) : (
                <p className="text-muted">Aún no se ha registrado el desarrollo de la reunión.</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title={`Compromisos (${m.commitments.length})`}
              actions={
                canManage && (
                  <ButtonLink href={`/brigade/committee/commitments/new?meeting=${m.id}`} variant="outline" size="sm">
                    <Plus className="h-4 w-4" aria-hidden /> Agregar compromiso
                  </ButtonLink>
                )
              }
            />
            {m.commitments.length === 0 ? (
              <CardBody className="text-sm text-muted">Sin compromisos registrados en esta reunión.</CardBody>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {m.commitments.map((c) => {
                  const overdue = isCommitmentOverdue({ status: c.status, dueDate: c.dueDate ? expiryISO(c.dueDate) : null }, today);
                  return (
                    <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-6">
                      <div className="min-w-0 flex-1">
                        <Link href={`/brigade/committee/commitments/${c.id}`} className="font-medium hover:underline">
                          {c.description}
                        </Link>
                        <span className="block text-xs text-subtle">
                          {[c.responsible ? `${c.responsible.firstName} ${c.responsible.lastName}` : c.responsibleName, c.dueDate && `Vence ${formatDate(c.dueDate)}`, `${c.progress} %`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                      <span className="flex gap-1">
                        <Badge tone={COMMITMENT_STATUS_TONES[c.status]}>{COMMITMENT_STATUS_LABELS[c.status]}</Badge>
                        {overdue && <Badge tone="danger">Vencido</Badge>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
        <Card className="self-start">
          <CardHeader title={`Asistencia (${present} de ${m.attendees.length})`} description={canManage ? "Marca quién asistió y guarda." : undefined} />
          {m.attendees.length === 0 ? (
            <EmptyState icon={UsersRound} title="Sin convocados" description="Agrega a los asistentes de la reunión." />
          ) : (
            <AttendanceForm
              meetingId={m.id}
              editable={canManage}
              attendees={m.attendees.map((a) => ({
                id: a.id,
                personId: a.personId,
                name: `${a.person.firstName} ${a.person.lastName}`,
                detail: [a.person.memberships[0]?.committeeRole, a.person.jobTitle].filter(Boolean).join(" · "),
                attended: a.attended,
              }))}
            />
          )}
          {canManage && (
            <CardBody className="border-t border-border">
              <AddAttendeeForm meetingId={m.id} />
            </CardBody>
          )}
          <p className="border-t border-border px-4 py-3 text-xs text-subtle sm:px-6">
            Registrada por {m.createdBy?.name ?? "—"} · {formatDateTime(m.createdAt)}
          </p>
        </Card>
      </div>
    </>
  );
}
