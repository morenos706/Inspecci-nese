import { describe, expect, it } from "vitest";
import { ageOn, nextMemberCode, roleFromSlug } from "@/lib/brigade";
import { memberSchema, membersQuerySchema } from "@/lib/validation/brigade";

describe("códigos de integrantes", () => {
  it("siguiente consecutivo del rol", () => {
    expect(nextMemberCode("BRG", [])).toBe("BRG-001");
    expect(nextMemberCode("BRG", ["BRG-001", "BRG-014", "CEV-200", null, "BRG-X"])).toBe("BRG-015");
  });
  it("slug → rol", () => {
    expect(roleFromSlug("coordinadores")).toBe("EVAC_COORDINATOR");
    expect(roleFromSlug("comite")).toBe("COMMITTEE");
    expect(roleFromSlug("otro")).toBe("BRIGADIER");
  });
});

describe("edad", () => {
  const b = new Date("1990-05-20T12:00:00Z");
  it("cumplida a la fecha", () => {
    expect(ageOn(b, "2026-05-19")).toBe(35);
    expect(ageOn(b, "2026-05-20")).toBe(36);
    expect(ageOn(null, "2026-05-20")).toBeNull();
  });
});

describe("integrante", () => {
  const base = { personId: "p1", role: "BRIGADIER" };
  it("activo por defecto", () => {
    expect(memberSchema.parse(base).status).toBe("ACTIVE");
  });
  it("comité exige rol; inactivo exige motivo", () => {
    expect(memberSchema.safeParse({ ...base, role: "COMMITTEE" }).success).toBe(false);
    expect(memberSchema.safeParse({ ...base, role: "COMMITTEE", committeeRole: "Presidente" }).success).toBe(true);
    expect(memberSchema.safeParse({ ...base, status: "RETIRED" }).success).toBe(false);
    expect(memberSchema.safeParse({ ...base, status: "RETIRED", statusReason: "Renuncia" }).success).toBe(true);
  });
  it("personas a cargo entero y no negativo", () => {
    expect(memberSchema.safeParse({ ...base, role: "EVAC_COORDINATOR", peopleInCharge: "-3" }).success).toBe(false);
    expect(memberSchema.parse({ ...base, role: "EVAC_COORDINATOR", peopleInCharge: "25" }).peopleInCharge).toBe(25);
  });
  it("filtros", () => {
    expect(membersQuerySchema.parse({}).status).toBe("ACTIVE");
    expect(membersQuerySchema.parse({ status: "x" }).status).toBe("ACTIVE");
  });
});
