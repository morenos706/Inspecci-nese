"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { zId } from "@/lib/validation/form";
import { deliverySchema, itemSchema, kitSchema, movementSchema } from "@/lib/validation/equipment";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as equipment from "@/server/services/equipment.service";

const ctxManage = async () => serviceContext(await requirePermission("equipment.manage"));

export async function saveItemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(itemSchema, formData);
    const item = await equipment.saveItem(input, ctx);
    revalidatePath("/brigade/equipment");
    return { ok: true, message: input.id ? "Elemento actualizado." : "Elemento agregado al inventario.", redirectTo: `/brigade/equipment/items/${item.id}` };
  });
}

export async function movementAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(movementSchema, formData);
    await equipment.registerMovement(input, ctx);
    revalidatePath("/brigade/equipment");
    return { ok: true, message: "Movimiento registrado." };
  });
}

export async function saveDeliveryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(deliverySchema, formData);
    await equipment.saveDelivery(input, ctx);
    revalidatePath("/brigade/equipment");
    revalidatePath(`/brigade/people/${input.personId}`);
    const back = formData.get("back") === "person" ? `/brigade/people/${input.personId}` : "/brigade/equipment/deliveries";
    return { ok: true, message: input.id ? "Entrega actualizada." : "Entrega registrada.", redirectTo: back };
  });
}

export async function deliverNowAction(deliveryId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const personId = await equipment.deliverNow(parseInput(zId, deliveryId), ctx);
    revalidatePath("/brigade/equipment");
    revalidatePath(`/brigade/people/${personId}`);
    return { ok: true, message: "Entrega registrada y descontada del inventario." };
  });
}

export async function deleteDeliveryAction(deliveryId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const personId = await equipment.deleteDelivery(parseInput(zId, deliveryId), ctx);
    revalidatePath("/brigade/equipment");
    revalidatePath(`/brigade/people/${personId}`);
    return { ok: true, message: "Entrega eliminada.", redirectTo: "/brigade/equipment/deliveries" };
  });
}

export async function generateKitAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseInput(kitSchema, {
      categories: formData.getAll("categories"),
      roles: formData.getAll("roles"),
      siteId: formData.get("siteId") || undefined,
      replacement: formData.get("replacement") ?? undefined,
      notes: formData.get("notes") || undefined,
    });
    const r = await equipment.generateKit(input, ctx);
    revalidatePath("/brigade/equipment");
    return {
      ok: true,
      message: `Se generaron ${r.created} entrega(s) pendiente(s) para ${r.people} integrante(s)${r.skipped ? `; ${r.skipped} omitida(s) porque ya tenían ese elemento` : ""}.`,
      redirectTo: "/brigade/equipment/deliveries?status=PENDING",
    };
  });
}
