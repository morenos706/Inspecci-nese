import Link from "next/link";
import { History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EquipmentTabs } from "@/components/equipment/equipment-tabs";
import { MOVEMENT_TYPE_LABELS } from "@/lib/equipment";
import { formatDate, formatQuantity } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { listMovements } from "@/server/services/equipment.service";

export const metadata = { title: "Movimientos de dotación" };

export default async function MovementsPage({ searchParams }: PageProps<"/brigade/equipment/movements">) {
  await requirePagePermission("equipment.read", "equipment.manage");
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));
  const result = await listMovements(page);
  return (
    <>
      <PageHeader title="Dotación" description="Kárdex general: ingresos, entregas, ajustes y bajas." />
      <EquipmentTabs active="/brigade/equipment/movements" />
      <Card>
        <DataList
          caption="Movimientos de inventario"
          rows={result.items}
          rowKey={(m) => m.id}
          rowHref={(m) => `/brigade/equipment/items/${m.item.id}`}
          empty={<EmptyState icon={History} title="Sin movimientos" description="Aún no hay movimientos de inventario." />}
          columns={[
            { key: "item", header: "Elemento", cell: (m) => `${m.item.name}${m.item.size ? ` · ${m.item.size}` : ""}` },
            { key: "date", header: "Fecha", cell: (m) => formatDate(m.date) },
            { key: "type", header: "Tipo", cell: (m) => MOVEMENT_TYPE_LABELS[m.type] },
            {
              key: "qty",
              header: "Cantidad",
              cell: (m) => (
                <span className={`tabular-nums ${m.quantity < 0 ? "text-danger" : "text-success"}`}>
                  {m.quantity > 0 ? "+" : ""}
                  {formatQuantity(m.quantity)}
                </span>
              ),
            },
            {
              key: "detail",
              header: "Detalle",
              hideOnMobile: true,
              cell: (m) =>
                m.delivery?.person ? (
                  <Link href={`/brigade/people/${m.delivery.person.id}`} className="hover:underline">
                    {m.delivery.person.firstName} {m.delivery.person.lastName}
                  </Link>
                ) : (
                  (m.notes ?? "—")
                ),
            },
            { key: "user", header: "Registró", hideOnMobile: true, cell: (m) => m.createdBy?.name ?? "—" },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/brigade/equipment/movements" searchParams={{}} />
      </Card>
    </>
  );
}
