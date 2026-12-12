"use client";

import { useState } from "react";
import type { EquipmentDeliveryStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { DELIVERY_STATUS_LABELS, EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { saveDeliveryAction } from "@/server/actions/equipment.actions";

export interface DeliveryFormValues {
  id: string;
  category: string;
  size: string | null;
  quantity: number;
  itemId: string | null;
  status: EquipmentDeliveryStatus;
  deliveredOn: string | null;
  deliveredBy: string | null;
  notes: string | null;
}

export function DeliveryForm({
  delivery,
  person,
  sizes,
  items,
  back,
  returnToPerson = false,
}: {
  delivery?: DeliveryFormValues;
  person?: { id: string; name: string };
  /** Tallas de la hoja de vida de la persona, por categoría. */
  sizes?: Record<string, string | null>;
  items: { id: string; category: string; name: string; size: string | null; stock: number }[];
  back: string;
  returnToPerson?: boolean;
}) {
  const { onSubmit, pending, errors } = useActionForm(saveDeliveryAction);
  const [category, setCategory] = useState(delivery?.category ?? "");
  const [size, setSize] = useState(delivery?.size ?? "");
  const [status, setStatus] = useState<EquipmentDeliveryStatus>(delivery?.status ?? "DELIVERED");
  const options = items.filter((i) => i.category === category);

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {delivery && <input type="hidden" name="id" value={delivery.id} />}
      {returnToPerson && <input type="hidden" name="back" value="person" />}
      <Card>
        <CardHeader title="Entrega de dotación" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Integrante" errors={errors("personId")} required className="sm:col-span-2">
            {delivery || person ? (
              <>
                <input type="hidden" name="personId" value={person!.id} />
                <Input value={person!.name} disabled readOnly />
              </>
            ) : (
              <PersonPicker name="personId" invalid={Boolean(errors("personId"))} />
            )}
          </FormField>
          <FormField label="Elemento" errors={errors("category")} required>
            <Select
              name="category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                const suggested = sizes?.[e.target.value];
                if (suggested && !size) setSize(suggested);
              }}
            >
              <option value="">—</option>
              {EQUIPMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Talla" errors={errors("size")} hint={sizes && category && sizes[category] ? `Talla en la hoja de vida: ${sizes[category]}` : undefined}>
            <Input name="size" value={size} onChange={(e) => setSize(e.target.value)} maxLength={40} />
          </FormField>
          <FormField label="Cantidad" errors={errors("quantity")} required>
            <Input name="quantity" type="number" min={1} inputMode="numeric" defaultValue={delivery?.quantity ?? 1} />
          </FormField>
          <FormField label="Elemento del inventario" errors={errors("itemId")} hint="Automático: el de la misma categoría y talla.">
            <Select name="itemId" defaultValue={delivery?.itemId ?? ""} key={category}>
              <option value="">Automático</option>
              {options.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                  {i.size ? ` · ${i.size}` : ""} ({i.stock} disp.)
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Estado" errors={errors("status")}>
            <Select name="status" value={status} onChange={(e) => setStatus(e.target.value as EquipmentDeliveryStatus)}>
              {(Object.keys(DELIVERY_STATUS_LABELS) as EquipmentDeliveryStatus[]).map((s) => (
                <option key={s} value={s}>
                  {DELIVERY_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          {status === "DELIVERED" && (
            <>
              <FormField label="Fecha de entrega" errors={errors("deliveredOn")} hint="Vacía = hoy.">
                <Input name="deliveredOn" type="date" defaultValue={delivery?.deliveredOn ?? ""} />
              </FormField>
              <FormField label="Entregado por" errors={errors("deliveredBy")} hint="Vacío = tu nombre.">
                <Input name="deliveredBy" defaultValue={delivery?.deliveredBy ?? ""} maxLength={120} />
              </FormField>
            </>
          )}
          <FormField label="Observaciones" errors={errors("notes")} className="sm:col-span-2">
            <Textarea name="notes" defaultValue={delivery?.notes ?? ""} maxLength={1000} rows={2} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={back}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {delivery ? "Guardar cambios" : "Registrar entrega"}
        </Button>
      </FormActions>
    </form>
  );
}
