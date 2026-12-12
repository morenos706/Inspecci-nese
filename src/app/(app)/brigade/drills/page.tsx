import { Plus, Siren } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { DrillTabs } from "@/components/drills/drill-tabs";
import { DRILL_OPTIONS, DRILL_STATUS_LABELS, DRILL_STATUS_TONES } from "@/lib/drills";
import { formatDate, formatNumber, formatQuantity } from "@/lib/utils";
import { drillsQuerySchema } from "@/lib/validation/drills";
import { requirePagePermission } from "@/server/auth/current-user";
import { listDrills } from "@/server/services/drills.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Simulacros" };

export default async function DrillsPage({ searchParams }: PageProps<"/brigade/drills">) {
  const user = await requirePagePermission("drills.read", "drills.manage");
  const query = drillsQuerySchema.parse(await searchParams);
  const [result, sites] = await Promise.all([listDrills(query), listSiteOptions()]);
  const canManage = user.permissions.has("drills.manage");
  const thisYear = new Date().getFullYear();

  return (
    <>
      <PageHeader
        title="Simulacros"
        description="Simulacros y actividades de emergencia: planeación, participantes, resultados e informe."
        actions={
          canManage && (
            <ButtonLink href="/brigade/drills/new">
              <Plus className="h-4 w-4" aria-hidden /> Programar simulacro
            </ButtonLink>
          )
        }
      />
      <DrillTabs active="/brigade/drills" />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por nombre, escenario o responsable"
          resetHref="/brigade/drills"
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
              options: (["PROGRAMMED", "RESCHEDULED", "DONE", "CANCELLED"] as const).map((s) => ({ value: s, label: DRILL_STATUS_LABELS[s] })),
            },
            { name: "activityType", label: "Tipo", value: query.activityType, options: DRILL_OPTIONS.activityType.map((a) => ({ value: a, label: a })) },
            { name: "siteId", label: "Sede", value: query.siteId, options: sites.map((s) => ({ value: s.id, label: s.name })) },
          ]}
        />
        <DataList
          caption="Simulacros"
          rows={result.items}
          rowKey={(d) => d.id}
          rowHref={(d) => `/brigade/drills/${d.id}`}
          empty={
            <EmptyState
              icon={Siren}
              title="No hay simulacros"
              description="Programa el primer simulacro del plan anual."
              action={canManage && <ButtonLink href="/brigade/drills/new">Programar simulacro</ButtonLink>}
            />
          }
          columns={[
            {
              key: "name",
              header: "Actividad",
              cell: (d) => (
                <span>
                  {d.name}
                  <span className="block text-xs font-normal text-subtle">
                    {formatNumber(d.number)} · {[d.activityType, d.threat].filter(Boolean).join(" · ")}
                  </span>
                </span>
              ),
            },
            { key: "date", header: "Fecha", cell: (d) => `${formatDate(d.date)}${d.time ? ` ${d.time}` : ""}` },
            { key: "site", header: "Sede", hideOnMobile: true, cell: (d) => d.site?.name ?? "—" },
            {
              key: "people",
              header: "Participación",
              cell: (d) => (d.status === "DONE" ? `${d.participants.length} de ${d._count.participants}` : `${d._count.participants} convocados`),
            },
            {
              key: "evac",
              header: "Evacuación",
              hideOnMobile: true,
              cell: (d) => (d.evacuationMinutes !== null ? `${formatQuantity(d.evacuationMinutes)} min` : "—"),
            },
            {
              key: "status",
              header: "Estado",
              cell: (d) => (
                <span className="flex flex-wrap gap-1">
                  <Badge tone={DRILL_STATUS_TONES[d.status]}>{DRILL_STATUS_LABELS[d.status]}</Badge>
                  {!d.inAnnualPlan && <Badge>Fuera del plan</Badge>}
                </span>
              ),
            },
          ]}
        />
        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          basePath="/brigade/drills"
          searchParams={{ q: query.q, year: query.year ? String(query.year) : undefined, status: query.status, activityType: query.activityType, siteId: query.siteId }}
        />
      </Card>
    </>
  );
}
