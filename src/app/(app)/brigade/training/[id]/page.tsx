import Link from "next/link";
import { CheckCheck, Pencil, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { InviteForm, ParticipantRowForm } from "@/components/training/participants";
import { BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { SESSION_STATUS_LABELS, SESSION_STATUS_TONES } from "@/lib/training";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { closeSessionAction, inviteMissingAction } from "@/server/actions/training.actions";
import { orNotFound } from "@/server/page-helpers";
import { getSession } from "@/server/services/training.service";

export const metadata = { title: "Capacitación" };

export default async function SessionPage({ params }: PageProps<"/brigade/training/[id]">) {
  const user = await requirePagePermission("training.read", "training.manage");
  const { id } = await params;
  const s = await orNotFound(getSession(id));
  const canManage = user.permissions.has("training.manage");
  const open = s.status === "PROGRAMMED" || s.status === "RESCHEDULED";
  const withoutAttendance = s.participants.filter((p) => p.attended === null).length;
  const attended = s.participants.filter((p) => p.attended).length;

  return (
    <>
      <PageHeader
        title={s.name}
        description={`${formatNumber(s.number)} · ${formatDate(s.date)}${s.time ? ` ${s.time}` : ""}${s.site ? ` · ${s.site.name}` : ""}`}
        back={{ href: "/brigade/training", label: "Formación" }}
        actions={
          canManage && (
            <>
              <ButtonLink href={`/brigade/training/${s.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </ButtonLink>
              {open && s.participants.length > 0 && (
                <ConfirmButton
                  action={closeSessionAction.bind(null, s.id, true)}
                  title="Cerrar capacitación"
                  description={
                    withoutAttendance
                      ? `Se marcará como realizada. ${withoutAttendance} participante(s) sin asistencia registrada quedarán como no asistentes. A los asistentes se les generará su registro de formación.`
                      : "Se marcará como realizada y se generará el registro de formación de cada asistente (con su vencimiento)."
                  }
                  confirmLabel="Cerrar capacitación"
                  confirmVariant="primary"
                  variant="primary"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden /> Cerrar capacitación
                </ConfirmButton>
              )}
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={`Participantes (${s.participants.length})`}
            description={s.status === "DONE" ? `${attended} asistieron. Puedes corregir la asistencia: el registro de formación se ajusta.` : "Registra la asistencia y el resultado de cada participante."}
          />
          {canManage && open && (
            <CardBody className="space-y-3 border-b border-border">
              <InviteForm sessionId={s.id} />
              <ConfirmButton
                action={inviteMissingAction.bind(null, s.id)}
                title="Convocar personas con formación pendiente"
                description={`Se convocará a los ${s.audience && s.audience !== "Todos" ? s.audience.toLowerCase() : "integrantes"} activos${s.site ? ` de ${s.site.name}` : ""} a quienes les falta un curso obligatorio o tienen la capacitación pendiente o vencida.`}
                confirmLabel="Convocar"
                confirmVariant="primary"
                variant="outline"
                size="sm"
              >
                <UsersRound className="h-4 w-4" aria-hidden /> Convocar pendientes
              </ConfirmButton>
            </CardBody>
          )}
          {s.participants.length === 0 ? (
            <EmptyState icon={UsersRound} title="Sin participantes" description="Convoca a los brigadistas que deben asistir." />
          ) : (
            <ul className="divide-y divide-border">
              {s.participants.map((p) => {
                const name = `${p.person.firstName} ${p.person.lastName}`;
                return (
                  <li key={p.id} className="flex flex-col gap-2 px-4 py-3 sm:px-6">
                    <div className="min-w-0">
                      <Link href={`/brigade/people/${p.person.id}`} className="font-medium hover:underline">
                        {name}
                      </Link>
                      <span className="block text-xs text-subtle">
                        {[p.person.jobTitle, ...p.person.memberships.map((m) => `${BRIGADE_ROLE_INFO[m.role].label} ${m.code}`)].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    <ParticipantRowForm
                      participant={{ id: p.id, attended: p.attended, approved: p.approved, grade: p.grade, name }}
                      sessionId={s.id}
                      editable={canManage && s.status !== "CANCELLED"}
                      removable={canManage && open}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Datos" />
          <CardBody className="space-y-2 text-sm">
            <p>
              <Badge tone={SESSION_STATUS_TONES[s.status]}>{SESSION_STATUS_LABELS[s.status]}</Badge>{" "}
              {!s.inAnnualPlan && <Badge>Fuera del plan anual</Badge>}
            </p>
            {s.topic && <p>Tema: {s.topic}</p>}
            <p>Modalidad: {s.modality ?? "—"}</p>
            <p>Dirigida a: {s.audience ?? "—"}</p>
            <p>Duración: {s.durationHours ? `${s.durationHours} h` : "—"}</p>
            <p>Lugar: {s.place ?? "—"}</p>
            <p>Instructor: {s.instructor ?? "—"}</p>
            <p>Institución: {s.institution ?? "—"}</p>
            <p>Vigencia del certificado: {s.validityMonths ? `${s.validityMonths} meses` : "No vence"}</p>
            {s.evaluation && <p className="whitespace-pre-line border-t border-border pt-2">{s.evaluation}</p>}
            {s.notes && <p className="whitespace-pre-line text-muted">{s.notes}</p>}
            <p className="border-t border-border pt-2 text-xs text-subtle">
              Programada por {s.createdBy?.name ?? "—"} · {formatDateTime(s.createdAt)}
              {s.closedAt && ` · Cerrada ${formatDateTime(s.closedAt)}`}
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
