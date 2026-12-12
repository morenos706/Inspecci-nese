import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { describeErrors, OFFLINE_FALLBACK, OFFLINE_PAGES, offlinePagesFor, syncOutcome } from "@/lib/offline";
import { incidentSchema } from "@/lib/validation/incidents";

describe("pantallas guardadas para trabajar sin conexión", () => {
  it("solo incluye las pantallas que el usuario puede abrir", () => {
    expect(offlinePagesFor(["christmas.read"])).toEqual(["/christmas", OFFLINE_FALLBACK]);
    expect(offlinePagesFor(["incidents.create"])).toEqual(["/incidents/new", OFFLINE_FALLBACK]);
    expect(offlinePagesFor(["christmas.register", "incidents.manage"])).toEqual([
      "/christmas",
      "/christmas/new",
      "/christmas/new?kind=CAPTURE",
      "/christmas/handovers/new",
      "/incidents/new",
      OFFLINE_FALLBACK,
    ]);
  });

  it("sin permisos de campo no guarda nada", () => {
    expect(offlinePagesFor(["inspections.read"])).toEqual([]);
  });

  it("el service worker conoce todas las pantallas de la lista", () => {
    const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
    const paths = sw.match(/const OFFLINE_PATHS = \[([^\]]+)\]/)?.[1] ?? "";
    for (const page of OFFLINE_PAGES) expect(paths).toContain(`"${page.path.split("?")[0]}"`);
  });
});

describe("respuesta del servidor al enviar la cola", () => {
  it("clasifica los códigos HTTP", () => {
    expect(syncOutcome(200)).toBe("sent");
    expect(syncOutcome(401)).toBe("login");
    expect(syncOutcome(503)).toBe("retry");
    expect(syncOutcome(429)).toBe("retry");
    expect(syncOutcome(422)).toBe("error");
    expect(syncOutcome(409)).toBe("error");
    expect(syncOutcome(403)).toBe("error");
  });

  it("une los errores de validación sin repetir", () => {
    expect(describeErrors("Revisa los campos marcados.", { a: ["Falta la sede"], b: ["Falta la sede", "Foto requerida"] })).toBe(
      "Revisa los campos marcados. Falta la sede Foto requerida",
    );
    expect(describeErrors("La entrega ya existe.")).toBe("La entrega ya existe.");
  });
});

describe("novedad registrada sin conexión", () => {
  const base = {
    occurredAt: "2026-12-12T08:30",
    processId: "cmprocess000000000000000",
    categoryId: "cmcategory00000000000000",
    responsibleId: "cmuser000000000000000000",
    description: "Extintor descargado en el pasillo",
  };

  it("acepta el identificador del teléfono y la marca sin conexión", () => {
    const r = incidentSchema.parse({ ...base, clientId: "4f0c1a52-8f2e-4c55-9a3b-2b8a3f1d7e10", offline: "true" });
    expect(r.clientId).toBe("4f0c1a52-8f2e-4c55-9a3b-2b8a3f1d7e10");
    expect(r.offline).toBe(true);
  });

  it("sin marca, no es sin conexión; un identificador inválido se rechaza", () => {
    expect(incidentSchema.parse(base).offline).toBe(false);
    expect(incidentSchema.safeParse({ ...base, clientId: "abc" }).success).toBe(false);
  });
});
