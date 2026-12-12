import { AlertTriangle, ClipboardList, FileSpreadsheet, FolderOpen, Plus, Stamp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard } from "@/components/ui/stat-card";
import { IncidentTabs } from "@/components/incidents/incident-tabs";
import { incidentCode, INCIDENT_STATUS_LABELS, INCIDENT_STATUS_TONES } from "@/lib/incidents";
import { PRIORITIES, PRIORITY_LABELS, PRIORITY_TONES } from "@/lib/labels";
import { formatDateTime } from "@/lib/utils";
import { incidentsQuerySchema } from "@/lib/validation/incidents";
import { requirePagePermission } from "@/server/auth/current-user";
import { canManageIncidents, incidentFormOptions, incidentSummary, listIncidents } from "@/server/services/incidents.service";

export const metadata = { title: "Novedades" };

export default async function IncidentsPage({ searchParams }: PageProps<"/incidents">) {
  const user = await requirePagePermission("incidents.read", "incidents.create", "incidents.manage");
  const query = incidentsQuerySchema.parse(await searchParams);
  const [result, summary, options] = await Promise.all([listIncidents(query, user), incidentSummary(user), incidentFormOptions()]);
  const canCreate = user.permissions.has("incidents.create") || user.permissions.has("incidents.manage");
  const canManage = canManageIncidents(user);
  const params = {
    q: query.q,
    status: query.status,
    priority: query.priority,
    category: query.category,
    process: query.process,
    site: query.site,
    mine: query.mine,
    from: query.from,
    to: query.to,
  };
  const exportQs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();

  return (
    <>
      <PageHeader
        title="Novedades"
        description="Bitácora de novedades de seguridad: registro, seguimiento, firmas y constancia."
        actions={
          <>
            <ButtonLink href={`/api/reports/incidents${exportQs ? `?${exportQs}` : ""}`} variant="outline" prefetch={false}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel
            </ButtonLink>
            {canCreate && (
              <ButtonLink href="/incidents/new">
                <Plus className="h-4 w-4" aria-hidden /> Registrar novedad
              </ButtonLink>
            )}
          </>
        }
      />
      <IncidentTabs active="/incidents" canManage={canManage} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Abiertas" value={summary.open} icon={FolderOpen} tone={summary.open ? "warning" : "success"} href="/incidents?status=OPEN" />
        <StatCard
          label="Abiertas de prioridad alta o crítica"
          value={summary.critical}
          icon={AlertTriangle}
          tone={summary.critical ? "danger" : "success"}
        />
        <StatCard label="Registradas este mes" value={summary.month} icon={ClipboardList} tone="neutral" />
        <StatCard label="Cerradas pendientes de aprobación" value={summary.toApprove} icon={Stamp} tone={summary.toApprove ? "warning" : "success"} />
      </div>
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por número, descripción, acciones o responsable"
          resetHref="/incidents"
          hidden={{ from: query.from, to: query.to }}
          selects={[
            {
              name: "status",
              label: "Estado",
              value: query.status,
              options: [
                { value: "OPEN", label: "Abiertas (pendientes y en proceso)" },
                ...(["PENDING", "IN_PROGRESS", "SOLVED"] as const).map((s) => ({ value: s, label: INCIDENT_STATUS_LABELS[s] })),
                { value: "VOIDED", label: "Anuladas" },
              ],
            },
            {
              name: "priority",
              label: "Prioridad",
              value: query.priority,
              options: PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
            },
            { name: "category", label: "Tipo", value: query.category, options: options.categories.map((c) => ({ value: c.id, label: c.name })) },
            { name: "process", label: "Proceso", value: query.process, options: options.processes.map((c) => ({ value: c.id, label: c.name })) },
            { name: "site", label: "Sede", value: query.site, options: options.sites.map((c) => ({ value: c.id, label: c.name })) },
            { name: "mine", label: "Mías", value: query.mine, options: [{ value: "1", label: "Registradas por mí o a mi cargo" }] },
          ]}
        />
        <DataList
          caption="Novedades"
          rows={result.items}
          rowKey={(n) => n.id}
          rowHref={(n) => `/incidents/${n.id}`}
          empty={
            <EmptyState
              icon={ClipboardList}
              title="No hay novedades"
              description="No se encontraron novedades con estos filtros."
              action={canCreate && <ButtonLink href="/incidents/new">Registrar novedad</ButtonLink>}
            />
          }
          columns={[
            {
              key: "number",
              header: "Novedad",
              cell: (n) => (
                <span>
                  {incidentCode(n.number)} · {n.category.name}
                  <span className="block max-w-md truncate text-xs font-normal text-subtle">{n.description}</span>
                </span>
              ),
            },
            { key: "date", header: "Fecha", cell: (n) => formatDateTime(n.occurredAt) },
            { key: "process", header: "Proceso", hideOnMobile: true, cell: (n) => [n.process?.name, n.site?.name].filter(Boolean).join(" · ") },
            { key: "responsible", header: "Responsable", hideOnMobile: true, cell: (n) => n.responsible.name },
            {
              key: "status",
              header: "Estado",
              cell: (n) => {
                const signed = new Set(n.signatures.map((s) => s.type));
                return (
                  <span className="flex flex-wrap gap-1">
                    {n.voided ? (
                      <Badge tone="neutral">Anulada</Badge>
                    ) : (
                      <Badge tone={INCIDENT_STATUS_TONES[n.status]}>{INCIDENT_STATUS_LABELS[n.status]}</Badge>
                    )}
                    <Badge tone={PRIORITY_TONES[n.priority]}>{PRIORITY_LABELS[n.priority]}</Badge>
                    {signed.has("APPROVAL") ? (
                      <Badge tone="success">Aprobada</Badge>
                    ) : !signed.has("REPORT") && !n.voided ? (
                      <Badge tone="warning">Sin firma</Badge>
                    ) : null}
                  </span>
                );
              },
            },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/incidents" searchParams={params} />
      </Card>
    </>
  );
}
