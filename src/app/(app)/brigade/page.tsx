import Link from "next/link";
import {
  Cake,
  CalendarClock,
  DoorOpen,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  NotebookPen,
  ShieldPlus,
  Shirt,
  Siren,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TRAINING_STATUS_LABELS, TRAINING_STATUS_TONES, type TrainingStatus } from "@/lib/brigade";
import { whenLabel, daysBetweenISO } from "@/lib/brigade-alerts";
import { formatDate } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { brigadeDashboard, type UpcomingActivity } from "@/server/services/brigade-dashboard.service";

export const metadata = { title: "Tablero de la brigada" };

const day = (iso: string) => formatDate(`${iso}T12:00:00Z`);

const KIND: Record<UpcomingActivity["kind"], { label: string; tone: "info" | "warning" | "neutral"; icon: typeof Siren }> = {
  training: { label: "Capacitación", tone: "info", icon: GraduationCap },
  drill: { label: "Simulacro", tone: "warning", icon: Siren },
  meeting: { label: "Comité", tone: "neutral", icon: NotebookPen },
};

const TRAINING_ORDER: TrainingStatus[] = ["COMPLETE", "IN_PROGRESS", "PENDING", "EXPIRED"];

export default async function BrigadeDashboardPage() {
  const user = await requirePagePermission("brigade.read", "brigade.manage");
  const d = await brigadeDashboard(user);
  const can = (code: string) => user.permissions.has(code);
  const totalBrigadiers = d.members.brigadiers;

  return (
    <>
      <PageHeader
        title="Tablero de la brigada"
        description="Estado general de la brigada de emergencias: integrantes, formación, próximas actividades, compromisos y dotación."
        actions={
          <div className="flex flex-wrap gap-2">
            {can("people.manage") && (
              <ButtonLink href="/brigade/import" variant="outline">
                <FileUp className="h-4 w-4" aria-hidden /> Importar desde Excel
              </ButtonLink>
            )}
            <ButtonLink href="/api/reports/brigade?format=xlsx" variant="outline" prefetch={false}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Exportar consolidado
            </ButtonLink>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Brigadistas activos" value={d.members.brigadiers} icon={ShieldPlus} href="/brigade/members/brigadistas" />
        <StatCard
          label="Coordinadores de evacuación"
          value={d.members.coordinators}
          icon={DoorOpen}
          tone="sky"
          href="/brigade/members/coordinadores"
        />
        <StatCard label="Comité de emergencias" value={d.members.committee} icon={UsersRound} tone="success" href="/brigade/members/comite" />
        {d.commitments ? (
          <StatCard
            label="Compromisos abiertos"
            value={d.commitments.open}
            icon={NotebookPen}
            tone={d.commitments.overdue ? "danger" : "success"}
            hint={d.commitments.overdue ? `${d.commitments.overdue} vencido(s)` : "Ninguno vencido"}
            href="/brigade/committee/commitments"
          />
        ) : (
          d.year.drills !== null && (
            <StatCard label="Simulacros realizados este año" value={d.year.drills} icon={Siren} tone="neutral" href="/brigade/drills" />
          )
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {d.training && (
            <Card>
              <CardHeader
                title="Formación de los brigadistas"
                description="Estado de capacitación calculado con el historial de formación y los cursos obligatorios."
                actions={
                  <Link href="/brigade/training/pending" className="text-sm font-medium text-primary hover:underline">
                    Ver pendientes
                  </Link>
                }
              />
              <CardBody className="space-y-4">
                {totalBrigadiers === 0 ? (
                  <p className="text-sm text-subtle">Aún no hay brigadistas activos.</p>
                ) : (
                  <>
                    <div className="flex h-3 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                      {TRAINING_ORDER.map((s) => {
                        const n = d.training?.[s] ?? 0;
                        if (!n) return null;
                        const color = {
                          COMPLETE: "bg-success",
                          IN_PROGRESS: "bg-primary",
                          PENDING: "bg-warning",
                          EXPIRED: "bg-danger",
                        }[s];
                        return <span key={s} className={color} style={{ width: `${(n / totalBrigadiers) * 100}%` }} />;
                      })}
                    </div>
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {TRAINING_ORDER.map((s) => (
                        <li key={s} className="rounded-lg border border-border p-3">
                          <p className="text-xl font-semibold tabular-nums">{d.training?.[s] ?? 0}</p>
                          <Badge tone={TRAINING_STATUS_TONES[s]}>{TRAINING_STATUS_LABELS[s]}</Badge>
                        </li>
                      ))}
                      <li className="rounded-lg border border-border p-3">
                        <p className="text-xl font-semibold tabular-nums">{d.training.NONE ?? 0}</p>
                        <Badge tone="neutral">Sin registros</Badge>
                      </li>
                    </ul>
                  </>
                )}
                <p className="text-xs text-subtle">
                  {d.year.trainings !== null && `Capacitaciones realizadas este año: ${d.year.trainings}. `}
                  {d.year.drills !== null && `Simulacros realizados este año: ${d.year.drills}.`}
                </p>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Próximas actividades"
              description={`Capacitaciones, simulacros y reuniones del comité en los próximos ${d.horizonDays} días.`}
            />
            <CardBody>
              {d.upcoming.length === 0 ? (
                <p className="text-sm text-subtle">No hay actividades programadas en los próximos {d.horizonDays} días.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {d.upcoming.map((a) => {
                    const k = KIND[a.kind];
                    const days = daysBetweenISO(d.today, a.date);
                    return (
                      <li key={`${a.kind}:${a.id}`}>
                        <Link href={a.href} className="flex items-center gap-3 py-3 hover:bg-surface-muted/50">
                          <k.icon className="h-5 w-5 shrink-0 text-subtle" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{a.name}</span>
                            <span className="text-xs text-subtle">
                              {day(a.date)}
                              {a.time ? ` · ${a.time}` : ""} · {whenLabel(days)}
                            </span>
                          </span>
                          <Badge tone={k.tone}>{k.label}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          {d.certificates.length > 0 && (
            <Card>
              <CardHeader title="Certificados por vencer" description={`Formación aprobada que vence en los próximos ${d.horizonDays} días.`} />
              <CardBody>
                <ul className="divide-y divide-border">
                  {d.certificates.map((c) => (
                    <li key={c.id}>
                      <Link href={`/brigade/people/${c.personId}`} className="flex items-center gap-3 py-3 hover:bg-surface-muted/50">
                        <CalendarClock className="h-5 w-5 shrink-0 text-warning" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.personName}</span>
                          <span className="text-xs text-subtle">{c.course}</span>
                        </span>
                        <span className="text-right text-xs text-subtle">
                          {day(c.expiresAt)}
                          <span className="block">{whenLabel(daysBetweenISO(d.today, c.expiresAt))}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {d.equipment && (
            <Card>
              <CardHeader title="Dotación" />
              <CardBody className="space-y-3">
                <Link
                  href="/brigade/equipment/deliveries?status=PENDING"
                  className="flex items-center gap-3 rounded-lg border border-border p-3 hover:border-border-strong"
                >
                  <Shirt className="h-5 w-5 text-subtle" aria-hidden />
                  <span className="flex-1 text-sm">Entregas pendientes</span>
                  <span className="text-lg font-semibold tabular-nums">{d.equipment.pending}</span>
                </Link>
                <Link
                  href="/brigade/equipment?low=1"
                  className="flex items-center gap-3 rounded-lg border border-border p-3 hover:border-border-strong"
                >
                  <TriangleAlert className={d.equipment.lowStock ? "h-5 w-5 text-danger" : "h-5 w-5 text-subtle"} aria-hidden />
                  <span className="flex-1 text-sm">Bajo stock mínimo</span>
                  <span className="text-lg font-semibold tabular-nums">{d.equipment.lowStock}</span>
                </Link>
              </CardBody>
            </Card>
          )}

          {d.birthdays && (
            <Card>
              <CardHeader title="Cumpleaños" description={`Próximos ${d.horizonDays} días`} />
              <CardBody>
                {d.birthdays.length === 0 ? (
                  <p className="text-sm text-subtle">No hay cumpleaños próximos.</p>
                ) : (
                  <ul className="space-y-3">
                    {d.birthdays.map((b) => (
                      <li key={b.id}>
                        <Link href={`/brigade/people/${b.id}`} className="flex items-center gap-3 hover:underline">
                          <Cake className={b.days === 0 ? "h-5 w-5 text-success" : "h-5 w-5 text-subtle"} aria-hidden />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.name}</span>
                          <span className="text-xs text-subtle">
                            {day(b.date).slice(0, 5)} · {whenLabel(b.days)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
