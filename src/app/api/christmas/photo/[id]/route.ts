import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { recordPhoto } from "@/server/services/christmas.service";

export const dynamic = "force-dynamic";

/** GET /api/christmas/photo/{id} — foto de una captura. */
export async function GET(_request: Request, { params }: RouteContext<"/api/christmas/photo/[id]">) {
  try {
    const user = await requirePermission("christmas.read", "christmas.register", "christmas.manage");
    const { id } = await params;
    const { bytes, mimeType } = await recordPhoto(id, user);
    return new Response(Buffer.from(bytes), {
      headers: { "Content-Type": mimeType, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
