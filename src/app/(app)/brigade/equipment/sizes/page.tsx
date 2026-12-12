import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { EquipmentTabs } from "@/components/equipment/equipment-tabs";
import { requirePagePermission } from "@/server/auth/current-user";
import { sizesReport } from "@/server/services/equipment.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Tallas y pedido de dotación" };

export default async function SizesPage({ searchParams }: PageProps<"/brigade/equipment/sizes">) {
  await requirePagePermission("equipment.read", "equipment.manage");
  const sp = await searchParams;
  const sites = await listSiteOptions();
  const siteId = typeof sp.siteId === "string" && sites.some((s) => s.id === sp.siteId) ? sp.siteId : undefined;
  const r = await sizesReport(siteId);

  return (
    <>
      <PageHeader title="Dotación" description={`Consolidado de tallas de ${r.brigadiers} brigadista(s) activo(s) y pedido sugerido según las entregas pendientes.`} />
      <EquipmentTabs active="/brigade/equipment/sizes" />
      <Card className="mb-6">
        <FilterBar search={false} resetHref="/brigade/equipment/sizes" selects={[{ name: "siteId", label: "Sede", value: siteId, options: sites.map((s) => ({ value: s.id, label: s.name })) }]} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="self-start">
          <CardHeader title="Pedido sugerido" description="Entregas pendientes menos existencias disponibles." />
          {r.order.length === 0 ? (
            <CardBody className="text-sm text-muted">No hay entregas pendientes.</CardBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className="sr-only">Pedido sugerido</caption>
                <thead className="bg-surface-muted text-xs uppercase text-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-left">Elemento</th>
                    <th scope="col" className="px-4 py-2 text-left">Talla</th>
                    <th scope="col" className="px-4 py-2 text-right">Pendiente</th>
                    <th scope="col" className="px-4 py-2 text-right">Existencias</th>
                    <th scope="col" className="px-4 py-2 text-right">Pedir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {r.order.map((o) => (
                    <tr key={`${o.category}-${o.size}`}>
                      <th scope="row" className="px-4 py-2 text-left font-medium">{o.category}</th>
                      <td className="px-4 py-2">{o.size}</td>
                      <td className="px-4 py-2 text-right">{o.pending}</td>
                      <td className="px-4 py-2 text-right">{o.stock}</td>
                      <td className="px-4 py-2 text-right">{o.toOrder ? <Badge tone="warning">{o.toOrder}</Badge> : "0"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.lowStock.length > 0 && (
            <CardBody className="border-t border-border text-sm">
              <p className="mb-1 font-medium text-danger">Bajo stock mínimo</p>
              <ul className="space-y-0.5">
                {r.lowStock.map((i) => (
                  <li key={i.id}>
                    <Link href={`/brigade/equipment/items/${i.id}`} className="hover:underline">
                      {i.name}
                      {i.size ? ` · ${i.size}` : ""}
                    </Link>{" "}
                    — {i.stock} de mínimo {i.minStock}
                  </li>
                ))}
              </ul>
            </CardBody>
          )}
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {r.sizes.map((s) => (
            <Card key={s.category} className="self-start">
              <CardHeader title={s.category} description={s.missing ? `${s.missing} sin talla registrada` : "Todos con talla"} />
              {s.counts.length === 0 ? (
                <CardBody className="text-sm text-muted">Sin tallas registradas.</CardBody>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {s.counts.map(([size, n]) => (
                    <li key={size} className="flex justify-between px-4 py-1.5 sm:px-6">
                      <span>{size}</span>
                      <span className="font-medium tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
