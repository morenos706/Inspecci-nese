import Link from "next/link";
import { AlertTriangle, ClipboardSignature, Eye, FileText, Flame, Hand, PartyPopper } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { XmasTabs } from "@/components/christmas/xmas-tabs";
import { hour12, XMAS_KIND_LABELS, XMAS_KIND_TONES, XMAS_SHIFT_LABELS, xmasHandoverCode, xmasRecordCode } from "@/lib/christmas";
import { formatDateTime } from "@/lib/utils";
import { xmasQuerySchema } from "@/lib/validation/christmas";
import { requirePagePermission } from "@/server/auth/current-user";
import { canRegisterXmas, xmasDashboard, xmasFormOptions } from "@/server/services/christmas.service";

export const metadata = { title: "Plan Navidad" };

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dmy = (iso: string) => `${dm(iso)}/${iso.slice(0, 4)}`;
const STATE = {
  DUE: { tone: "warning" as const, text: (p: { closes: string }) => `Para entregar ahora · hasta las ${hour12(p.closes)}` },
  OVERDUE: { tone: "danger" as const, text: (p: { closes: string }) => `Vencido · venció a las ${hour12(p.closes)} del ${dm(p.closes)}` },
  RUNNING: { tone: "neutral" as const, text: (p: { opens: string }) => `Turno en curso · se entrega desde las ${hour12(p.opens)}` },
};

export default async function ChristmasPage({ searchParams }: PageProps<"/christmas">) {
  const user = await requirePagePermission("christmas.read", "christmas.register", "christmas.manage");
  const query = xmasQuerySchema.parse(await searchParams);
  const [d, options] = await Promise.all([xmasDashboard(query, user), xmasFormOptions()]);
  const canRegister = canRegisterXmas(user);
  const k = d.kpis;
  const qs = new URLSearchParams({ from: d.period.from, to: d.period.to, ...(query.site ? { site: query.site } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Plan Navidad"
        description={`Vigilancia de globos del ${dmy(d.period.from)} al ${dmy(d.period.to)}.`}
        actions={
          <>
            <ButtonLink href={`/api/reports/christmas?${qs}`} variant="outline" prefetch={false}>
              <FileText className="h-4 w-4" aria-hidden /> Informe PDF
            </ButtonLink>
            {canRegister && (
              <>
                <ButtonLink href="/christmas/handovers/new" variant="outline">
                  <ClipboardSignature className="h-4 w-4" aria-hidden /> Entrega de turno
                </ButtonLink>
                <ButtonLink href="/christmas/new?kind=CAPTURE" variant="outline">
                  <Flame className="h-4 w-4" aria-hidden /> Captura
                </ButtonLink>
                <ButtonLink href="/christmas/new?kind=SIGHTING">
                  <Eye className="h-4 w-4" aria-hidden /> Avistamiento
                </ButtonLink>
              </>
            )}
          </>
        }
      />
      <XmasTabs active="/christmas" />
      <form key={qs} method="get" className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Input type="date" name="from" defaultValue={d.period.from} aria-label="Desde" className="h-10" />
        <Input type="date" name="to" defaultValue={d.period.to} aria-label="Hasta" className="h-10" />
        <Select name="site" defaultValue={query.site ?? ""} aria-label="Sede" className="h-10">
          <option value="">Todas las sedes</option>
          {options.sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline" className="h-10">
          Aplicar
        </Button>
      </form>

      {d.pending.length > 0 && (
        <Card className="mb-6">
          <CardHeader
            title="Turnos por entregar"
            description="Puestos con avistamientos o capturas que aún no tienen entrega de turno (últimos 7 días)."
          />
          <ul className="divide-y divide-border">
            {d.pending.map((p) => {
              const st = STATE[p.state];
              const href = `/christmas/handovers/new?${new URLSearchParams({ site: p.siteId, post: p.post, shiftDate: p.shiftDate, shift: p.shift })}`;
              return (
                <li
                  key={`${p.shiftDate}${p.shift}${p.siteId}${p.post}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {p.siteName} · {p.post}
                    </p>
                    <p className="text-xs text-subtle">
                      Turno {XMAS_SHIFT_LABELS[p.shift]} del {dmy(p.shiftDate)} · {p.sightings} avistamientos ({p.balloons} globos) · {p.captures}{" "}
                      capturas
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={st.tone}>{st.text(p)}</Badge>
                    {canRegister && p.state !== "RUNNING" && (
                      <ButtonLink href={href} size="sm" variant={p.state === "DUE" ? "primary" : "outline"}>
                        Entregar
                      </ButtonLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Avistamientos"
          value={k.sightings}
          icon={Eye}
          tone="primary"
          hint={`${k.balloons} globos · hoy ${k.todaySightings}`}
          href={`/christmas/records?${qs}&kind=SIGHTING`}
        />
        <StatCard
          label="Capturas"
          value={k.captures}
          icon={Hand}
          tone={k.captures ? "warning" : "success"}
          hint={`Hoy ${k.todayCaptures}`}
          href={`/christmas/records?${qs}&kind=CAPTURE`}
        />
        <StatCard label="Conatos de incendio" value={k.fires} icon={AlertTriangle} tone={k.fires ? "danger" : "success"} />
        <StatCard label="Entregas de turno" value={k.handovers} icon={ClipboardSignature} tone="neutral" href={`/christmas/handovers?${qs}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Globos por día" description="Globos avistados más globos capturados." />
          <CardBody>
            <ColumnChart
              data={d.byDay.map((x) => ({ key: x.day, label: dm(x.day), value: x.value }))}
              seriesLabel="Globos"
              caption="Globos por día"
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por hora del día" />
          <CardBody>
            <ColumnChart
              data={d.byHour.map((x) => ({ key: String(x.hour), label: `${x.hour} h`, value: x.value }))}
              seriesLabel="Globos"
              caption="Globos por hora"
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Dirección de llegada" description="Globos avistados según de dónde vienen." />
          <CardBody>
            <BarList items={d.byDirection.map((x) => ({ key: x.code, label: x.label, value: x.value }))} caption="Globos por dirección" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por sede" />
          <CardBody>
            <BarList items={d.bySite.map((x) => ({ key: x.label, label: x.label, value: x.value }))} caption="Globos por sede" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por turno" />
          <CardBody>
            <BarList items={d.byShift.map((x) => ({ key: x.label, label: x.label, value: x.value }))} caption="Globos por turno" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Últimos registros"
            actions={
              <ButtonLink href={`/christmas/records?${qs}`} variant="ghost" size="sm">
                Ver todos
              </ButtonLink>
            }
          />
          {d.latest.length === 0 ? (
            <CardBody className="flex items-center gap-2 text-sm text-subtle">
              <PartyPopper className="h-4 w-4" aria-hidden /> Sin registros en el periodo.
            </CardBody>
          ) : (
            <ul className="divide-y divide-border">
              {d.latest.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/christmas/records/${r.id}`}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-surface-muted"
                  >
                    <span className="min-w-0">
                      <span className="font-medium">{xmasRecordCode(r.kind, r.number)}</span> · {r.site.name} · {r.post}
                      <span className="block text-xs text-subtle">
                        {formatDateTime(r.occurredAt)}
                        {r.kind === "SIGHTING" ? ` · ${r.quantity} globo(s)` : r.landingPlace ? ` · ${r.landingPlace}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      {r.fireStarted && <Badge tone="danger">Conato</Badge>}
                      <Badge tone={XMAS_KIND_TONES[r.kind]}>{XMAS_KIND_LABELS[r.kind]}</Badge>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Últimas entregas de turno"
            actions={
              <ButtonLink href={`/christmas/handovers?${qs}`} variant="ghost" size="sm">
                Ver todas
              </ButtonLink>
            }
          />
          {d.recentHandovers.length === 0 ? (
            <CardBody className="text-sm text-subtle">Sin entregas en el periodo.</CardBody>
          ) : (
            <ul className="divide-y divide-border">
              {d.recentHandovers.map((h) => (
                <li key={h.id}>
                  <Link href={`/christmas/handovers/${h.id}`} className="block px-4 py-2.5 text-sm hover:bg-surface-muted">
                    <span className="font-medium">{xmasHandoverCode(h.number)}</span> · {h.site.name} · {h.post}
                    <span className="block text-xs text-subtle">
                      Turno {XMAS_SHIFT_LABELS[h.shift]} del {dmy(h.shiftDate.toISOString().slice(0, 10))} · {h.deliverName} → {h.receiverName}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {d.gallery.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader title="Capturas" />
            <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {d.gallery.map((g) => (
                <Link key={g.id} href={`/christmas/records/${g.id}`} className="group block overflow-hidden rounded-lg border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/christmas/photo/${g.photos[0]!.id}`}
                    alt={`Captura ${xmasRecordCode(g.kind, g.number)}`}
                    className="aspect-square w-full object-cover"
                    loading="lazy"
                  />
                  <p className="p-2 text-xs">
                    <span className="font-medium">{xmasRecordCode(g.kind, g.number)}</span> · {g.site.name}
                    <span className="block text-subtle">{formatDateTime(g.occurredAt)}</span>
                  </p>
                </Link>
              ))}
            </CardBody>
          </Card>
        )}
      </div>
    </>
  );
}
