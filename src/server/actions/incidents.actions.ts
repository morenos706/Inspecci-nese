"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { zId } from "@/lib/validation/form";
import { categorySchema, incidentSchema, signatureSchema, voidSchema } from "@/lib/validation/incidents";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as incidents from "@/server/services/incidents.service";

const ctxFor = async (...anyOf: Parameters<typeof requirePermission>) => serviceContext(await requirePermission(...anyOf));

export async function saveIncidentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("incidents.create", "incidents.manage");
    const input = parseForm(incidentSchema, formData);
    if (input.id) {
      const { code } = await incidents.updateIncident({ ...input, id: input.id }, ctx);
      revalidatePath("/incidents");
      return { ok: true, message: `Novedad ${code} actualizada.`, redirectTo: `/incidents/${input.id}` };
    }
    const created = await incidents.createIncident(input, ctx);
    revalidatePath("/incidents");
    return { ok: true, message: `Novedad ${created.code} registrada. Ahora firma el reporte.`, redirectTo: `/incidents/${created.id}?sign=REPORT` };
  });
}

export async function voidIncidentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("incidents.manage");
    const { id, reason } = parseForm(voidSchema, formData);
    const { code } = await incidents.voidIncident(id, reason, ctx);
    revalidatePath("/incidents");
    revalidatePath(`/incidents/${id}`);
    return { ok: true, message: `Novedad ${code} anulada.` };
  });
}

export async function restoreIncidentAction(id: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("incidents.manage");
    const { code } = await incidents.restoreIncident(parseInput(zId, id), ctx);
    revalidatePath("/incidents");
    revalidatePath(`/incidents/${id}`);
    return { ok: true, message: `Novedad ${code} restaurada.` };
  });
}

export async function signIncidentAction(input: unknown): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("incidents.create", "incidents.manage");
    const data = parseInput(signatureSchema, input);
    const { title, code } = await incidents.signIncident(data, ctx);
    revalidatePath(`/incidents/${data.incidentId}`);
    revalidatePath("/incidents");
    return { ok: true, message: `Firma de ${title.toLowerCase()} registrada. Código de verificación ${code}.` };
  });
}

export async function saveCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("incidents.manage");
    const input = parseForm(categorySchema, formData);
    await incidents.saveCategory(input, ctx);
    revalidatePath("/incidents/categories");
    return { ok: true, message: input.id ? "Tipo de novedad actualizado." : "Tipo de novedad creado." };
  });
}
