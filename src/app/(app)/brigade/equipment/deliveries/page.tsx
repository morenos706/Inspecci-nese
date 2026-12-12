import { CheckCheck, Plus, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EquipmentTabs } from "@/components/equipment/equipment-tabs";
import { KitForm } from "@/components/equipment/kit-form";
import { DELIVERY_STATUS_LABELS, DELIVERY_STATUS_TONES, EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { formatDate } from "@/lib/utils";
import { deliveriesQuerySchema } from "@/lib/validation/equipment";
import { requirePagePermission } from "@/server/auth/current-user";
import { deliverNowAction } from "@/server/actions/equipment.actions";
import { listDeliveries } from "@/server/services/equipment.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Entregas de dotación" };

export default async function DeliveriesPage({ searchParams }: PageProps<"/brigade/equipment/deliveries">) {
  const user = await requirePagePermission("equipment.read", "equipment.manage");
  const query = deliveriesQuerySchema.parse(await searchParams);
  const canManage = user.permissions.has("equipment.manage");
  const [result, sites] = await Promise.all([listDeliveries(query), canManage ? listSiteOptions() : Promise.resolve([])]);

  return (
    <>
      <PageHeader
        title="Dotación"
        description="Entregas de dotación a los integrantes de la brigada."
        actions={
          canManage && (
            <ButtonLink href="/brigade/equipment/deliveries/new">
              <Plus className="h-4 w-4" aria-hidden /> Registrar entrega
            </ButtonLink>
          )
        }
      />
      <EquipmentTabs active="/brigade/equipment/deliveries" />
      {canManage && (
        <Card className="mb-6">
          <CardHeader title="Generar entregas pendientes del kit" description="Crea una entrega pendiente por integrante y elemento, con la talla registrada en su hoja de vida." />
          <CardBody>
            <KitForm sites={sites} />
          </CardBody>
        </Card>
      )}
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por nombre o documento del integrante"
          resetHref="/brigade/equipment/deliveries"
          selects={[
            { name: "status", label: "Estado", value: query.status, options: (["PENDING", "DELIVERED", "CANCELLED"] as const).map((s) => ({ value: s, label: DELIVERY_STATUS_LABELS[s] })) },
            { name: "category", label: "Elemento", value: query.category, options: EQUIPMENT_CATEGORIES.map((c) => ({ value: c, label: c })) },
          ]}
        />
        <DataList
          caption="Entregas de dotación"
          rows={result.items}
          rowKey={(d) => d.id}
          rowHref={(d) => `/brigade/equipment/deliveries/${d.id}`}
          empty={<EmptyState icon={Truck} title="No hay entregas" description="No hay entregas con este filtro." />}
          columns={[
            {
              key: "person",
              header: "Integrante",
              cell: (d) => (
                <span>
                  {d.person.firstName} {d.person.lastName}
                  {d.person.site && <span className="block text-xs font-normal text-subtle">{d.person.site.name}</span>}
                </span>
              ),
            },
            { key: "item", header: "Elemento", cell: (d) => `${d.category}${d.size ? ` · ${d.size}` : ""}${d.quantity > 1 ? ` ×${d.quantity}` : ""}` },
            { key: "date", header: "Entregado", hideOnMobile: true, cell: (d) => (d.deliveredOn ? `${formatDate(d.deliveredOn)}${d.deliveredBy ? ` · ${d.deliveredBy}` : ""}` : "—") },
            { key: "status", header: "Estado", cell: (d) => <Badge tone={DELIVERY_STATUS_TONES[d.status]}>{DELIVERY_STATUS_LABELS[d.status]}</Badge> },
            ...(canManage
              ? [
                  {
                    key: "action",
                    header: "",
                    hideOnMobile: true,
                    cell: (d: (typeof result.items)[number]) =>
                      d.status === "PENDING" ? (
                        <ConfirmButton
                          action={deliverNowAction.bind(null, d.id)}
                          title="Registrar entrega"
                          description={`Se registrará hoy la entrega de ${d.category}${d.size ? ` talla ${d.size}` : ""} a ${d.person.firstName} ${d.person.lastName} y se descontará del inventario.`}
                          confirmLabel="Entregar"
                          confirmVariant="primary"
                          variant="outline"
                          size="sm"
                        >
                          <CheckCheck className="h-4 w-4" aria-hidden /> Entregar
                        </ConfirmButton>
                      ) : null,
                  },
                ]
              : []),
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/brigade/equipment/deliveries" searchParams={{ q: query.q, status: query.status, category: query.category }} />
      </Card>
    </>
  );
}
