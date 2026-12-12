"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { movementAction } from "@/server/actions/equipment.actions";

export function MovementForm({ itemId, today }: { itemId: string; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { onSubmit, pending, errors } = useActionForm(movementAction, { onSuccess: () => ref.current?.reset() });
  return (
    <form ref={ref} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" noValidate aria-label="Registrar movimiento">
      <input type="hidden" name="itemId" value={itemId} />
      <FormField label="Tipo" errors={errors("type")}>
        <Select name="type" defaultValue="IN">
          <option value="IN">Ingreso (compra o devolución)</option>
          <option value="WRITE_OFF">Baja (daño o pérdida)</option>
          <option value="ADJUSTMENT">Ajuste de inventario (±)</option>
        </Select>
      </FormField>
      <FormField label="Cantidad" errors={errors("quantity")} hint="En ajustes, negativa para restar.">
        <Input name="quantity" type="number" inputMode="numeric" defaultValue={1} />
      </FormField>
      <FormField label="Fecha" errors={errors("date")}>
        <Input name="date" type="date" defaultValue={today} />
      </FormField>
      <FormField label="Observación" errors={errors("notes")}>
        <Input name="notes" maxLength={500} placeholder="Ej.: factura 123" />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" loading={pending}>
          Registrar movimiento
        </Button>
      </div>
    </form>
  );
}
