import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ItemForm } from "@/components/equipment/item-form";
import { MovementForm } from "@/components/equipment/movement-form";
import { MOVEMENT_TYPE_LABELS } from "@/lib/equipment";
import { env } from "@/lib/env";
import { formatDate, formatQuantity, todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getItem } from "@/server/services/equipment.service";

export const metadata = { title: "Elemento de dotación" };

export default async function ItemPage({ params }: PageProps<"/brigade/equipment/items/[id]">) {
  const user = await requirePagePermission("equipment.read", "equipment.manage");
  const { id } = await params;
  const item = await orNotFound(getItem(id));
  const canManage = user.permissions.has("equipment.manage");
  const low = item.minStock > 0 && item.stock <= item.minStock;

  return (
    <>
      <PageHeader
        title={`${item.name}${item.size ? ` · ${item.size}` : ""}`}
        description={`${item.category} · Existencias: ${formatQuantity(item.stock)} (${item.unit.toLowerCase()})`}
        back={{ href: "/brigade/equipment", label: "Dotación" }}
        actions={low ? <Badge tone="danger">Bajo stock mínimo ({item.minStock})</Badge> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          {canManage ? (
            <ItemForm item={item} />
          ) : (
            <Card>
              <CardHeader title="Elemento" />
              <CardBody className="space-y-1 text-sm">
                <p>Existencias: {formatQuantity(item.stock)}</p>
                <p>Stock mínimo: {item.minStock || "—"}</p>
                <p>Ubicación: {item.location ?? "—"}</p>
                <p>Proveedor: {item.supplier ?? "—"}</p>
                {item.notes && <p className="whitespace-pre-line">{item.notes}</p>}
              </CardBody>
            </Card>
          )}
        </div>
        <div className="space-y-6 lg:col-span-2">
          {canManage && (
            <Card>
              <CardHeader title="Registrar movimiento" description="Las entregas a integrantes se descuentan solas." />
              <CardBody>
                <MovementForm itemId={item.id} today={todayISO(new Date(), env.APP_TIMEZONE)} />
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Kárdex" description="Últimos 100 movimientos." />
            {item.movements.length === 0 ? (
              <CardBody className="text-sm text-muted">Sin movimientos.</CardBody>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {item.movements.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-2 px-4 py-2.5 sm:px-6">
                    <div className="min-w-0">
                      <span className="font-medium">{MOVEMENT_TYPE_LABELS[m.type]}</span>
                      <span className="block text-xs text-subtle">
                        {[
                          formatDate(m.date),
                          m.delivery?.person ? (
                            <Link key="p" href={`/brigade/people/${m.delivery.person.id}`} className="hover:underline">
                              {m.delivery.person.firstName} {m.delivery.person.lastName}
                            </Link>
                          ) : null,
                          m.notes,
                          m.createdBy?.name,
                        ]
                          .filter(Boolean)
                          .map((x, i) => (
                            <span key={i}>
                              {i > 0 && " · "}
                              {x}
                            </span>
                          ))}
                      </span>
                    </div>
                    <span className={`font-medium tabular-nums ${m.quantity < 0 ? "text-danger" : "text-success"}`}>
                      {m.quantity > 0 ? "+" : ""}
                      {formatQuantity(m.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
