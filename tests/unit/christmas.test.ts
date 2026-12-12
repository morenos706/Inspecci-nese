import { describe, expect, it } from "vitest";
import {
  handoverWindow,
  hour12,
  nextHandoverOpening,
  pendingShiftState,
  postKey,
  seasonFor,
  shiftBounds,
  shiftOf,
  xmasHandoverCode,
  xmasRecordCode,
} from "@/lib/christmas";
import { executiveSummary, type SummaryRecord } from "@/lib/christmas-summary";
import { xmasHandoverSchema, xmasRecordSchema } from "@/lib/validation/christmas";

describe("Plan Navidad: turnos", () => {
  it("asigna el turno por la hora local; el de la noche es de la fecha en que empezó", () => {
    expect(shiftOf("2026-12-08T06:00")).toEqual({ shiftDate: "2026-12-08", shift: "S06_14" });
    expect(shiftOf("2026-12-08T13:59")).toEqual({ shiftDate: "2026-12-08", shift: "S06_14" });
    expect(shiftOf("2026-12-08T14:00")).toEqual({ shiftDate: "2026-12-08", shift: "S14_22" });
    expect(shiftOf("2026-12-08T22:30")).toEqual({ shiftDate: "2026-12-08", shift: "S22_06" });
    expect(shiftOf("2026-12-08T02:00")).toEqual({ shiftDate: "2026-12-07", shift: "S22_06" });
    expect(shiftOf("2027-01-01T01:00")).toEqual({ shiftDate: "2026-12-31", shift: "S22_06" });
  });
  it("calcula el inicio y el fin del turno", () => {
    expect(shiftBounds("2026-12-31", "S22_06")).toEqual({ start: "2026-12-31T22:00", end: "2027-01-01T06:00" });
    expect(shiftBounds("2026-12-08", "S06_14")).toEqual({ start: "2026-12-08T06:00", end: "2026-12-08T14:00" });
  });
  it("abre la franja de entrega 30 min antes y la cierra 2 h después del cambio", () => {
    expect(handoverWindow("2026-12-08T13:29")).toBeNull();
    expect(handoverWindow("2026-12-08T13:30")).toMatchObject({ shiftDate: "2026-12-08", shift: "S06_14", closes: "2026-12-08T16:00" });
    expect(handoverWindow("2026-12-08T16:00")).toMatchObject({ shift: "S06_14" });
    expect(handoverWindow("2026-12-08T16:01")).toBeNull();
    expect(handoverWindow("2026-12-09T07:00")).toMatchObject({ shiftDate: "2026-12-08", shift: "S22_06" });
    expect(handoverWindow("2026-12-08T21:45")).toMatchObject({ shiftDate: "2026-12-08", shift: "S14_22" });
    expect(handoverWindow("2026-12-09T00:00")).toMatchObject({ shiftDate: "2026-12-08", shift: "S14_22", closes: "2026-12-09T00:00" });
  });
  it("indica la próxima franja", () => {
    expect(nextHandoverOpening("2026-12-08T10:00")).toBe("2026-12-08T13:30");
    expect(nextHandoverOpening("2026-12-08T23:00")).toBe("2026-12-09T05:30");
    expect(hour12("2026-12-08T13:30")).toBe("1:30 p. m.");
    expect(hour12("2026-12-08T00:05")).toBe("12:05 a. m.");
  });
  it("estado de un turno pendiente de entregar", () => {
    expect(pendingShiftState("2026-12-08", "S06_14", "2026-12-08T10:00").state).toBe("RUNNING");
    expect(pendingShiftState("2026-12-08", "S06_14", "2026-12-08T14:30").state).toBe("DUE");
    expect(pendingShiftState("2026-12-08", "S06_14", "2026-12-08T18:00").state).toBe("OVERDUE");
  });
  it("temporada, códigos y clave de puesto", () => {
    expect(seasonFor("2026-12-12")).toEqual({ start: "2026-11-27", end: "2027-01-11" });
    expect(seasonFor("2027-01-05")).toEqual({ start: "2026-11-27", end: "2027-01-11" });
    expect(xmasRecordCode("CAPTURE", 7)).toBe("CG-000007");
    expect(xmasRecordCode("SIGHTING", 12)).toBe("AV-000012");
    expect(xmasHandoverCode(3)).toBe("ET-000003");
    expect(postKey("2026-12-08", "S06_14", "s1", "  Terraza   Norte ")).toBe(postKey("2026-12-08", "S06_14", "s1", "terraza norte"));
  });
});

describe("Plan Navidad: validación", () => {
  const base = { siteId: "site_1", post: "Terraza", reporterName: "Ana Pérez" };
  it("el avistamiento exige dirección, estado y trayectoria", () => {
    const r = xmasRecordSchema.safeParse({ ...base, kind: "SIGHTING" });
    expect(r.success).toBe(false);
    expect(
      xmasRecordSchema.safeParse({ ...base, kind: "SIGHTING", direction: "NE", balloonState: "LIT", trajectory: "OVERFLIES", quantity: 3 }).success,
    ).toBe(true);
  });
  it("la captura exige foto, lugar y estado", () => {
    expect(xmasRecordSchema.safeParse({ ...base, kind: "CAPTURE", captureState: "OFF", landingPlace: "Parqueadero" }).success).toBe(false);
    expect(
      xmasRecordSchema.safeParse({
        ...base,
        kind: "CAPTURE",
        captureState: "OFF",
        landingPlace: "Parqueadero",
        photos: ["data:image/jpeg;base64,/9j/4AAQ"],
      }).success,
    ).toBe(true);
  });
  it("la entrega exige personas distintas y novedades si un equipo falla", () => {
    const h = {
      siteId: "site_1",
      post: "Terraza",
      deliverName: "Ana Pérez",
      receiverName: "ana  pérez",
      wind: "CALM",
      rain: "DRY",
      extinguisher: "OK",
      radio: "ISSUE",
      flashlight: "OK",
      deliverStroke: "data:image/png;base64,iVBORw0KGgo=",
      receiverStroke: "data:image/png;base64,iVBORw0KGgo=",
    };
    const r = xmasHandoverSchema.safeParse(h);
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["receiverName", "notes"]));
    expect(xmasHandoverSchema.safeParse({ ...h, receiverName: "Luis Gómez", notes: "Radio sin batería" }).success).toBe(true);
  });
});

describe("Plan Navidad: resumen ejecutivo", () => {
  const rec = (o: Partial<SummaryRecord>): SummaryRecord => ({
    kind: "SIGHTING",
    local: "2026-12-08T20:15",
    shiftDate: "2026-12-08",
    shift: "S14_22",
    siteId: "s1",
    siteName: "Productora",
    post: "Terraza",
    direction: "NE",
    quantity: 2,
    trajectory: "OVERFLIES",
    balloonState: "LIT",
    captureState: null,
    fireStarted: false,
    handed: true,
    ...o,
  });
  const base = {
    from: "2026-12-01",
    to: "2026-12-10",
    nowLocal: "2026-12-12T10:00",
    siteName: null,
    previousFrom: "2026-11-21",
    previousTo: "2026-11-30",
    handovers: [],
  };
  it("sin actividad: riesgo bajo y sin alertas", () => {
    const s = executiveSummary({ ...base, records: [], previousActivity: 0 });
    expect(s.risk.level).toBe("LOW");
    expect(s.alerts).toEqual([{ level: "green", text: expect.stringContaining("Sin alertas") }]);
    expect(s.paragraphs[0]).toContain("no se registraron");
  });
  it("conato: riesgo alto, alertas y recomendaciones", () => {
    const s = executiveSummary({
      ...base,
      records: [
        rec({}),
        rec({ local: "2026-12-08T21:00" }),
        rec({ kind: "CAPTURE", quantity: 1, captureState: "BURNING", fireStarted: true, handed: false }),
      ],
      previousActivity: 10,
      handovers: [{ extinguisher: "OK", radio: "ISSUE", flashlight: "OK" }],
    });
    expect(s.risk.level).toBe("HIGH");
    expect(s.paragraphs[0]).toContain("2 avistamientos (4 globos) y 1 captura");
    expect(s.paragraphs[1]).toContain("19:00 a 22:00");
    expect(s.paragraphs[2]).toContain("disminuyó un 50 %");
    expect(s.alerts.map((a) => a.level)).toEqual(["red", "red", "orange", "yellow"]);
    expect(s.recommendations.join(" ")).toContain("nororiente");
    expect(s.highlights[3]).toEqual(["Turnos entregados", "1"]);
  });
});
