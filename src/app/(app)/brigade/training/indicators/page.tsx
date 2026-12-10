import { CalendarCheck, CalendarX2, Clock, GraduationCap, UserCheck, UsersRound } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TrainingTabs } from "@/components/training/training-tabs";
import { requirePagePermission } from "@/server/auth/current-user";
import { trainingIndicators } from "@/server/services/training.service";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Indicadores de formación" };

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default async function TrainingIndicatorsPage({ searchParams }: PageProps<"/brigade/training/indicators">) {
  await requirePagePermission("training.read", "training.manage");
  const sp = await searchParams;
  const current = new Date().getFullYear();
  const year = Number(sp.year) >= 2000 && Number(sp.year) <= 2100 ? Number(sp.year) : current;
  const k = await trainingIndicators(year);
  const pct = (v: number | null) => (v === null ? "—" : `${v} %`);
  return (
    <>
      <PageHeader
        title="Formación"
        description={`Indicadores del plan de capacitación ${year}.`}
        actions={
          <div className="flex gap-1">
            {[current - 1, current].map((y) => (
              <ButtonLink key={y} href={`/brigade/training/indicators?year=${y}`} variant={y === year ? "secondary" : "ghost"} size="sm">
                {y}
              </ButtonLink>
            ))}
          </div>
        }
      />
      <TrainingTabs active="/brigade/training/indicators" />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Cumplimiento del plan anual" value={pct(k.planCompliance)} icon={CalendarCheck} hint={`${k.donePlan} de ${k.plan} capacitaciones del plan realizadas`} />
        <StatCard label="Del plan vencidas sin realizar" value={k.overdue} icon={CalendarX2} tone={k.overdue ? "danger" : "success"} />
        <StatCard label="Asistencia" value={pct(k.attendanceRate)} icon={UserCheck} tone="success" hint={`${k.attended} de ${k.invited} convocados`} />
        <StatCard label="Horas de formación" value={k.hours.toLocaleString("es-CO")} icon={Clock} tone="neutral" />
        <StatCard label="Personas formadas" value={k.peopleTrained} icon={GraduationCap} tone="neutral" />
        <StatCard label="Con formación pendiente (hoy)" value={k.pending} icon={UsersRound} tone={k.pending ? "warning" : "success"} href="/brigade/training/pending" />
      </div>
      <Card>
        <CardHeader title="Capacitaciones por mes" description={`${k.programmed} programadas · ${k.done} realizadas · ${k.cancelled} canceladas`} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Capacitaciones programadas y realizadas por mes</caption>
            <thead className="bg-surface-muted text-xs uppercase text-subtle">
              <tr>
                <th scope="col" className="px-4 py-2 text-left">Mes</th>
                <th scope="col" className="px-4 py-2 text-right">Programadas</th>
                <th scope="col" className="px-4 py-2 text-right">Realizadas</th>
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
    </>
  );
}
