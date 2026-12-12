import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { signatureImage } from "@/server/services/incidents.service";

export const dynamic = "force-dynamic";

/** GET /api/incidents/signature/{id} — imagen PNG del trazo de una firma. */
export async function GET(_request: Request, { params }: RouteContext<"/api/incidents/signature/[id]">) {
  try {
    const user = await requirePermission("incidents.read", "incidents.create", "incidents.manage");
    const { id } = await params;
    const bytes = await signatureImage(id, user);
    return new Response(Buffer.from(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
