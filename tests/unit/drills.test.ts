import { describe, expect, it } from "vitest";
import { average, percent } from "@/lib/drills";
import { ROLE_PERMISSION_GRANTS, SYSTEM_ROLES } from "@/lib/permissions";

describe("indicadores de simulacros", () => {
  it("percent redondea y no divide por cero", () => {
    expect(percent(2, 3)).toBe(67);
    expect(percent(0, 0)).toBeNull();
  });
  it("average ignora valores vacíos y redondea a un decimal", () => {
    expect(average([3, null, 4.25, undefined])).toBe(3.6);
    expect(average([null])).toBeNull();
  });
});

describe("permisos agregados a roles existentes", () => {
  it("cada permiso otorgado a un rol existente también está en su definición", () => {
    for (const batch of ROLE_PERMISSION_GRANTS) {
      for (const [role, perms] of Object.entries(batch.grants)) {
        const def = SYSTEM_ROLES[role as keyof typeof SYSTEM_ROLES].permissions as readonly string[];
        for (const p of perms ?? []) expect(def, `${batch.id} → ${role}`).toContain(p);
      }
    }
  });
  it("los lotes tienen identificador único", () => {
    const ids = ROLE_PERMISSION_GRANTS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
