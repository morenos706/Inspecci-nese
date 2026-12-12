import { CalendarCheck, CalendarX2, DoorOpen, Timer, UserCheck, UsersRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { DrillTabs } from "@/components/drills/drill-tabs";
import { formatQuantity } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { drillIndicators } from "@/server/services/drills.service";

export const metadata = { title: "Indicadores de simulacros" };

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default async function DrillIndicatorsPage({ searchParams }: PageProps<"/brigade/drills/indicators">) {
  await requirePagePermission("drills.read", "drills.manage");
  const sp = await searchParams;
  const current = new Date().getFullYear();
  const year = Number(sp.year) >= 2000 && Number(sp.year) <= 2100 ? Number(sp.year) : current;
  const k = await drillIndicators(year);
  const pct = (v: number | null) => (v === null ? "—" : `${v} %`);
  const min = (v: number | null) => (v === null ? "—" : `${formatQuantity(v)} min`);
  return (
    <>
      <PageHeader
        title="Simulacros"
        description={`Indicadores del plan de simulacros ${year}.`}
        actions={
          <div className="flex gap-1">
            {[current - 1, current].map((y) => (
              <ButtonLink key={y} href={`/brigade/drills/indicators?year=${y}`} variant={y === year ? "secondary" : "ghost"} size="sm">
                {y}
              </ButtonLink>
            ))}
          </div>
        }
      />
      <DrillTabs active="/brigade/drills/indicators" />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Cumplimiento del plan anual" value={pct(k.planCompliance)} icon={CalendarCheck} hint={`${k.donePlan} de ${k.plan} simulacros del plan realizados`} />
        <StatCard label="Del plan vencidos sin realizar" value={k.overdue} icon={CalendarX2} tone={k.overdue ? "danger" : "success"} />
        <StatCard label="Asistencia" value={pct(k.attendanceRate)} icon={UserCheck} tone="success" hint={`${k.attended} de ${k.invited} convocados · ${k.peopleParticipating} personas`} />
        <StatCard label="Personas evacuadas" value={formatQuantity(k.evacuated)} icon={UsersRound} tone="neutral" />
        <StatCard label="Tiempo promedio de respuesta" value={min(k.avgResponse)} icon={Timer} tone="neutral" />
        <StatCard label="Tiempo promedio de evacuación" value={min(k.avgEvacuation)} icon={DoorOpen} tone="neutral" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Simulacros por mes" description={`${k.programmed} programados · ${k.done} realizados · ${k.cancelled} cancelados`} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <caption className="sr-only">Simulacros programados y realizados por mes</caption>
              <thead className="bg-surface-muted text-xs uppercase text-subtle">
                <tr>
                  <th scope="col" className="px-4 py-2 text-left">Mes</th>
                  <th scope="col" className="px-4 py-2 text-right">Programados</th>
                  <th scope="col" className="px-4 py-2 text-right">Realizados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {k.months.map((m) => (
                  <tr key={m.month}>
                    <th scope="row" className="px-4 py-2 text-left font-medium">{MONTHS[m.month]}</th>
                    <td className="px-4 py-2 text-right">{m.programmed}</td>
                    <td className="px-4 py-2 text-right">{m.done}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="self-start">
          <CardHeader title="Realizados por escenario" />
          {k.byThreat.length ? (
            <ul className="divide-y divide-border text-sm">
              {k.byThreat.map(([threat, n]) => (
                <li key={threat} className="flex justify-between px-4 py-2 sm:px-6">
                  <span>{threat}</span>
                  <span className="font-medium tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 pb-4 text-sm text-muted sm:px-6">Aún no hay simulacros realizados este año.</p>
          )}
        </Card>
      </div>
    </>
  );
}
