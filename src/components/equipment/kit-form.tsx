"use client";

import { PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { BRIGADE_ROLE_INFO, BRIGADE_ROLES } from "@/lib/brigade";
import { EQUIPMENT_CATEGORIES } from "@/lib/equipment";
import { generateKitAction } from "@/server/actions/equipment.actions";

const DEFAULT_KIT = ["Camiseta", "Pantalón", "Botas", "Chaleco", "Casco"];

/** Genera entregas pendientes del kit para un grupo, con la talla de cada hoja de vida. */
export function KitForm({ sites }: { sites: { id: string; name: string }[] }) {
  const { onSubmit, pending, errors } = useActionForm(generateKitAction);
  return (
    <form onSubmit={onSubmit} className="space-y-3" aria-label="Generar pendientes del kit">
      <fieldset>
        <legend className="text-sm font-medium">Elementos del kit</legend>
        <div className="mt-1 grid grid-cols-2 gap-x-2 sm:grid-cols-4 lg:grid-cols-7">
          {EQUIPMENT_CATEGORIES.map((c) => (
            <Checkbox key={c} name="categories" value={c} defaultChecked={DEFAULT_KIT.includes(c)} label={c} />
          ))}
        </div>
        {errors("categories") && <p className="text-sm text-danger">{errors("categories")![0]}</p>}
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Para</legend>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {BRIGADE_ROLES.map((r) => (
            <Checkbox key={r} name="roles" value={r} defaultChecked={r === "BRIGADIER"} label={BRIGADE_ROLE_INFO[r].plural} />
          ))}
          <Select name="siteId" defaultValue="" aria-label="Sede" className="w-auto">
            <option value="">Todas las sedes</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        {errors("roles") && <p className="text-sm text-danger">{errors("roles")![0]}</p>}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Checkbox name="replacement" label="Reposición" description="Incluye a quien ya recibió el elemento." />
        <Button type="submit" variant="outline" loading={pending}>
          <PackagePlus className="h-4 w-4" aria-hidden /> Generar pendientes
        </Button>
      </div>
    </form>
  );
}
