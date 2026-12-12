import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { fileResponse } from "@/server/reports/respond";
import { buildMinutesPdf } from "@/server/services/committee.service";

export const dynamic = "force-dynamic";

/** Acta de reunión del comité en PDF. */
export async function GET(_request: Request, { params }: RouteContext<"/api/reports/minutes/[id]">) {
  try {
    const user = await requirePermission("committee.read", "committee.manage");
    const { id } = await params;
    const { bytes, fileName } = await buildMinutesPdf(id, user);
    return fileResponse(bytes, fileName, "pdf");
  } catch (error) {
    return errorResponse(error);
  }
}
