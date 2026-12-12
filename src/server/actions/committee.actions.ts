"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { zId } from "@/lib/validation/form";
import { commitmentSchema, meetingSchema } from "@/lib/validation/committee";
import { parseForm, parseInput, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as committee from "@/server/services/committee.service";

const ctxManage = async () => serviceContext(await requirePermission("committee.manage"));

export async function saveMeetingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(meetingSchema, formData);
    if (input.id) {
      await committee.updateMeeting({ ...input, id: input.id }, ctx);
      revalidatePath("/brigade/committee");
      return { ok: true, message: "Reunión actualizada.", redirectTo: `/brigade/committee/${input.id}` };
    }
    const m = await committee.createMeeting(input, ctx);
    revalidatePath("/brigade/committee");
    return { ok: true, message: "Reunión registrada. Se convocó a los integrantes activos del comité.", redirectTo: `/brigade/committee/${m.id}` };
  });
}

export async function deleteMeetingAction(meetingId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    await committee.deleteMeeting(parseInput(zId, meetingId), ctx);
    revalidatePath("/brigade/committee");
    return { ok: true, message: "Reunión eliminada.", redirectTo: "/brigade/committee" };
  });
}

export async function saveAttendanceAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const meetingId = parseInput(zId, formData.get("meetingId"));
    const ids = parseInput(z.array(zId).max(500), formData.getAll("attended"));
    const n = await committee.saveAttendance(meetingId, ids, ctx);
    revalidatePath(`/brigade/committee/${meetingId}`);
    return { ok: true, message: `Asistencia guardada: ${n} asistente(s).` };
  });
}

export async function addAttendeeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const { meetingId, personId } = parseForm(
      z.object({ meetingId: zId, personId: z.string({ error: "Selecciona una persona" }).min(1, "Selecciona una persona") }),
      formData,
    );
    const n = await committee.addAttendee(meetingId, personId, ctx);
    revalidatePath(`/brigade/committee/${meetingId}`);
    return n ? { ok: true, message: "Asistente agregado." } : { ok: false, message: "La persona ya está en la lista o está inactiva." };
  });
}

export async function removeAttendeeAction(attendeeId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const meetingId = await committee.removeAttendee(parseInput(zId, attendeeId), ctx);
    revalidatePath(`/brigade/committee/${meetingId}`);
    return { ok: true, message: "Asistente retirado." };
  });
}

export async function saveCommitmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const input = parseForm(commitmentSchema, formData);
    await committee.saveCommitment(input, ctx);
    revalidatePath("/brigade/committee");
    const back = formData.get("back") === "meeting" && input.meetingId ? `/brigade/committee/${input.meetingId}` : "/brigade/committee/commitments";
    return { ok: true, message: input.id ? "Compromiso actualizado." : "Compromiso registrado.", redirectTo: back };
  });
}

export async function deleteCommitmentAction(commitmentId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await ctxManage();
    const meetingId = await committee.deleteCommitment(parseInput(zId, commitmentId), ctx);
    revalidatePath("/brigade/committee");
    return { ok: true, message: "Compromiso eliminado.", redirectTo: meetingId ? `/brigade/committee/${meetingId}` : "/brigade/committee/commitments" };
  });
}
