import { describe, expect, it } from "vitest";
import { addMonthsISO, audienceIncludes, computeTrainingStatus, missingMandatory, type RecordLike } from "@/lib/training";

const T = "2026-12-12";
const r = (course: string, status: RecordLike["status"] = "APPROVED", expiresAt: string | null = null): RecordLike => ({ course, status, expiresAt });

describe("cursos obligatorios", () => {
  const mand = ["Primeros auxilios", "Manejo de extintores"];
  it("faltantes: sin tildes ni mayúsculas, vigentes", () => {
    expect(missingMandatory([r("Curso PRIMEROS AUXÍLIOS básico", "APPROVED", "2027-01-01")], mand, T)).toEqual(["Manejo de extintores"]);
    expect(missingMandatory([r("Primeros auxilios", "APPROVED", "2026-01-01")], mand, T)).toEqual(mand);
    expect(missingMandatory([r("Primeros auxilios", "FAILED")], mand, T)).toEqual(mand);
  });
  it("estado con obligatorios", () => {
    expect(computeTrainingStatus([], mand, T)).toBe("PENDING");
    expect(computeTrainingStatus([r("Primeros auxilios"), r("Manejo de extintores", "APPROVED", "2027-05-01")], mand, T)).toBe("COMPLETE");
    expect(computeTrainingStatus([r("Primeros auxilios"), r("Manejo de extintores", "APPROVED", "2026-05-01")], mand, T)).toBe("EXPIRED");
    expect(computeTrainingStatus([r("Primeros auxilios")], mand, T)).toBe("IN_PROGRESS");
    expect(computeTrainingStatus([r("Otro", "PROGRAMMED")], mand, T)).toBe("IN_PROGRESS");
    expect(computeTrainingStatus([r("Otro", "FAILED")], mand, T)).toBe("PENDING");
  });
  it("estado sin obligatorios", () => {
    expect(computeTrainingStatus([], [], T)).toBeNull();
    expect(computeTrainingStatus([r("Evacuación", "APPROVED", "2026-01-01")], [], T)).toBe("EXPIRED");
    expect(computeTrainingStatus([r("Evacuación", "APPROVED", "2026-01-01"), r("evacuacion", "APPROVED", "2028-01-01")], [], T)).toBe("COMPLETE");
    expect(computeTrainingStatus([r("Evacuación", "IN_PROGRESS")], [], T)).toBe("IN_PROGRESS");
    expect(computeTrainingStatus([r("Evacuación", "ABSENT")], [], T)).toBe("PENDING");
  });
});

describe("fechas y público", () => {
  it("suma meses respetando fin de mes", () => {
    expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsISO("2026-03-15", 12)).toBe("2027-03-15");
    expect(addMonthsISO("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("público de la capacitación", () => {
    expect(audienceIncludes("Todos", "COMMITTEE")).toBe(true);
    expect(audienceIncludes(null, "BRIGADIER")).toBe(true);
    expect(audienceIncludes("Brigadistas", "EVAC_COORDINATOR")).toBe(false);
    expect(audienceIncludes("Coordinadores de evacuación", "EVAC_COORDINATOR")).toBe(true);
  });
});
