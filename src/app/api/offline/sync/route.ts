import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { describeErrors } from "@/lib/offline";
import { xmasHandoverSchema, xmasRecordSchema } from "@/lib/validation/christmas";
import { incidentSchema } from "@/lib/validation/incidents";
import { parseInput } from "@/server/actions/run-action";
import { requirePermission } from "@/server/auth/current-user";
import { AppError, AuthenticationError, AuthorizationError, ValidationError } from "@/server/errors";
import { assertSameOrigin, errorResponse } from "@/server/http";
import { serviceContext } from "@/server/services/context";
import * as xmas from "@/server/services/christmas.service";
import * as incidents from "@/server/services/incidents.service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(["xmas-record", "xmas-handover", "incident"]),
  payload: z.record(z.string(), z.unknown()),
});

/**
 * POST /api/offline/sync — recibe un registro guardado sin señal en el teléfono.
 * Es idempotente por `clientId`: un reintento devuelve el registro ya creado.
 * Respuestas: 200 creado (o ya existía), 401 sesión vencida (se conserva en la
 * cola), 422 datos no válidos, 403 / 409 no se puede registrar (se marca para revisar).
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { kind, payload } = parseInput(bodySchema, await request.json().catch(() => null));
    const data = { ...payload, offline: true };

    if (kind === "xmas-record") {
      const ctx = await serviceContext(await requirePermission("christmas.register", "christmas.manage"));
      const input = parseInput(xmasRecordSchema, data);
      const r = await xmas.createRecord(input, ctx);
      revalidatePath("/christmas");
      return NextResponse.json({ ok: true, code: r.code, duplicate: r.duplicate, link: `/christmas/records/${r.id}` });
    }
    if (kind === "xmas-handover") {
      const ctx = await serviceContext(await requirePermission("christmas.register", "christmas.manage"));
      const input = parseInput(xmasHandoverSchema, data);
      const h = await xmas.createHandover(input, ctx);
      revalidatePath("/christmas");
      return NextResponse.json({ ok: true, code: h.code, duplicate: h.duplicate, link: `/christmas/handovers/${h.id}` });
    }
    const ctx = await serviceContext(await requirePermission("incidents.create", "incidents.manage"));
    const input = parseInput(incidentSchema, { ...data, id: undefined });
    if (!input.clientId) throw new ValidationError({ clientId: ["Falta el identificador del registro"] });
    const n = await incidents.createIncident(input, ctx);
    revalidatePath("/incidents");
    return NextResponse.json({ ok: true, code: n.code, duplicate: n.duplicate, link: `/incidents/${n.id}?sign=REPORT` });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ ok: false, message: describeErrors(error.message, error.fieldErrors) }, { status: 422 });
    }
    if (error instanceof AppError && !(error instanceof AuthenticationError) && !(error instanceof AuthorizationError)) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 409 });
    }
    return errorResponse(error);
  }
}
