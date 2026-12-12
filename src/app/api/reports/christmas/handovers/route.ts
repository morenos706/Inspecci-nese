import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { xmasQuerySchema } from "@/lib/validation/christmas";
import { renderTablePdf } from "@/server/reports/pdf";
import { fileResponse } from "@/server/reports/respond";
import { renderTableXlsx } from "@/server/reports/xlsx";
import { buildXmasHandoversReport } from "@/server/services/christmas-reports.service";
import { reportMeta } from "@/server/services/reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/christmas/handovers?format=xlsx|pdf&… — listado con los filtros de la pantalla. */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("christmas.read", "christmas.register", "christmas.manage");
    const sp = new URL(request.url).searchParams;
    const format = sp.get("format") === "pdf" ? "pdf" : "xlsx";
    const query = xmasQuerySchema.parse(Object.fromEntries(sp));
    const [report, meta] = await Promise.all([buildXmasHandoversReport(query, user), reportMeta(user)]);
    const bytes = format === "xlsx" ? await renderTableXlsx(report, meta) : await renderTablePdf(report, meta);
    return fileResponse(bytes, report.fileName, format);
  } catch (error) {
    return errorResponse(error);
  }
}
