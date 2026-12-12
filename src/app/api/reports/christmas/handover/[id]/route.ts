import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { fileResponse } from "@/server/reports/respond";
import { buildHandoverPdf } from "@/server/services/christmas-reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/christmas/handover/{id} — constancia PDF de una entrega de turno. */
export async function GET(_request: Request, { params }: RouteContext<"/api/reports/christmas/handover/[id]">) {
  try {
    const user = await requirePermission("christmas.read", "christmas.register", "christmas.manage");
    const { id } = await params;
    const { bytes, fileName } = await buildHandoverPdf(id, user);
    return fileResponse(bytes, fileName, "pdf");
  } catch (error) {
    return errorResponse(error);
  }
}
