"use client";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { saveItemAction } from "@/server/actions/equipment.actions";

export interface ItemFormValues {
  id: string;
  category: string;
  name: string;
  size: string | null;
  stock: number;
  minStock: number;
  unit: string;
  location: string | null;
  supplier: string | null;
  notes: string | null;
  active: boolean;
}

export function ItemForm({ item }: { item?: ItemFormValues }) {
  const { onSubmit, pending, errors } = useActionForm(saveItemAction);
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Card>
        <CardHeader title="Elemento de dotación" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Categoría" errors={errors("category")} required>
            <Select name="category" defaultValue={item?.category ?? ""}>
              <option value="">—</option>
              {EQUIPMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Descripción" errors={errors("name")} required>
            <Input name="name" defaultValue={item?.name} maxLength={150} placeholder="Ej.: Camisa brigada manga larga" />
          </FormField>
          <FormField label="Talla / referencia" errors={errors("size")} hint="Un elemento por talla: así las entregas descuentan del correcto.">
            <Input name="size" defaultValue={item?.size ?? ""} maxLength={40} />
          </FormField>
          {item ? (
            <FormField label="Existencias" hint="Cambian con ingresos, entregas, ajustes y bajas.">
              <Input value={item.stock} disabled readOnly />
            </FormField>
          ) : (
            <FormField label="Existencia inicial" errors={errors("stock")}>
              <Input name="stock" type="number" min={0} inputMode="numeric" defaultValue={0} />
            </FormField>
          )}
          <FormField label="Stock mínimo" errors={errors("minStock")} hint="Se alerta cuando las existencias llegan a este valor.">
            <Input name="minStock" type="number" min={0} inputMode="numeric" defaultValue={item?.minStock ?? 0} />
          </FormField>
          <FormField label="Unidad" errors={errors("unit")}>
            <Input name="unit" defaultValue={item?.unit ?? "Unidad"} maxLength={30} />
          </FormField>
          <FormField label="Ubicación / bodega" errors={errors("location")}>
            <Input name="location" defaultValue={item?.location ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Proveedor" errors={errors("supplier")}>
            <Input name="supplier" defaultValue={item?.supplier ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Observaciones" errors={errors("notes")} className="sm:col-span-2">
            <Textarea name="notes" defaultValue={item?.notes ?? ""} maxLength={2000} rows={2} />
          </FormField>
          {item && (
            <div className="sm:col-span-2">
              <Checkbox name="active" defaultChecked={item.active} label="Activo" description="Los inactivos no se usan en entregas nuevas." />
            </div>
          )}
          {!item && <input type="hidden" name="active" value="true" />}
        </CardBody>
      </Card>
      <FormActions cancelHref={item ? `/brigade/equipment/items/${item.id}` : "/brigade/equipment"}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {item ? "Guardar cambios" : "Agregar al inventario"}
        </Button>
      </FormActions>
    </form>
  );
}
