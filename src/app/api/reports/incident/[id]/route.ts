import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { fileResponse } from "@/server/reports/respond";
import { buildIncidentPdf } from "@/server/services/incidents-reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/incident/{id} — constancia PDF de la novedad con sus firmas. */
export async function GET(_request: Request, { params }: RouteContext<"/api/reports/incident/[id]">) {
  try {
    const user = await requirePermission("incidents.read", "incidents.create", "incidents.manage");
    const { id } = await params;
    const { bytes, fileName } = await buildIncidentPdf(id, user);
    return fileResponse(bytes, fileName, "pdf");
  } catch (error) {
    return errorResponse(error);
  }
}
