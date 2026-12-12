"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { xmasHandoverSchema, xmasRecordSchema, xmasVoidSchema } from "@/lib/validation/christmas";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as xmas from "@/server/services/christmas.service";

const ctxFor = async (...anyOf: Parameters<typeof requirePermission>) => serviceContext(await requirePermission(...anyOf));

export async function saveXmasRecordAction(input: unknown): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("christmas.register", "christmas.manage");
    const data = parseInput(xmasRecordSchema, input);
    const { code, duplicate } = await xmas.createRecord(data, ctx);
    revalidatePath("/christmas");
    return {
      ok: true,
      message: duplicate ? `${code} ya estaba registrado.` : `${data.kind === "CAPTURE" ? "Captura" : "Avistamiento"} ${code} registrado.`,
    };
  });
}

export async function saveXmasHandoverAction(input: unknown): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("christmas.register", "christmas.manage");
    const data = parseInput(xmasHandoverSchema, input);
    const { id, code, duplicate } = await xmas.createHandover(data, ctx);
    revalidatePath("/christmas");
    return {
      ok: true,
      message: duplicate ? `La entrega ${code} ya estaba registrada.` : `Entrega de turno ${code} registrada.`,
      redirectTo: `/christmas/handovers/${id}`,
    };
  });
}

export async function voidXmasRecordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("christmas.manage");
    const { id, reason } = parseForm(xmasVoidSchema, formData);
    const { code } = await xmas.voidRecord(id, reason, ctx);
    revalidatePath("/christmas");
    revalidatePath(`/christmas/records/${id}`);
    return { ok: true, message: `${code} anulado.` };
  });
}

export async function voidXmasHandoverAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxFor("christmas.manage");
    const { id, reason } = parseForm(xmasVoidSchema, formData);
    const { code } = await xmas.voidHandover(id, reason, ctx);
    revalidatePath("/christmas");
    revalidatePath(`/christmas/handovers/${id}`);
    return { ok: true, message: `Entrega ${code} anulada. Sus registros vuelven a quedar pendientes de entregar.` };
  });
}
