import Link from "next/link";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { VoidDialog } from "@/components/christmas/void-dialog";
import {
  XMAS_BALLOON_STATES,
  XMAS_CAPTURE_STATES,
  XMAS_DIRECTIONS,
  XMAS_KIND_LABELS,
  XMAS_KIND_TONES,
  XMAS_SHIFT_LABELS,
  XMAS_TRAJECTORIES,
  xmasHandoverCode,
  xmasRecordCode,
} from "@/lib/christmas";
import { incidentCode } from "@/lib/incidents";
import { formatDateTime } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { voidXmasRecordAction } from "@/server/actions/christmas.actions";
import { canManageXmas, getRecord } from "@/server/services/christmas.service";

export const metadata = { title: "Registro Plan Navidad" };

const label = <T extends Record<string, string>>(map: T, v: string | null) => (v ? (map[v as keyof T] ?? v) : null);

function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="whitespace-pre-line font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function XmasRecordPage({ params }: PageProps<"/christmas/records/[id]">) {
  const user = await requirePagePermission("christmas.read", "christmas.register", "christmas.manage");
  const { id } = await params;
  const r = await orNotFound(getRecord(id, user));
  const code = xmasRecordCode(r.kind, r.number);
  const capture = r.kind === "CAPTURE";
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {code}
            <Badge tone={XMAS_KIND_TONES[r.kind]}>{XMAS_KIND_LABELS[r.kind]}</Badge>
            {r.fireStarted && <Badge tone="danger">Conato de incendio</Badge>}
            {r.voided && <Badge tone="neutral">Anulado</Badge>}
          </span>
        }
        description={`${r.site.name} · ${r.post} · ${formatDateTime(r.occurredAt)}`}
        back={{ href: "/christmas/records", label: "Avistamientos y capturas" }}
        actions={
          canManageXmas(user) &&
          !r.voided && (
            <VoidDialog
              id={r.id}
              title={`Anular ${code}`}
              description={`Deja de contar en el tablero y el informe.${r.incident ? " La novedad asociada también se anula." : ""}`}
              action={voidXmasRecordAction}
            />
          )
        }
      />
      {r.voided && (
        <p className="mb-6 rounded-lg border border-border bg-surface-muted p-3 text-sm" role="status">
          <strong>Registro anulado.</strong> Motivo: {r.voidReason ?? "—"}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Detalle" />
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <Field label="Fecha y hora" value={formatDateTime(r.occurredAt)} />
              <Field
                label="Turno"
                value={`${XMAS_SHIFT_LABELS[r.shift]} del ${r.shiftDate.toISOString().slice(0, 10).split("-").reverse().join("/")}`}
              />
              <Field label="Sede" value={r.site.name} />
              <Field label="Puesto" value={r.post} />
              <Field label="Reporta" value={r.reporterName} />
              <Field label="Dirección" value={label(XMAS_DIRECTIONS, r.direction)} />
              {capture ? (
                <>
                  <Field label="Estado del globo capturado" value={label(XMAS_CAPTURE_STATES, r.captureState)} />
                  <Field label="Lugar de caída o captura" value={r.landingPlace} />
                  <Field label="Conato de incendio" value={r.fireStarted ? "Sí" : "No"} />
                  <Field label="Acción realizada" value={r.actionTaken} />
                </>
              ) : (
                <>
                  <Field label="Cantidad de globos" value={String(r.quantity)} />
                  <Field label="Estado del globo" value={label(XMAS_BALLOON_STATES, r.balloonState)} />
                  <Field label="Trayectoria" value={label(XMAS_TRAJECTORIES, r.trajectory)} />
                </>
              )}
              <Field label="Observaciones" value={r.observations} wide />
              <Field label="Registrado por" value={`${r.createdBy.name} · ${formatDateTime(r.createdAt)}${r.offline ? " (sin conexión)" : ""}`} />
              <Field
                label="Ubicación del dispositivo"
                value={
                  r.latitude && r.longitude ? (
                    <a
                      className="inline-flex items-center gap-1 underline"
                      href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=18/${r.latitude}/${r.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      {Number(r.latitude).toFixed(5)}, {Number(r.longitude).toFixed(5)}
                      {r.accuracyM !== null ? ` (±${r.accuracyM} m)` : ""}
                    </a>
                  ) : (
                    "No disponible"
                  )
                }
              />
            </dl>
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Vínculos" />
            <CardBody className="space-y-2 text-sm">
              <p>
                Entrega de turno:{" "}
                {r.handover ? (
                  <Link className="font-medium underline" href={`/christmas/handovers/${r.handover.id}`}>
                    {xmasHandoverCode(r.handover.number)}
                  </Link>
                ) : (
                  <span className="text-subtle">pendiente</span>
                )}
              </p>
              {r.incident && (
                <p>
                  Novedad:{" "}
                  <Link className="font-medium underline" href={`/incidents/${r.incident.id}`}>
                    {incidentCode(r.incident.number)}
                  </Link>
                </p>
              )}
            </CardBody>
          </Card>
          {r.photos.length > 0 && (
            <Card>
              <CardHeader title="Fotos" />
              <CardBody className="grid grid-cols-2 gap-2">
                {r.photos.map((p, i) => (
                  <a key={p.id} href={`/api/christmas/photo/${p.id}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/christmas/photo/${p.id}`}
                      alt={`Foto ${i + 1} de ${code}`}
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  </a>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
