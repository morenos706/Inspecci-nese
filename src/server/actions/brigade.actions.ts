"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { memberSchema } from "@/lib/validation/brigade";
import { parseForm, runAction } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { serviceContext } from "@/server/services/context";
import * as brigade from "@/server/services/brigade.service";

export async function saveMemberAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await serviceContext(await requirePermission("brigade.manage"));
    const input = parseForm(memberSchema, formData);
    const info = BRIGADE_ROLE_INFO[input.role];
    if (input.id) {
      await brigade.updateMember({ ...input, id: input.id }, ctx);
      revalidatePath(`/brigade/members/${info.slug}`);
      return { ok: true, message: "Integrante actualizado.", redirectTo: `/brigade/people/${input.personId}` };
    }
    const member = await brigade.createMember(input, ctx);
    revalidatePath(`/brigade/members/${info.slug}`);
    return { ok: true, message: `${info.label} registrado con el código ${member.code}.`, redirectTo: `/brigade/people/${input.personId}` };
  });
}
