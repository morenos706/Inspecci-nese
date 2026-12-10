import { NextResponse } from "next/server";
import { requirePermission } from "@/server/auth/current-user";
import { errorResponse } from "@/server/http";
import { searchPeople } from "@/server/services/brigade.service";

export const dynamic = "force-dynamic";

/** GET /api/people/search?q=… → personas activas (selector al vincular integrantes). */
export async function GET(request: Request) {
  try {
    await requirePermission("people.read", "brigade.manage");
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 100);
    const people = await searchPeople(q);
    return NextResponse.json(
      people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`, detail: [p.jobTitle, p.site?.name].filter(Boolean).join(" · ") })),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
