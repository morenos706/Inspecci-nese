import { GraduationCap, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TrainingTabs } from "@/components/training/training-tabs";
import { SESSION_STATUS_LABELS, SESSION_STATUS_TONES, TRAINING_OPTIONS } from "@/lib/training";
import { formatDate, formatNumber } from "@/lib/utils";
import { sessionsQuerySchema } from "@/lib/validation/training";
import { requirePagePermission } from "@/server/auth/current-user";
import { listSessions } from "@/server/services/training.service";

export const metadata = { title: "Formación" };

export default async function TrainingPage({ searchParams }: PageProps<"/brigade/training">) {
  const user = await requirePagePermission("training.read", "training.manage");
  const query = sessionsQuerySchema.parse(await searchParams);
  const result = await listSessions(query);
  const canManage = user.permissions.has("training.manage");
  const thisYear = new Date().getFullYear();

  return (
    <>
      <PageHeader
        title="Formación"
        description="Capacitaciones de la brigada: programación, convocatoria, asistencia y certificados."
        actions={
          canManage && (
            <ButtonLink href="/brigade/training/new">
              <Plus className="h-4 w-4" aria-hidden /> Programar capacitación
            </ButtonLink>
          )
        }
      />
      <TrainingTabs active="/brigade/training" />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por nombre, tema o instructor"
          resetHref="/brigade/training"
          selects={[
            {
              name: "year",
              label: "Año",
              value: query.year ? String(query.year) : undefined,
              options: [thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => ({ value: String(y), label: String(y) })),
            },
            {
              name: "status",
              label: "Estado",
              value: query.status,
              options: (["PROGRAMMED", "RESCHEDULED", "DONE", "CANCELLED"] as const).map((s) => ({ value: s, label: SESSION_STATUS_LABELS[s] })),
            },
            { name: "audience", label: "Dirigida a", value: query.audience, options: TRAINING_OPTIONS.audience.map((a) => ({ value: a, label: a })) },
          ]}
        />
        <DataList
          caption="Capacitaciones"
          rows={result.items}
          rowKey={(s) => s.id}
          rowHref={(s) => `/brigade/training/${s.id}`}
          empty={
            <EmptyState
              icon={GraduationCap}
              title="No hay capacitaciones"
              description="Programa la primera capacitación del plan anual."
              action={canManage && <ButtonLink href="/brigade/training/new">Programar capacitación</ButtonLink>}
            />
          }
          columns={[
            {
              key: "name",
              header: "Capacitación",
              cell: (s) => (
                <span>
                  {s.name}
                  <span className="block text-xs font-normal text-subtle">
                    {formatNumber(s.number)} · {[s.modality, s.audience].filter(Boolean).join(" · ")}
                  </span>
                </span>
              ),
            },
            { key: "date", header: "Fecha", cell: (s) => `${formatDate(s.date)}${s.time ? ` ${s.time}` : ""}` },
            { key: "site", header: "Sede", hideOnMobile: true, cell: (s) => s.site?.name ?? "—" },
            { key: "instructor", header: "Instructor", hideOnMobile: true, cell: (s) => s.instructor ?? "—" },
            {
              key: "people",
              header: "Asistencia",
              cell: (s) => (s.status === "DONE" ? `${s.participants.length} de ${s._count.participants}` : `${s._count.participants} convocados`),
            },
            {
              key: "status",
              header: "Estado",
              cell: (s) => (
                <span className="flex flex-wrap gap-1">
                  <Badge tone={SESSION_STATUS_TONES[s.status]}>{SESSION_STATUS_LABELS[s.status]}</Badge>
                  {!s.inAnnualPlan && <Badge>Fuera del plan</Badge>}
                </span>
              ),
            },
          ]}
        />
        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          basePath="/brigade/training"
          searchParams={{ q: query.q, year: query.year ? String(query.year) : undefined, status: query.status, audience: query.audience }}
        />
      </Card>
    </>
  );
}
