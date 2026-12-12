"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BrigadeRole } from "@/generated/prisma/enums";
import type { ActionState } from "@/lib/action-state";
import { zId } from "@/lib/validation/form";
import { drillParticipantSchema, drillSchema } from "@/lib/validation/drills";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as drills from "@/server/services/drills.service";

const ctxManage = async () => serviceContext(await requirePermission("drills.manage"));
const tri = (v: string | undefined) => (v === "yes" ? true : v === "no" ? false : null);

export async function saveDrillAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(drillSchema, formData);
    if (input.id) {
      await drills.updateDrill({ ...input, id: input.id }, ctx);
      revalidatePath("/brigade/drills");
      return { ok: true, message: "Simulacro actualizado.", redirectTo: `/brigade/drills/${input.id}` };
    }
    const d = await drills.createDrill(input, ctx);
    revalidatePath("/brigade/drills");
    return { ok: true, message: "Simulacro programado. Ahora convoca a los participantes.", redirectTo: `/brigade/drills/${d.id}` };
  });
}

export async function inviteDrillAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const { drillId, personId, role } = parseForm(
      z.object({
        drillId: zId,
        personId: z.string({ error: "Selecciona una persona" }).min(1, "Selecciona una persona"),
        role: z.string().trim().max(60).optional(),
      }),
      formData,
    );
    const n = await drills.addParticipants(drillId, [personId], ctx, role || null);
    revalidatePath(`/brigade/drills/${drillId}`);
    return n ? { ok: true, message: "Participante convocado." } : { ok: false, message: "La persona ya estaba convocada o está inactiva." };
  });
}

export async function inviteGroupsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const drillId = parseInput(zId, formData.get("drillId"));
    const roles = parseInput(z.array(z.enum(BrigadeRole)).max(3), formData.getAll("roles"));
    const n = await drills.inviteMembers(drillId, roles, ctx);
    revalidatePath(`/brigade/drills/${drillId}`);
    return { ok: true, message: n ? `${n} persona(s) convocada(s).` : "No hay más integrantes activos por convocar en esos grupos." };
  });
}

export async function updateDrillParticipantAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(drillParticipantSchema, formData);
    await drills.updateParticipant(
      {
        participantId: input.participantId,
        role: input.role ?? null,
        attended: tri(input.attended),
        performance: input.performance ?? null,
        notes: input.notes ?? null,
      },
      ctx,
    );
    revalidatePath("/brigade/drills");
    return { ok: true, message: "Participación guardada." };
  });
}

export async function removeDrillParticipantAction(participantId: string, drillId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    await drills.removeParticipant(parseInput(zId, participantId), ctx);
    revalidatePath(`/brigade/drills/${drillId}`);
    return { ok: true, message: "Participante retirado de la convocatoria." };
  });
}

export async function closeDrillAction(drillId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const r = await drills.closeDrill(parseInput(zId, drillId), ctx);
    revalidatePath(`/brigade/drills/${drillId}`);
    return {
      ok: true,
      message: r.total ? `Simulacro cerrado: asistieron ${r.attended} de ${r.total}. Completa los resultados y genera el informe.` : "Simulacro cerrado. Completa los resultados y genera el informe.",
    };
  });
}
