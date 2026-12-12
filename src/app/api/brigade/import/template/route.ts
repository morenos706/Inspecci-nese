import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { buildPeopleTemplate } from "@/server/services/import-people.service";

export const dynamic = "force-dynamic";

/** Plantilla Excel de carga masiva de personas e integrantes de la brigada. */
export async function GET() {
  try {
    await requirePermission("people.manage");
    const file = await buildPeopleTemplate();
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="plantilla-personas-brigada.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
