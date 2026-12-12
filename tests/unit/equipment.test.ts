import { describe, expect, it } from "vitest";
import { compareSizes, deliverySummary, matchItem, movementDelta, sizeFieldFor } from "@/lib/equipment";

describe("dotación", () => {
  it("variación de existencias por tipo de movimiento", () => {
    expect(movementDelta("IN", 5)).toBe(5);
    expect(movementDelta("DELIVERY", 2)).toBe(-2);
    expect(movementDelta("WRITE_OFF", 1)).toBe(-1);
    expect(movementDelta("ADJUSTMENT", -3)).toBe(-3);
  });
  it("encuentra el elemento por categoría y talla sin distinguir tildes ni mayúsculas", () => {
    const items = [
      { id: "a", category: "Camiseta", size: "M" },
      { id: "b", category: "Camiseta", size: "L" },
      { id: "c", category: "Linterna", size: null },
      { id: "d", category: "Botas", size: "40", active: false },
    ];
    expect(matchItem(items, "Camiseta", " m ")?.id).toBe("a");
    expect(matchItem(items, "Linterna", null)?.id).toBe("c");
    expect(matchItem(items, "Camiseta", "XL")).toBeNull();
    expect(matchItem(items, "Botas", "40")).toBeNull();
  });
  it("estado de dotación de la persona", () => {
    expect(deliverySummary([])).toBeNull();
    expect(deliverySummary([{ status: "DELIVERED" }, { status: "CANCELLED" }])).toBe("COMPLETE");
    expect(deliverySummary([{ status: "DELIVERED" }, { status: "PENDING" }])).toBe("PARTIAL");
    expect(deliverySummary([{ status: "PENDING" }])).toBe("PENDING");
  });
  it("campo de talla y orden de tallas", () => {
    expect(sizeFieldFor("Botas")).toBe("bootSize");
    expect(sizeFieldFor("Radio")).toBeNull();
    expect(["L", "S", "XL", "M"].sort(compareSizes)).toEqual(["S", "M", "L", "XL"]);
    expect(["40", "38", "42"].sort(compareSizes)).toEqual(["38", "40", "42"]);
  });
});
