import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { xmasQuerySchema } from "@/lib/validation/christmas";
import { fileResponse } from "@/server/reports/respond";
import { buildChristmasPdf } from "@/server/services/christmas-reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/christmas?from&to&site — informe PDF del Plan Navidad con resumen ejecutivo. */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("christmas.read", "christmas.register", "christmas.manage");
    const query = xmasQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const { bytes, fileName } = await buildChristmasPdf(query, user);
    return fileResponse(bytes, fileName, "pdf");
  } catch (error) {
    return errorResponse(error);
  }
}
