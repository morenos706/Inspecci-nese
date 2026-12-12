"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { saveCategoryAction } from "@/server/actions/incidents.actions";

/** Alta o edición en línea de un tipo de novedad. */
export function CategoryForm({ category }: { category?: { id: string; name: string; description: string | null; active: boolean } }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { onSubmit, pending, errors } = useActionForm(saveCategoryAction, { onSuccess: () => !category && formRef.current?.reset() });
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto_auto] sm:items-end">
      {category && <input type="hidden" name="id" value={category.id} />}
      <FormField label="Nombre" errors={errors("name")} required>
        <Input name="name" defaultValue={category?.name} maxLength={100} />
      </FormField>
      <FormField label="Descripción" errors={errors("description")}>
        <Input name="description" defaultValue={category?.description ?? ""} maxLength={255} />
      </FormField>
      <div className="pb-2">
        <Checkbox name="active" defaultChecked={category?.active ?? true} label="Activo" />
      </div>
      <Button type="submit" variant={category ? "outline" : "primary"} loading={pending}>
        {category ? "Guardar" : "Agregar"}
      </Button>
    </form>
  );
}
