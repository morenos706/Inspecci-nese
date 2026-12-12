import { Boxes, PackageOpen, Plus, TriangleAlert, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard } from "@/components/ui/stat-card";
import { EquipmentTabs } from "@/components/equipment/equipment-tabs";
import { EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { formatQuantity } from "@/lib/utils";
import { itemsQuerySchema } from "@/lib/validation/equipment";
import { requirePagePermission } from "@/server/auth/current-user";
import { equipmentSummary, listItems } from "@/server/services/equipment.service";

export const metadata = { title: "Dotación" };

export default async function EquipmentPage({ searchParams }: PageProps<"/brigade/equipment">) {
  const user = await requirePagePermission("equipment.read", "equipment.manage");
  const query = itemsQuerySchema.parse(await searchParams);
  const [result, summary] = await Promise.all([listItems(query), equipmentSummary()]);
  const canManage = user.permissions.has("equipment.manage");

  return (
    <>
      <PageHeader
        title="Dotación"
        description="Inventario de dotación de la brigada, entregas a los integrantes y control de existencias."
        actions={
          canManage && (
            <ButtonLink href="/brigade/equipment/items/new">
              <Plus className="h-4 w-4" aria-hidden /> Agregar elemento
            </ButtonLink>
          )
        }
      />
      <EquipmentTabs active="/brigade/equipment" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Elementos en inventario" value={summary.items} icon={Boxes} tone="neutral" />
        <StatCard label="Unidades disponibles" value={formatQuantity(summary.units)} icon={PackageOpen} tone="neutral" />
        <StatCard label="Bajo stock mínimo" value={summary.lowStock} icon={TriangleAlert} tone={summary.lowStock ? "danger" : "success"} href="/brigade/equipment?low=1" />
        <StatCard label="Entregas pendientes" value={summary.pendingDeliveries} icon={Truck} tone={summary.pendingDeliveries ? "warning" : "success"} hint={`${summary.pendingUnits} unidades`} href="/brigade/equipment/deliveries?status=PENDING" />
      </div>
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por descripción, talla o ubicación"
          resetHref="/brigade/equipment"
          selects={[
            { name: "category", label: "Categoría", value: query.category, options: EQUIPMENT_CATEGORIES.map((c) => ({ value: c, label: c })) },
            { name: "low", label: "Existencias", value: query.low, options: [{ value: "1", label: "Bajo stock mínimo" }] },
          ]}
        />
        <DataList
          caption="Inventario de dotación"
          rows={result.items}
          rowKey={(i) => i.id}
          rowHref={(i) => `/brigade/equipment/items/${i.id}`}
          empty={
            <EmptyState
              icon={Boxes}
              title="No hay elementos"
              description="Agrega los elementos de dotación (uno por talla) con su existencia inicial."
              action={canManage && <ButtonLink href="/brigade/equipment/items/new">Agregar elemento</ButtonLink>}
            />
          }
          columns={[
            {
              key: "name",
              header: "Elemento",
              cell: (i) => (
                <span>
                  {i.name}
                  <span className="block text-xs font-normal text-subtle">{i.category}</span>
                </span>
              ),
            },
            { key: "size", header: "Talla", cell: (i) => i.size ?? "—" },
            {
              key: "stock",
              header: "Existencias",
              cell: (i) => (
                <span className="flex flex-wrap items-center gap-1 tabular-nums">
                  {formatQuantity(i.stock)} {i.unit.toLowerCase()}
                  {i.minStock > 0 && i.stock <= i.minStock && <Badge tone="danger">Bajo mínimo</Badge>}
                </span>
              ),
            },
            { key: "min", header: "Mínimo", hideOnMobile: true, cell: (i) => (i.minStock ? formatQuantity(i.minStock) : "—") },
            { key: "location", header: "Ubicación", hideOnMobile: true, cell: (i) => i.location ?? "—" },
            { key: "active", header: "Estado", hideOnMobile: true, cell: (i) => (i.active ? <Badge tone="success">Activo</Badge> : <Badge>Inactivo</Badge>) },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/brigade/equipment" searchParams={{ q: query.q, category: query.category, low: query.low }} />
      </Card>
    </>
  );
}
