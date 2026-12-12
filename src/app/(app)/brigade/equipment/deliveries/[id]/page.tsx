import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { DeliveryForm } from "@/components/equipment/delivery-form";
import { DELIVERY_STATUS_LABELS, DELIVERY_STATUS_TONES } from "@/lib/equipment";
import { formatDate } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { deleteDeliveryAction } from "@/server/actions/equipment.actions";
import { orNotFound } from "@/server/page-helpers";
import { deliveredOnISO, getDelivery, itemOptions, suggestedSizes } from "@/server/services/equipment.service";

export const metadata = { title: "Entrega de dotación" };

export default async function DeliveryPage({ params }: PageProps<"/brigade/equipment/deliveries/[id]">) {
  const user = await requirePagePermission("equipment.read", "equipment.manage");
  const { id } = await params;
  const d = await orNotFound(getDelivery(id));
  const canManage = user.permissions.has("equipment.manage");
  const name = `${d.person.firstName} ${d.person.lastName}`;
  const header = (
    <PageHeader
      title={`${d.category}${d.size ? ` · ${d.size}` : ""}`}
      description={name}
      back={{ href: "/brigade/equipment/deliveries", label: "Entregas" }}
      actions={
        canManage && (
          <ConfirmButton
            action={deleteDeliveryAction.bind(null, d.id)}
            title="Eliminar entrega"
            description={d.status === "DELIVERED" ? "La entrega se eliminará y las unidades volverán al inventario." : "La entrega se eliminará definitivamente."}
            confirmLabel="Eliminar"
            variant="ghost"
            ariaLabel="Eliminar entrega"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Eliminar
          </ConfirmButton>
        )
      }
    />
  );
  if (!canManage) {
    return (
      <>
        {header}
        <Card>
          <CardHeader title="Entrega" />
          <CardBody className="space-y-1 text-sm">
            <p>
              <Badge tone={DELIVERY_STATUS_TONES[d.status]}>{DELIVERY_STATUS_LABELS[d.status]}</Badge>
            </p>
            <p>
              Integrante:{" "}
              <Link href={`/brigade/people/${d.person.id}`} className="hover:underline">
                {name}
              </Link>
            </p>
            <p>Cantidad: {d.quantity}</p>
            {d.deliveredOn && (
              <p>
                Entregado el {formatDate(d.deliveredOn)}
                {d.deliveredBy ? ` por ${d.deliveredBy}` : ""}
              </p>
            )}
            {d.notes && <p className="whitespace-pre-line">{d.notes}</p>}
          </CardBody>
        </Card>
      </>
    );
  }
  const [items, sizes] = await Promise.all([itemOptions(), suggestedSizes(d.personId)]);
  return (
    <>
      {header}
      <DeliveryForm
        delivery={{ ...d, deliveredOn: deliveredOnISO(d.deliveredOn) }}
        person={{ id: d.person.id, name }}
        sizes={sizes}
        items={items}
        back="/brigade/equipment/deliveries"
      />
    </>
  );
}
