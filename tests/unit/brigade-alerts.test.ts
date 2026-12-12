import { describe, expect, it } from "vitest";
import { daysBetweenISO, nextBirthday, weekBucket, whenLabel } from "@/lib/brigade-alerts";
import { notificationTone } from "@/lib/notifications";
import { isActivePath } from "@/components/layout/navigation";

describe("alertas de la brigada", () => {
  it("calcula el próximo cumpleaños y los días que faltan", () => {
    expect(nextBirthday("1990-12-15", "2026-12-12")).toEqual({
      date: "2026-12-15",
      days: 3,
    });
    expect(nextBirthday("1990-12-12", "2026-12-12")).toEqual({
      date: "2026-12-12",
      days: 0,
    });
    // Ya pasó este año → el del próximo año
    expect(nextBirthday("1985-01-03", "2026-12-12")).toEqual({
      date: "2027-01-03",
      days: 22,
    });
  });

  it("celebra el 29 de febrero el 28 en años no bisiestos", () => {
    expect(nextBirthday("2000-02-29", "2027-02-20").date).toBe("2027-02-28");
    expect(nextBirthday("2000-02-29", "2028-02-20").date).toBe("2028-02-29");
  });

  it("cuenta días entre fechas y agrupa por semana", () => {
    expect(daysBetweenISO("2026-12-12", "2026-12-17")).toBe(5);
    expect(daysBetweenISO("2026-12-12", "2026-12-10")).toBe(-2);
    expect(weekBucket("2026-12-12")).toBe(weekBucket("2026-12-12"));
    expect(weekBucket("2026-12-19")).toBe(weekBucket("2026-12-12") + 1);
  });

  it("describe cuándo ocurre", () => {
    expect(whenLabel(0)).toBe("hoy");
    expect(whenLabel(1)).toBe("mañana");
    expect(whenLabel(3)).toBe("en 3 días");
  });

  it("asigna tono a los avisos de la brigada", () => {
    expect(notificationTone("commitment.overdue")).toBe("danger");
    expect(notificationTone("training.certificate_expiring")).toBe("warning");
    expect(notificationTone("brigade.welcome")).toBe("success");
    expect(notificationTone("drill.soon")).toBe("primary");
  });

  it("marca el tablero de la brigada solo en su ruta exacta", () => {
    expect(isActivePath("/brigade", "/brigade", true)).toBe(true);
    expect(isActivePath("/brigade/people", "/brigade", true)).toBe(false);
    expect(isActivePath("/brigade/people/1", "/brigade/people")).toBe(true);
  });
});

describe("carga masiva de personas", async () => {
  const { parseBrigadeRole, parseDocumentType } = await import("@/lib/import-people");
  it("reconoce los roles de la brigada por nombre o prefijo", () => {
    expect(parseBrigadeRole("Brigadista")).toBe("BRIGADIER");
    expect(parseBrigadeRole("cev")).toBe("EVAC_COORDINATOR");
    expect(parseBrigadeRole("Coordinador de evacuación")).toBe("EVAC_COORDINATOR");
    expect(parseBrigadeRole("Comité de emergencias")).toBe("COMMITTEE");
    expect(parseBrigadeRole("Bombero")).toBeNull();
    expect(parseBrigadeRole("")).toBeNull();
  });
  it("reconoce el tipo de documento por código o nombre", () => {
    expect(parseDocumentType("cc")).toBe("CC");
    expect(parseDocumentType("Cédula de extranjería")).toBe("CE");
    expect(parseDocumentType("")).toBeUndefined();
    expect(parseDocumentType("DNI")).toBeNull();
  });
});
