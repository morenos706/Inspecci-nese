import { describe, expect, it } from "vitest";
import { canEditIncident, canSign, currentSignature, incidentCode, signatureValidity, signedContent, verificationCode } from "@/lib/incidents";
import { localDateTimeInput, zonedDateTime } from "@/lib/utils";
import { incidentSchema, signatureSchema } from "@/lib/validation/incidents";
import { notificationTone } from "@/lib/notifications";

const base = { voided: false, status: "PENDING" as const, createdById: "u-reporter", responsibleId: "u-resp" };
const reporter = { id: "u-reporter", canManage: false };
const responsible = { id: "u-resp", canManage: false };
const manager = { id: "u-coord", canManage: true };

describe("novedades: códigos", () => {
  it("formatea el número y el código de verificación", () => {
    expect(incidentCode(123)).toBe("NOV-000123");
    expect(verificationCode("a1b2c3d4e5f60718293a4b5c6d7e8f90")).toBe("A1B2-C3D4-E5F6-0718");
  });
});

describe("novedades: validez de la firma", () => {
  const ok = { legacy: false, sealOk: true, strokeOk: true, contentHash: "h1" };
  it("vigente si el contenido no cambió", () => expect(signatureValidity(ok, "h1")).toBe("VALID"));
  it("requiere nueva firma si el contenido cambió", () => expect(signatureValidity(ok, "h2")).toBe("MODIFIED"));
  it("alterada si el sello o el trazo no coinciden", () => {
    expect(signatureValidity({ ...ok, sealOk: false }, "h1")).toBe("ALTERED");
    expect(signatureValidity({ ...ok, strokeOk: false }, "h1")).toBe("ALTERED");
  });
  it("migrada para firmas de la Bitácora (y detecta cambios posteriores)", () => {
    expect(signatureValidity({ ...ok, legacy: true, sealOk: false }, "h1")).toBe("LEGACY");
    expect(signatureValidity({ ...ok, legacy: true, sealOk: false }, "h9")).toBe("MODIFIED");
  });
  it("la huella cambia con cualquier campo firmado", () => {
    const n = {
      id: "i1",
      number: 1,
      occurredAt: new Date("2026-12-01T15:00:00Z"),
      siteId: null,
      processId: "p",
      categoryId: "c",
      description: "Descripción de prueba",
      priority: "MEDIUM",
      responsibleId: "u",
      status: "PENDING",
      actionsTaken: null,
      observations: null,
      voided: false,
    };
    expect(signedContent(n)).toBe(signedContent({ ...n }));
    expect(signedContent(n)).not.toBe(signedContent({ ...n, observations: "x" }));
    expect(signedContent(n)).not.toBe(signedContent({ ...n, status: "SOLVED" }));
  });
});

describe("novedades: quién firma", () => {
  it("el reporte lo firma solo quien la registró", () => {
    expect(canSign("REPORT", base, reporter, []).ok).toBe(true);
    expect(canSign("REPORT", base, manager, []).ok).toBe(false);
  });
  it("no se repite una firma vigente, pero sí una que requiere nueva firma", () => {
    expect(canSign("REPORT", base, reporter, [{ type: "REPORT", validity: "VALID" }]).ok).toBe(false);
    expect(canSign("REPORT", base, reporter, [{ type: "REPORT", validity: "MODIFIED" }]).ok).toBe(true);
  });
  it("el cierre lo firma el responsable cuando está solucionada", () => {
    expect(canSign("CLOSURE", base, responsible, []).ok).toBe(false);
    const solved = { ...base, status: "SOLVED" as const };
    expect(canSign("CLOSURE", solved, responsible, []).ok).toBe(true);
    expect(canSign("CLOSURE", solved, reporter, []).ok).toBe(false);
  });
  it("la aprobación la firma la coordinación con el cierre vigente", () => {
    const solved = { ...base, status: "SOLVED" as const };
    expect(canSign("APPROVAL", solved, manager, []).ok).toBe(false);
    expect(canSign("APPROVAL", solved, manager, [{ type: "CLOSURE", validity: "MODIFIED" }]).ok).toBe(false);
    expect(canSign("APPROVAL", solved, manager, [{ type: "CLOSURE", validity: "VALID" }]).ok).toBe(true);
    expect(canSign("APPROVAL", solved, responsible, [{ type: "CLOSURE", validity: "VALID" }]).ok).toBe(false);
  });
  it("nadie firma una novedad anulada", () => {
    expect(canSign("REPORT", { ...base, voided: true }, reporter, []).ok).toBe(false);
  });
  it("la firma vigente es la más reciente de su tipo", () => {
    const list = [
      { type: "REPORT" as const, validity: "MODIFIED" as const },
      { type: "REPORT" as const, validity: "VALID" as const },
    ];
    expect(currentSignature(list, "REPORT")).toBeNull();
  });
  it("edita quien la registró, el responsable o la coordinación", () => {
    expect(canEditIncident(base, reporter)).toBe(true);
    expect(canEditIncident(base, responsible)).toBe(true);
    expect(canEditIncident(base, { id: "otro", canManage: false })).toBe(false);
    expect(canEditIncident({ ...base, voided: true }, reporter)).toBe(false);
    expect(canEditIncident({ ...base, voided: true }, manager)).toBe(true);
  });
});

describe("novedades: fecha y hora local", () => {
  it("convierte la hora de Bogotá (UTC-5) y vuelve", () => {
    const at = zonedDateTime("2026-12-01T10:30", "America/Bogota");
    expect(at.toISOString()).toBe("2026-12-01T15:30:00.000Z");
    expect(localDateTimeInput(at, "America/Bogota")).toBe("2026-12-01T10:30");
  });
});

describe("novedades: validación", () => {
  const valid = {
    occurredAt: "2026-12-01T10:30",
    processId: "proc_1",
    categoryId: "cat_1",
    description: "Se encontró una fuga en el área de envasado",
    responsibleId: "user_1",
  };
  it("acepta una novedad básica", () => expect(incidentSchema.safeParse(valid).success).toBe(true));
  it("exige descripción de al menos 10 caracteres", () => expect(incidentSchema.safeParse({ ...valid, description: "corta" }).success).toBe(false));
  it("exige acciones para marcarla como solucionada", () => {
    expect(incidentSchema.safeParse({ ...valid, status: "SOLVED" }).success).toBe(false);
    expect(incidentSchema.safeParse({ ...valid, status: "SOLVED", actionsTaken: "Se reparó la tubería" }).success).toBe(true);
  });
  it("la firma debe ser un PNG", () => {
    expect(signatureSchema.safeParse({ incidentId: "i_1", type: "REPORT", stroke: "data:image/png;base64,iVBORw0KGgo=" }).success).toBe(true);
    expect(signatureSchema.safeParse({ incidentId: "i_1", type: "REPORT", stroke: "data:image/svg+xml;base64,PHN2Zz4=" }).success).toBe(false);
  });
  it("tonos de las notificaciones de novedades", () => {
    expect(notificationTone("incident.critical")).toBe("danger");
    expect(notificationTone("incident.closure_signed")).toBe("warning");
    expect(notificationTone("incident.approved")).toBe("success");
  });
});
