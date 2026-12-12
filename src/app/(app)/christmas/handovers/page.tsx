import { ClipboardSignature, FileSpreadsheet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { XmasTabs } from "@/components/christmas/xmas-tabs";
import { XMAS_SHIFT_LABELS, XMAS_SHIFTS, xmasHandoverCode } from "@/lib/christmas";
import { formatDateTime } from "@/lib/utils";
import { xmasQuerySchema } from "@/lib/validation/christmas";
import { requirePagePermission } from "@/server/auth/current-user";
import { canRegisterXmas, listHandovers, xmasFormOptions } from "@/server/services/christmas.service";

export const metadata = { title: "Entregas de turno" };

export default async function XmasHandoversPage({ searchParams }: PageProps<"/christmas/handovers">) {
  const user = await requirePagePermission("christmas.read", "christmas.register", "christmas.manage");
  const query = xmasQuerySchema.parse(await searchParams);
  const [result, options] = await Promise.all([listHandovers(query, user), xmasFormOptions()]);
  const params = { q: query.q, from: query.from, to: query.to, site: query.site, shift: query.shift, voided: query.voided };
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return (
    <>
      <PageHeader
        title="Plan Navidad"
        description="Entregas de turno firmadas por quien entrega y quien recibe."
        actions={
          <>
            <ButtonLink href={`/api/reports/christmas/handovers${qs ? `?${qs}` : ""}`} variant="outline" prefetch={false}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel
            </ButtonLink>
            {canRegisterXmas(user) && (
              <ButtonLink href="/christmas/handovers/new">
                <ClipboardSignature className="h-4 w-4" aria-hidden /> Entrega de turno
              </ButtonLink>
            )}
          </>
        }
      />
      <XmasTabs active="/christmas/handovers" />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por número, puesto, personas o novedades"
          resetHref="/christmas/handovers"
          hidden={{ from: query.from, to: query.to }}
          selects={[
            { name: "site", label: "Sede", value: query.site, options: options.sites.map((s) => ({ value: s.id, label: s.name })) },
            { name: "shift", label: "Turno", value: query.shift, options: XMAS_SHIFTS.map((s) => ({ value: s, label: XMAS_SHIFT_LABELS[s] })) },
            { name: "voided", label: "Anuladas", value: query.voided, options: [{ value: "1", label: "Ver anuladas" }] },
          ]}
        />
        <DataList
          caption="Entregas de turno"
          rows={result.items}
          rowKey={(h) => h.id}
          rowHref={(h) => `/christmas/handovers/${h.id}`}
          empty={<EmptyState icon={ClipboardSignature} title="Sin entregas" description="No hay entregas de turno con estos filtros." />}
          columns={[
            {
              key: "code",
              header: "Entrega",
              cell: (h) => (
                <span>
                  {xmasHandoverCode(h.number)} · {h.site.name}
                  <span className="block text-xs font-normal text-subtle">{h.post}</span>
                </span>
              ),
            },
            {
              key: "shift",
              header: "Turno",
              cell: (h) => `${XMAS_SHIFT_LABELS[h.shift]} del ${h.shiftDate.toISOString().slice(0, 10).split("-").reverse().join("/")}`,
            },
            { key: "people", header: "Entrega → recibe", hideOnMobile: true, cell: (h) => `${h.deliverName} → ${h.receiverName}` },
            {
              key: "totals",
              header: "Registros",
              hideOnMobile: true,
              cell: (h) => `${h.totalSightings} av. (${h.totalBalloons} globos) · ${h.totalCaptures} cap.`,
            },
            {
              key: "state",
              header: "Firmada",
              cell: (h) => (
                <span className="flex flex-wrap gap-1">
                  {h.voided ? <Badge tone="neutral">Anulada</Badge> : <Badge tone="success">{formatDateTime(h.signedAt)}</Badge>}
                  {[h.extinguisher, h.radio, h.flashlight].includes("ISSUE") && <Badge tone="warning">Equipos con novedad</Badge>}
                </span>
              ),
            },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/christmas/handovers" searchParams={params} />
      </Card>
    </>
  );
}
