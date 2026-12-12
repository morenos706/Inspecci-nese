import { NextResponse } from "next/server";
import { requirePermission } from "@/server/auth/current-user";
import { DomainError } from "@/server/errors";
import { assertSameOrigin, errorResponse } from "@/server/http";
import { serviceContext } from "@/server/services/context";
import { analyzePeopleImport, applyPeopleImport } from "@/server/services/import-people.service";
import { MAX_IMPORT_BYTES } from "@/server/services/import.service";

export const dynamic = "force-dynamic";

/**
 * Carga masiva de personas e integrantes de la brigada (multipart: file + mode).
 *  - mode=preview: valida y devuelve el resultado por fila, sin guardar.
 *  - mode=apply:   vuelve a validar y guarda todo en una transacción.
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission("people.manage");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new DomainError("Adjunta el archivo Excel.");
    if (file.size > MAX_IMPORT_BYTES) throw new DomainError("El archivo supera 5 MB.");
    const buffer = await file.arrayBuffer();
    const ctx = await serviceContext(user);
    if (form.get("mode") === "apply") {
      const summary = await applyPeopleImport(buffer, ctx);
      return NextResponse.json({ ok: true, summary });
    }
    const { preview } = await analyzePeopleImport(buffer, ctx);
    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    return errorResponse(error);
  }
}
