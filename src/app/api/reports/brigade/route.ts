import { z } from "zod";
import { BrigadeRole } from "@/generated/prisma/enums";
import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { renderTablePdf } from "@/server/reports/pdf";
import { fileResponse } from "@/server/reports/respond";
import { renderTableXlsx } from "@/server/reports/xlsx";
import { buildBrigadeRoster } from "@/server/services/brigade-reports.service";
import { reportMeta } from "@/server/services/reports.service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  format: z.enum(["pdf", "xlsx"]).catch("xlsx").default("xlsx"),
  role: z.enum(BrigadeRole).optional().catch(undefined),
  all: z.literal("1").optional().catch(undefined),
});

/** GET /api/reports/brigade?format=xlsx|pdf&role=BRIGADIER&all=1 — consolidado de la brigada. */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("brigade.read", "brigade.manage");
    const q = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const [report, meta] = await Promise.all([buildBrigadeRoster(user, q.role, q.all === "1"), reportMeta(user)]);
    const bytes = q.format === "xlsx" ? await renderTableXlsx(report, meta) : await renderTablePdf(report, meta);
    return fileResponse(bytes, report.fileName, q.format);
  } catch (error) {
    return errorResponse(error);
  }
}
