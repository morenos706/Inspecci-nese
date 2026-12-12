import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { handoverStroke } from "@/server/services/christmas.service";

export const dynamic = "force-dynamic";

/** GET /api/christmas/handover/{id}/stroke?who=deliver|receiver — trazo de una firma de la entrega. */
export async function GET(request: Request, { params }: RouteContext<"/api/christmas/handover/[id]/stroke">) {
  try {
    const user = await requirePermission("christmas.read", "christmas.register", "christmas.manage");
    const { id } = await params;
    const who = new URL(request.url).searchParams.get("who") === "receiver" ? "receiver" : "deliver";
    const bytes = await handoverStroke(id, who, user);
    return new Response(Buffer.from(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
