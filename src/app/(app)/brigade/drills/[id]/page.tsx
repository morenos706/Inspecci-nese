import Link from "next/link";
import { CheckCheck, FileDown, Pencil, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PhotoUploader } from "@/components/inspections/photo-uploader";
import { DrillParticipantRowForm, InviteDrillForm, InviteGroupsForm } from "@/components/drills/drill-participants";
import { BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { DRILL_STATUS_LABELS, DRILL_STATUS_TONES, percent } from "@/lib/drills";
import { expiryISO } from "@/lib/expiry";
import { env } from "@/lib/env";
import { formatDate, formatDateTime, formatNumber, formatQuantity, todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { closeDrillAction } from "@/server/actions/drills.actions";
import { orNotFound } from "@/server/page-helpers";
import { getDrill } from "@/server/services/drills.service";

export const metadata = { title: "Simulacro" };

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="font-medium">{value ?? "—"}</dd>
    </div>
  );
}

export default async function DrillPage({ params }: PageProps<"/brigade/drills/[id]">) {
  const user = await requirePagePermission("drills.read", "drills.manage");
  const { id } = await params;
  const d = await orNotFound(getDrill(id));
  const canManage = user.permissions.has("drills.manage");
  const open = d.status === "PROGRAMMED" || d.status === "RESCHEDULED";
  const happened = expiryISO(d.date) <= todayISO(new Date(), env.APP_TIMEZONE);
  const withoutAttendance = d.participants.filter((p) => p.attended === null).length;
  const attended = d.participants.filter((p) => p.attended).length;
  const rate = percent(attended, d.participants.length);
  const results: [string, string | null][] = [
    ["Resultados", d.results],
    ["Hallazgos", d.findings],
    ["Acciones de mejora", d.improvements],
    ["Informe final / conclusiones", d.finalReport],
  ];

  return (
    <>
      <PageHeader
        title={d.name}
        description={`${formatNumber(d.number)} · ${d.activityType} · ${formatDate(d.date)}${d.time ? ` ${d.time}` : ""}${d.site ? ` · ${d.site.name}` : ""}`}
        back={{ href: "/brigade/drills", label: "Simulacros" }}
        actions={
          <>
            <ButtonLink href={`/api/reports/drill/${d.id}`} variant="outline" prefetch={false}>
              <FileDown className="h-4 w-4" aria-hidden /> Informe PDF
            </ButtonLink>
            {canManage && (
              <ButtonLink href={`/brigade/drills/${d.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" aria-hidden /> {d.status === "DONE" ? "Registrar resultados" : "Editar"}
              </ButtonLink>
            )}
            {canManage && open && happened && (
              <ConfirmButton
                action={closeDrillAction.bind(null, d.id)}
                title="Cerrar simulacro"
                description={
                  withoutAttendance
                    ? `Se marcará como realizado. ${withoutAttendance} participante(s) sin asistencia registrada quedarán como no asistentes.`
                    : "Se marcará como realizado. Después podrás completar los resultados y generar el informe."
                }
                confirmLabel="Cerrar simulacro"
                confirmVariant="primary"
                variant="primary"
              >
                <CheckCheck className="h-4 w-4" aria-hidden /> Cerrar simulacro
              </ConfirmButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title={`Participantes (${d.participants.length})`}
              description={
                d.status === "DONE"
                  ? `Asistieron ${attended}${rate !== null ? ` (${rate} %)` : ""}. Puedes corregir la participación.`
                  : "Asigna el rol de cada participante y registra su asistencia y desempeño."
              }
            />
            {canManage && open && (
              <CardBody className="space-y-3 border-b border-border">
                <InviteDrillForm drillId={d.id} />
                <InviteGroupsForm drillId={d.id} siteName={d.site?.name ?? null} />
              </CardBody>
            )}
            {d.participants.length === 0 ? (
              <EmptyState icon={UsersRound} title="Sin participantes" description="Convoca a los brigadistas, coordinadores y demás participantes." />
            ) : (
              <ul className="divide-y divide-border">
                {d.participants.map((p) => {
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
                      <DrillParticipantRowForm
                        participant={{ id: p.id, role: p.role, attended: p.attended, performance: p.performance, notes: p.notes, name }}
                        drillId={d.id}
                        editable={canManage && d.status !== "CANCELLED"}
                        removable={canManage && open}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Resultados e informe" description={d.status === "DONE" ? undefined : "Se completan después de realizar el simulacro."} />
            <CardBody className="space-y-4 text-sm">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Fact label="Asistencia" value={d.participants.length ? `${attended} de ${d.participants.length}` : "—"} />
                <Fact label="Personas evacuadas" value={d.evacuatedCount !== null ? formatQuantity(d.evacuatedCount) : null} />
                <Fact label="Tiempo de respuesta" value={d.responseMinutes !== null ? `${formatQuantity(d.responseMinutes)} min` : null} />
                <Fact label="Tiempo de evacuación" value={d.evacuationMinutes !== null ? `${formatQuantity(d.evacuationMinutes)} min` : null} />
              </dl>
              {results.some(([, v]) => v) ? (
                results
                  .filter(([, v]) => v)
                  .map(([label, v]) => (
                    <div key={label}>
                      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
                      <p className="whitespace-pre-line">{v}</p>
                    </div>
                  ))
              ) : (
                <p className="text-muted">Aún no se han registrado resultados.</p>
              )}
              <div className="border-t border-border pt-4">
                <PhotoUploader
                  target={{ kind: "drill", drillId: d.id }}
                  photos={d.evidences.map((e) => ({ id: e.id, fileName: e.fileName, mimeType: e.mimeType }))}
                  label="Evidencias (fotografías, actas, listas de asistencia)"
                  allowDocuments
                  readOnly={!canManage || d.status === "CANCELLED"}
                />
              </div>
            </CardBody>
          </Card>
        </div>
        <Card className="self-start">
          <CardHeader title="Planeación" />
          <CardBody className="space-y-2 text-sm">
            <p>
              <Badge tone={DRILL_STATUS_TONES[d.status]}>{DRILL_STATUS_LABELS[d.status]}</Badge>{" "}
              {!d.inAnnualPlan && <Badge>Fuera del plan anual</Badge>}
            </p>
            <p>Escenario: {d.threat ?? "—"}</p>
            <p>Alcance: {d.scope ?? "—"}</p>
            <p>Responsables: {d.responsibles ?? "—"}</p>
            {d.objective && <p className="whitespace-pre-line border-t border-border pt-2">{d.objective}</p>}
            <p className="border-t border-border pt-2 text-xs text-subtle">
              Programado por {d.createdBy?.name ?? "—"} · {formatDateTime(d.createdAt)}
              {d.closedAt && ` · Cerrado ${formatDateTime(d.closedAt)}`}
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
