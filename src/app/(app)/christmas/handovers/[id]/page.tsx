import Link from "next/link";
import { FileText, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { VoidDialog } from "@/components/christmas/void-dialog";
import { XMAS_EQUIPMENT_LABELS, XMAS_KIND_LABELS, XMAS_RAIN, XMAS_SHIFT_LABELS, XMAS_WIND, xmasHandoverCode, xmasRecordCode } from "@/lib/christmas";
import { incidentCode } from "@/lib/incidents";
import { formatDateTime } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { voidXmasHandoverAction } from "@/server/actions/christmas.actions";
import { canManageXmas, getHandover } from "@/server/services/christmas.service";

export const metadata = { title: "Entrega de turno" };

const VALIDITY = {
  VALID: { tone: "success" as const, label: "Firma vigente", hint: "El contenido, las firmas y los registros coinciden con el sello." },
  ALTERED: { tone: "danger" as const, label: "Alterada", hint: "El sello no coincide: los datos o las firmas fueron alterados." },
  LEGACY: { tone: "neutral" as const, label: "Migrada", hint: "Entrega traída de la Bitácora (sellada con su llave original)." },
};

function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="whitespace-pre-line font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function XmasHandoverPage({ params }: PageProps<"/christmas/handovers/[id]">) {
  const user = await requirePagePermission("christmas.read", "christmas.register", "christmas.manage");
  const { id } = await params;
  const h = await orNotFound(getHandover(id, user));
  const code = xmasHandoverCode(h.number);
  const v = VALIDITY[h.validity];
  const shiftDate = h.shiftDate.toISOString().slice(0, 10).split("-").reverse().join("/");
  const equip = (x: keyof typeof XMAS_EQUIPMENT_LABELS) => (
    <Badge tone={x === "ISSUE" ? "warning" : x === "OK" ? "success" : "neutral"}>{XMAS_EQUIPMENT_LABELS[x]}</Badge>
  );
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {code}
            {h.voided ? <Badge tone="neutral">Anulada</Badge> : <Badge tone={v.tone}>{v.label}</Badge>}
          </span>
        }
        description={`${h.site.name} · ${h.post} · turno ${XMAS_SHIFT_LABELS[h.shift]} del ${shiftDate}`}
        back={{ href: "/christmas/handovers", label: "Entregas de turno" }}
        actions={
          <>
            <ButtonLink href={`/api/reports/christmas/handover/${h.id}`} variant="outline" prefetch={false}>
              <FileText className="h-4 w-4" aria-hidden /> Constancia PDF
            </ButtonLink>
            {canManageXmas(user) && !h.voided && (
              <VoidDialog
                id={h.id}
                title={`Anular ${code}`}
                description="Sus avistamientos y capturas vuelven a quedar pendientes de entregar. La novedad asociada también se anula."
                action={voidXmasHandoverAction}
              />
            )}
          </>
        }
      />
      {h.voided && (
        <p className="mb-6 rounded-lg border border-border bg-surface-muted p-3 text-sm" role="status">
          <strong>Entrega anulada.</strong> Motivo: {h.voidReason ?? "—"}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Entrega" />
            <CardBody>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <Field label="Turno" value={`${XMAS_SHIFT_LABELS[h.shift]} del ${shiftDate}`} />
                <Field label="Firmada" value={`${formatDateTime(h.signedAt)}${h.offline ? " (sin conexión)" : ""}`} />
                <Field label="Sede" value={h.site.name} />
                <Field label="Puesto" value={h.post} />
                <Field label="Entrega" value={h.deliverName} />
                <Field label="Recibe" value={h.receiverName} />
                <Field label="Acompañante" value={h.companion} />
                <Field label="Registrada por" value={h.createdBy.name} />
                <Field label="Viento" value={XMAS_WIND[h.wind as keyof typeof XMAS_WIND] ?? h.wind} />
                <Field label="Lluvia" value={XMAS_RAIN[h.rain as keyof typeof XMAS_RAIN] ?? h.rain} />
                <div className="sm:col-span-2">
                  <dt className="text-xs text-subtle">Equipos</dt>
                  <dd className="mt-1 flex flex-wrap gap-3">
                    <span className="flex items-center gap-1">Red contraincendio {equip(h.extinguisher)}</span>
                    <span className="flex items-center gap-1">Radio {equip(h.radio)}</span>
                    <span className="flex items-center gap-1">Linterna {equip(h.flashlight)}</span>
                  </dd>
                </div>
                <Field label="Novedades del turno" value={h.notes} wide />
                {h.incident && (
                  <Field
                    label="Novedad asociada"
                    value={
                      <Link className="underline" href={`/incidents/${h.incident.id}`}>
                        {incidentCode(h.incident.number)}
                      </Link>
                    }
                  />
                )}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="Registros entregados"
              description={`${h.totalSightings} avistamientos (${h.totalBalloons} globos) · ${h.totalCaptures} capturas`}
            />
            {h.records.length === 0 ? (
              <CardBody className="text-sm text-subtle">Turno sin avistamientos ni capturas.</CardBody>
            ) : (
              <ul className="divide-y divide-border">
                {h.records.map((r) => (
                  <li key={r.id}>
                    <Link href={`/christmas/records/${r.id}`} className="flex justify-between gap-2 px-4 py-2.5 text-sm hover:bg-surface-muted">
                      <span>
                        <span className="font-medium">{xmasRecordCode(r.kind, r.number)}</span> · {XMAS_KIND_LABELS[r.kind]}
                        {r.kind === "SIGHTING" ? ` · ${r.quantity} globo(s)` : r.landingPlace ? ` · ${r.landingPlace}` : ""}
                      </span>
                      <span className="text-xs text-subtle">
                        {formatDateTime(r.occurredAt)}
                        {r.voided ? " · anulado" : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card>
          <CardHeader title="Firmas" description={v.hint} />
          <CardBody className="space-y-4 text-sm">
            {(
              [
                ["deliver", "Entrega", h.deliverName, h.deliverStrokeKey],
                ["receiver", "Recibe", h.receiverName, h.receiverStrokeKey],
              ] as const
            ).map(([who, title, name, key]) => (
              <div key={who} className="rounded-lg border border-border p-2">
                {key && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/christmas/handover/${h.id}/stroke?who=${who}`}
                    alt={`Firma de ${name}`}
                    className="mx-auto h-20 w-auto max-w-full bg-white object-contain"
                  />
                )}
                <p className="mt-1 text-xs">
                  <span className="font-medium">{title}:</span> {name}
                </p>
              </div>
            ))}
            <p className="font-mono text-xs text-subtle">Código de verificación {h.verification}</p>
            <p className="flex items-center gap-1 text-xs text-subtle">
              <MapPin className="h-3 w-3" aria-hidden />
              {h.latitude && h.longitude
                ? `${Number(h.latitude).toFixed(5)}, ${Number(h.longitude).toFixed(5)}${h.accuracyM !== null ? ` (±${h.accuracyM} m)` : ""}`
                : "Sin ubicación del dispositivo"}
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
