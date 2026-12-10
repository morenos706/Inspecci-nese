"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { personSchema } from "@/lib/validation/people";
import { parseForm, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as peopleService from "@/server/services/people.service";

export async function savePersonAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await serviceContext(await requirePermission("people.manage"));
    // Sin permiso de datos sensibles el documento no se muestra en el formulario: se conserva el guardado.
    const id = formData.get("id");
    if (typeof id === "string" && id && !peopleService.canSeeSensitive(ctx.user)) {
      formData.set("documentNumber", (await peopleService.getPerson(id)).documentNumber);
    }
    const input = parseForm(personSchema, formData);
    if (input.id) {
      await peopleService.updatePerson({ ...input, id: input.id }, ctx);
      revalidatePath("/brigade/people");
      return { ok: true, message: "Persona actualizada.", redirectTo: `/brigade/people/${input.id}` };
    }
    const person = await peopleService.createPerson(input, ctx);
    revalidatePath("/brigade/people");
    return { ok: true, message: "Persona registrada.", redirectTo: `/brigade/people/${person.id}` };
  });
}
