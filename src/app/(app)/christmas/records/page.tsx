import { Eye, FileSpreadsheet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { XmasTabs } from "@/components/christmas/xmas-tabs";
import {
  XMAS_DIRECTIONS,
  XMAS_KIND_LABELS,
  XMAS_KIND_TONES,
  XMAS_SHIFT_LABELS,
  XMAS_SHIFTS,
  XMAS_TRAJECTORIES,
  xmasHandoverCode,
  xmasRecordCode,
} from "@/lib/christmas";
import { formatDateTime } from "@/lib/utils";
import { xmasQuerySchema } from "@/lib/validation/christmas";
import { requirePagePermission } from "@/server/auth/current-user";
import { defaultPeriod, listRecords, xmasFormOptions } from "@/server/services/christmas.service";

export const metadata = { title: "Avistamientos y capturas" };

export default async function XmasRecordsPage({ searchParams }: PageProps<"/christmas/records">) {
  const user = await requirePagePermission("christmas.read", "christmas.register", "christmas.manage");
  const query = xmasQuerySchema.parse(await searchParams);
  const [result, options] = await Promise.all([listRecords(query, user), xmasFormOptions()]);
  const p = defaultPeriod();
  const params = { q: query.q, from: query.from, to: query.to, site: query.site, shift: query.shift, kind: query.kind, voided: query.voided };
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();

  return (
    <>
      <PageHeader
        title="Plan Navidad"
        description={`Avistamientos y capturas del ${(query.from ?? p.from).split("-").reverse().join("/")} al ${(query.to ?? p.to).split("-").reverse().join("/")}.`}
        actions={
          <ButtonLink href={`/api/reports/christmas/records${qs ? `?${qs}` : ""}`} variant="outline" prefetch={false}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel
          </ButtonLink>
        }
      />
      <XmasTabs active="/christmas/records" />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por número, puesto, quién reporta, lugar u observaciones"
          resetHref="/christmas/records"
          hidden={{ from: query.from, to: query.to }}
          selects={[
            {
              name: "kind",
              label: "Tipo",
              value: query.kind,
              options: (["SIGHTING", "CAPTURE"] as const).map((k) => ({ value: k, label: XMAS_KIND_LABELS[k] })),
            },
            { name: "site", label: "Sede", value: query.site, options: options.sites.map((s) => ({ value: s.id, label: s.name })) },
            { name: "shift", label: "Turno", value: query.shift, options: XMAS_SHIFTS.map((s) => ({ value: s, label: XMAS_SHIFT_LABELS[s] })) },
            { name: "voided", label: "Anulados", value: query.voided, options: [{ value: "1", label: "Ver anulados" }] },
          ]}
        />
        <DataList
          caption="Avistamientos y capturas"
          rows={result.items}
          rowKey={(r) => r.id}
          rowHref={(r) => `/christmas/records/${r.id}`}
          empty={<EmptyState icon={Eye} title="Sin registros" description="No hay avistamientos ni capturas con estos filtros." />}
          columns={[
            {
              key: "code",
              header: "Registro",
              cell: (r) => (
                <span>
                  {xmasRecordCode(r.kind, r.number)} · {r.site.name}
                  <span className="block text-xs font-normal text-subtle">
                    {r.post} · {r.reporterName}
                  </span>
                </span>
              ),
            },
            { key: "date", header: "Fecha y hora", cell: (r) => formatDateTime(r.occurredAt) },
            { key: "shift", header: "Turno", hideOnMobile: true, cell: (r) => XMAS_SHIFT_LABELS[r.shift] },
            {
              key: "detail",
              header: "Detalle",
              hideOnMobile: true,
              cell: (r) =>
                r.kind === "SIGHTING"
                  ? [
                      `${r.quantity} globo(s)`,
                      r.direction ? XMAS_DIRECTIONS[r.direction as keyof typeof XMAS_DIRECTIONS] : null,
                      r.trajectory ? XMAS_TRAJECTORIES[r.trajectory as keyof typeof XMAS_TRAJECTORIES] : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : `${r.landingPlace ?? ""}${r._count.photos ? ` · ${r._count.photos} foto(s)` : ""}`,
            },
            {
              key: "state",
              header: "Estado",
              cell: (r) => (
                <span className="flex flex-wrap gap-1">
                  <Badge tone={XMAS_KIND_TONES[r.kind]}>{XMAS_KIND_LABELS[r.kind]}</Badge>
                  {r.fireStarted && <Badge tone="danger">Conato</Badge>}
                  {r.voided ? (
                    <Badge tone="neutral">Anulado</Badge>
                  ) : r.handover ? (
                    <Badge tone="success">{xmasHandoverCode(r.handover.number)}</Badge>
                  ) : (
                    <Badge tone="warning">Sin entrega</Badge>
                  )}
                </span>
              ),
            },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/christmas/records" searchParams={params} />
      </Card>
    </>
  );
}
