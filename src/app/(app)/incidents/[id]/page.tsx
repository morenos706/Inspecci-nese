import { FileText, MapPin, Pencil, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { SignaturePad } from "@/components/incidents/signature-pad";
import { VoidIncident } from "@/components/incidents/void-incident";
import { env } from "@/lib/env";
import { incidentCode, INCIDENT_STATUS_LABELS, INCIDENT_STATUS_TONES, LOCATION_STATUS_LABELS, SIGNATURE_INFO, VALIDITY_INFO } from "@/lib/incidents";
import { PRIORITY_LABELS, PRIORITY_TONES } from "@/lib/labels";
import { formatDateTime } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { restoreIncidentAction } from "@/server/actions/incidents.actions";
import { getIncident, incidentFormOptions, incidentHistory } from "@/server/services/incidents.service";

export const metadata = { title: "Novedad" };

const FIELD_LABELS: Record<string, string> = {
  occurredAt: "Fecha y hora",
  siteId: "Sede",
  processId: "Proceso",
  categoryId: "Tipo",
  description: "Descripción",
  priority: "Prioridad",
  responsibleId: "Responsable",
  status: "Estado",
  actionsTaken: "Acciones realizadas",
  observations: "Observaciones",
  voided: "Anulada",
  voidReason: "Motivo de anulación",
};

const ACTION_LABELS: Record<string, string> = {
  "incident.create": "Registró la novedad",
  "incident.update": "Editó la novedad",
  "incident.void": "Anuló la novedad",
  "incident.restore": "Restauró la novedad",
  "incident.sign": "Firmó",
};

function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="whitespace-pre-line font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function IncidentPage({ params, searchParams }: PageProps<"/incidents/[id]">) {
  const user = await requirePagePermission("incidents.read", "incidents.create", "incidents.manage");
  const { id } = await params;
  const sp = await searchParams;
  const n = await orNotFound(getIncident(id, user));
  const [history, options] = await Promise.all([incidentHistory(n.id), incidentFormOptions(n)]);
  const code = incidentCode(n.number);
  const names: Record<string, Map<string, string>> = {
    siteId: new Map(options.sites.map((x) => [x.id, x.name])),
    processId: new Map(options.processes.map((x) => [x.id, x.name])),
    categoryId: new Map(options.categories.map((x) => [x.id, x.name])),
    responsibleId: new Map(options.users.map((x) => [x.id, x.name])),
  };
  const show = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === "") return "—";
    if (names[field]) return names[field].get(String(value)) ?? "—";
    if (field === "occurredAt") return formatDateTime(String(value));
    if (field === "priority") return PRIORITY_LABELS[value as keyof typeof PRIORITY_LABELS] ?? String(value);
    if (field === "status") return INCIDENT_STATUS_LABELS[value as keyof typeof INCIDENT_STATUS_LABELS] ?? String(value);
    if (typeof value === "boolean") return value ? "Sí" : "No";
    const text = String(value);
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  };
  const anySignable = n.signState.some((s) => s.canSign);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {code}
            {n.voided ? (
              <Badge tone="neutral">Anulada</Badge>
            ) : (
              <Badge tone={INCIDENT_STATUS_TONES[n.status]}>{INCIDENT_STATUS_LABELS[n.status]}</Badge>
            )}
            <Badge tone={PRIORITY_TONES[n.priority]}>{PRIORITY_LABELS[n.priority]}</Badge>
          </span>
        }
        description={`${n.category.name} · ${formatDateTime(n.occurredAt)}`}
        back={{ href: "/incidents", label: "Novedades" }}
        actions={
          <>
            <ButtonLink href={`/api/reports/incident/${n.id}`} variant="outline" prefetch={false}>
              <FileText className="h-4 w-4" aria-hidden /> Constancia PDF
            </ButtonLink>
            {n.canEdit && !n.voided && (
              <ButtonLink href={`/incidents/${n.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </ButtonLink>
            )}
            {n.canManage && !n.voided && <VoidIncident id={n.id} code={code} />}
            {n.canManage && n.voided && (
              <ConfirmButton
                action={restoreIncidentAction.bind(null, n.id)}
                title={`¿Restaurar ${code}?`}
                description="La novedad vuelve a contar en el listado y los indicadores."
                confirmLabel="Restaurar"
                confirmVariant="primary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden /> Restaurar
              </ConfirmButton>
            )}
          </>
        }
      />
      {n.voided && (
        <p className="mb-6 rounded-lg border border-border bg-surface-muted p-3 text-sm" role="status">
          <strong>Novedad anulada.</strong> Motivo: {n.voidReason ?? "—"}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Detalle" />
            <CardBody>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <Field label="Fecha y hora" value={formatDateTime(n.occurredAt)} />
                <Field label="Tipo de novedad" value={n.category.name} />
                <Field label="Proceso / área" value={n.process?.name ?? "—"} />
                <Field label="Sede" value={n.site?.name} />
                <Field label="Responsable" value={n.responsible.name} />
                <Field label="Registrada por" value={`${n.createdBy.name} · ${formatDateTime(n.createdAt)}`} />
                <Field label="Descripción" value={n.description} wide />
                <Field label="Acciones realizadas" value={n.actionsTaken} wide />
                <Field label="Observaciones" value={n.observations} wide />
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Historial" description="Cada cambio queda registrado con su autor y fecha." />
            {history.length === 0 ? (
              <CardBody className="text-sm text-subtle">Sin movimientos.</CardBody>
            ) : (
              <ol className="divide-y divide-border">
                {history.map((h) => {
                  const before = (h.before ?? {}) as Record<string, unknown>;
                  const after = (h.after ?? {}) as Record<string, unknown>;
                  const fields = h.action === "incident.update" ? Object.keys(after).filter((k) => FIELD_LABELS[k]) : [];
                  return (
                    <li key={h.id} className="px-4 py-3 text-sm">
                      <p>
                        <span className="font-medium">{h.user?.name ?? "Sistema"}</span> · {ACTION_LABELS[h.action] ?? h.action}
                        {h.action === "incident.sign" && typeof after.signature === "string" ? ` (${after.signature.toLowerCase()})` : ""}
                        <span className="block text-xs text-subtle">{formatDateTime(h.createdAt)}</span>
                      </p>
                      {fields.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs text-muted">
                          {fields.map((f) => (
                            <li key={f}>
                              <span className="font-medium">{FIELD_LABELS[f]}:</span> {show(f, before[f])} → {show(f, after[f])}
                            </li>
                          ))}
                        </ul>
                      )}
                      {h.action === "incident.sign" && typeof after.code === "string" && (
                        <p className="mt-1 font-mono text-xs text-muted">Código {after.code}</p>
                      )}
                      {h.action === "incident.void" && <p className="mt-1 text-xs text-muted">Motivo: {show("voidReason", after.voidReason)}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Firmas" description="Firma a mano en pantalla, sellada con la huella del contenido." />
            <ol className="divide-y divide-border">
              {n.signState.map((s) => {
                const info = SIGNATURE_INFO[s.type];
                const v = s.latest ? VALIDITY_INFO[s.latest.validity] : null;
                return (
                  <li key={s.type} className="space-y-2 px-4 py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{info.title}</p>
                        <p className="text-xs text-subtle">{info.description}</p>
                      </div>
                      {v ? <Badge tone={v.tone}>{v.label}</Badge> : <Badge tone="neutral">Pendiente</Badge>}
                    </div>
                    {s.latest && (
                      <div className="rounded-lg border border-border p-2">
                        {s.latest.strokeKey && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/incidents/signature/${s.latest.id}`}
                            alt={`Firma de ${s.latest.signerName}`}
                            className="mx-auto h-20 w-auto max-w-full bg-white object-contain"
                          />
                        )}
                        <p className="mt-1 text-xs">
                          <span className="font-medium">{s.latest.signerName}</span> · {formatDateTime(s.latest.signedAt)}
                        </p>
                        <p className="font-mono text-xs text-subtle">Código {s.latest.code}</p>
                        <p className="flex items-center gap-1 text-xs text-subtle">
                          <MapPin className="h-3 w-3" aria-hidden />
                          {s.latest.locationStatus === "OBTAINED" && s.latest.latitude && s.latest.longitude ? (
                            <a
                              className="underline"
                              href={`https://www.openstreetmap.org/?mlat=${s.latest.latitude}&mlon=${s.latest.longitude}#map=18/${s.latest.latitude}/${s.latest.longitude}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {Number(s.latest.latitude).toFixed(5)}, {Number(s.latest.longitude).toFixed(5)}
                              {s.latest.accuracyM !== null ? ` (±${s.latest.accuracyM} m)` : ""}
                            </a>
                          ) : (
                            LOCATION_STATUS_LABELS[s.latest.locationStatus]
                          )}
                        </p>
                        {v && s.latest.validity !== "VALID" && <p className="mt-1 text-xs text-muted">{v.hint}</p>}
                      </div>
                    )}
                    {s.canSign ? (
                      <SignaturePad
                        incidentId={n.id}
                        type={s.type}
                        signerName={user.name}
                        requireLocation={env.SIGNATURE_REQUIRE_LOCATION}
                        label={s.latest ? "Firmar de nuevo" : `Firmar ${info.title.toLowerCase()}`}
                        autoOpen={sp.sign === s.type}
                      />
                    ) : (
                      !s.latest && s.reason && <p className="text-xs text-subtle">{s.reason}</p>
                    )}
                  </li>
                );
              })}
            </ol>
            {!anySignable && n.signatures.length > 3 && (
              <CardBody className="border-t border-border text-xs text-subtle">
                {n.signatures.length} firmas registradas en total (incluye anteriores).
              </CardBody>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
