"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { zId } from "@/lib/validation/form";
import { participantSchema, recordSchema, sessionSchema } from "@/lib/validation/training";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as training from "@/server/services/training.service";

const ctxManage = async () => serviceContext(await requirePermission("training.manage"));
const tri = (v: string | undefined) => (v === "yes" ? true : v === "no" ? false : v === "" ? null : undefined);

export async function saveSessionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(sessionSchema, formData);
    if (input.id) {
      await training.updateSession({ ...input, id: input.id }, ctx);
      revalidatePath("/brigade/training");
      return { ok: true, message: "Capacitación actualizada.", redirectTo: `/brigade/training/${input.id}` };
    }
    const s = await training.createSession(input, ctx);
    revalidatePath("/brigade/training");
    return { ok: true, message: "Capacitación programada. Ahora convoca a los participantes.", redirectTo: `/brigade/training/${s.id}` };
  });
}

export async function inviteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const { sessionId, personId } = parseForm(z.object({ sessionId: zId, personId: z.string({ error: "Selecciona una persona" }).min(1, "Selecciona una persona") }), formData);
    const n = await training.addParticipants(sessionId, [personId], ctx);
    revalidatePath(`/brigade/training/${sessionId}`);
    return n ? { ok: true, message: "Participante convocado." } : { ok: false, message: "La persona ya estaba convocada o está inactiva." };
  });
}

export async function inviteMissingAction(sessionId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const n = await training.inviteMissing(parseInput(zId, sessionId), ctx);
    revalidatePath(`/brigade/training/${sessionId}`);
    return { ok: true, message: n ? `${n} persona(s) con formación pendiente convocada(s).` : "No hay personas pendientes por convocar para esta capacitación." };
  });
}

export async function updateParticipantAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(participantSchema, formData);
    await training.updateParticipant(
      { participantId: input.participantId, attended: tri(input.attended ?? ""), approved: tri(input.approved ?? ""), grade: input.grade ?? null },
      ctx,
    );
    revalidatePath("/brigade/training");
    return { ok: true, message: "Asistencia guardada." };
  });
}

export async function removeParticipantAction(participantId: string, sessionId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    await training.removeParticipant(parseInput(zId, participantId), ctx);
    revalidatePath(`/brigade/training/${sessionId}`);
    return { ok: true, message: "Participante retirado de la convocatoria." };
  });
}

export async function closeSessionAction(sessionId: string, force: boolean): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const r = await training.closeSession(parseInput(zId, sessionId), force, ctx);
    if (r.needsConfirmation) {
      return { ok: false, message: `Hay ${r.withoutAttendance} participante(s) sin asistencia registrada. Regístrala o confirma el cierre: quedarán como no asistentes.` };
    }
    revalidatePath(`/brigade/training/${sessionId}`);
    return { ok: true, message: `Capacitación cerrada. Se generaron ${r.created} registro(s) de formación.` };
  });
}

export async function saveRecordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(recordSchema, formData);
    await training.saveRecord(input, ctx);
    revalidatePath(`/brigade/people/${input.personId}`);
    return { ok: true, message: input.id ? "Registro de formación actualizado." : "Formación registrada.", redirectTo: `/brigade/people/${input.personId}` };
  });
}

export async function deleteRecordAction(recordId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const personId = await training.deleteRecord(parseInput(zId, recordId), ctx);
    revalidatePath(`/brigade/people/${personId}`);
    return { ok: true, message: "Registro de formación eliminado.", redirectTo: `/brigade/people/${personId}` };
  });
}

export async function saveMandatoryCoursesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const { courses } = parseForm(z.object({ courses: z.string().max(5000).optional() }), formData);
    const list = (courses ?? "").split("\n").map((c) => c.trim()).filter(Boolean);
    if (list.some((c) => c.length > 150)) return { ok: false, message: "Cada curso admite máximo 150 caracteres." };
    await training.setMandatoryCourses(list, ctx);
    revalidatePath("/brigade/training");
    return { ok: true, message: `Cursos obligatorios guardados (${list.length}). Se recalculó el estado de capacitación de todos.` };
  });
}
