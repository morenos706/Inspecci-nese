import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { renderTablePdf } from "@/server/reports/pdf";
import { fileResponse } from "@/server/reports/respond";
import { renderTableXlsx } from "@/server/reports/xlsx";
import { buildPersonCv } from "@/server/services/brigade-reports.service";
import { reportMeta } from "@/server/services/reports.service";

export const dynamic = "force-dynamic";

/** GET /api/reports/person/{id}?format=pdf|xlsx — hoja de vida de la persona. */
export async function GET(request: Request, { params }: RouteContext<"/api/reports/person/[id]">) {
  try {
    const user = await requirePermission("people.read", "people.manage");
    const { id } = await params;
    const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";
    const [report, meta] = await Promise.all([buildPersonCv(id, user), reportMeta(user)]);
    const bytes = format === "xlsx" ? await renderTableXlsx(report, meta) : await renderTablePdf(report, meta);
    return fileResponse(bytes, report.fileName, format);
  } catch (error) {
    return errorResponse(error);
  }
}
