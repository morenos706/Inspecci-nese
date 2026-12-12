import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { incidentsQuerySchema } from "@/lib/validation/incidents";
import { renderTablePdf } from "@/server/reports/pdf";
import { fileResponse } from "@/server/reports/respond";
import { renderTableXlsx } from "@/server/reports/xlsx";
import { buildIncidentsReport } from "@/server/services/incidents-reports.service";
import { reportMeta } from "@/server/services/reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/incidents?format=xlsx|pdf&… — listado de novedades con los filtros de la pantalla. */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("incidents.read", "incidents.create", "incidents.manage");
    const sp = new URL(request.url).searchParams;
    const format = sp.get("format") === "pdf" ? "pdf" : "xlsx";
    const query = incidentsQuerySchema.parse(Object.fromEntries(sp));
    const [report, meta] = await Promise.all([buildIncidentsReport(query, user), reportMeta(user)]);
    const bytes = format === "xlsx" ? await renderTableXlsx(report, meta) : await renderTablePdf(report, meta);
    return fileResponse(bytes, report.fileName, format);
  } catch (error) {
    return errorResponse(error);
  }
}
