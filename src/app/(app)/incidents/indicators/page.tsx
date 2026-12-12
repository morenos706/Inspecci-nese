import { CheckCircle2, ClipboardList, Stamp } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { PeriodPicker } from "@/components/charts/period-picker";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { IncidentTabs } from "@/components/incidents/incident-tabs";
import { env } from "@/lib/env";
import { monthLabel } from "@/lib/indicators";
import { formatDate, todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { canManageIncidents, incidentIndicators } from "@/server/services/incidents.service";

export const metadata = { title: "Indicadores de novedades" };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default async function IncidentIndicatorsPage({ searchParams }: PageProps<"/incidents/indicators">) {
  const user = await requirePagePermission("incidents.read", "incidents.create", "incidents.manage");
  const sp = await searchParams;
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const pick = (v: unknown) => (typeof v === "string" && ISO.test(v) ? v : undefined);
  let to = pick(sp.to) ?? today;
  if (to > today) to = today;
  let from = pick(sp.from) ?? `${today.slice(0, 4)}-01-01`;
  if (from > to) from = to;
  const k = await incidentIndicators(user, from, to);
  const items = (rows: { label: string; value: number }[]) => rows.map((r) => ({ key: r.label, label: r.label, value: r.value }));
  const qs = (extra: string) => `/incidents?from=${from}&to=${to}${extra}`;

  return (
    <>
      <PageHeader
        title="Novedades"
        description={`Indicadores del ${formatDate(`${from}T12:00:00Z`)} al ${formatDate(`${to}T12:00:00Z`)} (sin anuladas).`}
      />
      <IncidentTabs active="/incidents/indicators" canManage={canManageIncidents(user)} />
      <form key={`${from}${to}`} method="get" className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-5">
        <PeriodPicker from={from} to={to} today={today} />
        <Input type="date" name="from" defaultValue={from} max={today} aria-label="Desde" className="h-10" />
        <Input type="date" name="to" defaultValue={to} max={today} aria-label="Hasta" className="h-10" />
        <Button type="submit" variant="outline" className="h-10">
          Aplicar
        </Button>
      </form>
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Novedades registradas" value={k.total} icon={ClipboardList} tone="neutral" href={qs("")} />
        <StatCard
          label="Solucionadas"
          value={k.solvedShare === null ? "—" : `${k.solvedShare} %`}
          icon={CheckCircle2}
          tone="success"
          hint={`${k.solved} de ${k.total}`}
          href={qs("&status=SOLVED")}
        />
        <StatCard
          label="Solucionadas con aprobación firmada"
          value={k.approved}
          icon={Stamp}
          tone="primary"
          hint={`${k.solved - k.approved} sin aprobar`}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Novedades por mes" />
          <CardBody>
            <ColumnChart
              data={k.byMonth.map((m) => ({ key: m.month, label: monthLabel(m.month), value: m.value }))}
              seriesLabel="Novedades"
              caption="Novedades registradas por mes"
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por estado" />
          <CardBody>
            <BarList items={items(k.byStatus)} caption="Novedades por estado" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por prioridad" />
          <CardBody>
            <BarList items={items(k.byPriority)} caption="Novedades por prioridad" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por tipo de novedad" />
          <CardBody>
            <BarList items={items(k.byCategory)} caption="Novedades por tipo" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por proceso / área" />
          <CardBody>
            <BarList items={items(k.byProcess)} caption="Novedades por proceso" />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
