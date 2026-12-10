import { describe, expect, it } from "vitest";
import { fullName, peopleQuerySchema, personSchema } from "@/lib/validation/people";

const base = { documentNumber: "1.036.555.123", firstName: "Laura", lastName: "Gómez Ríos" };

describe("ficha de persona", () => {
  it("normaliza el documento (sin puntos ni espacios)", () => {
    expect(personSchema.parse(base).documentNumber).toBe("1036555123");
    expect(personSchema.parse({ ...base, documentNumber: " pa 12345x " }).documentNumber).toBe("PA12345X");
  });
  it("rechaza documento inválido y correos mal escritos", () => {
    expect(personSchema.safeParse({ ...base, documentNumber: "12" }).success).toBe(false);
    expect(personSchema.safeParse({ ...base, documentNumber: "123/456" }).success).toBe(false);
    expect(personSchema.safeParse({ ...base, corporateEmail: "laura@" }).success).toBe(false);
  });
  it("correo en minúsculas, fechas y activo", () => {
    const p = personSchema.parse({ ...base, corporateEmail: "Laura.Gomez@Prebel.com", birthDate: "1990-05-20", active: "on" });
    expect(p.corporateEmail).toBe("laura.gomez@prebel.com");
    expect(p.birthDate).toBe("1990-05-20");
    expect(p.active).toBe(true);
    expect(personSchema.safeParse({ ...base, birthDate: "20/05/1990" }).success).toBe(false);
  });
  it("nombre completo y filtros por defecto", () => {
    expect(fullName(base)).toBe("Laura Gómez Ríos");
    expect(peopleQuerySchema.parse({}).status).toBe("active");
    expect(peopleQuerySchema.parse({ account: "otro" }).account).toBeUndefined();
  });
});
