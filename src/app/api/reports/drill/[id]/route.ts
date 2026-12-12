import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { fileResponse } from "@/server/reports/respond";
import { buildDrillPdf } from "@/server/services/drills.service";

export const dynamic = "force-dynamic";

/** Informe PDF de un simulacro (participantes, indicadores, resultados y registro fotográfico). */
export async function GET(_request: Request, { params }: RouteContext<"/api/reports/drill/[id]">) {
  try {
    const user = await requirePermission("drills.read", "drills.manage");
    const { id } = await params;
    const { bytes, fileName } = await buildDrillPdf(id, user);
    return fileResponse(bytes, fileName, "pdf");
  } catch (error) {
    return errorResponse(error);
  }
}
