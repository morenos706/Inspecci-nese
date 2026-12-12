import { describe, expect, it } from "vitest";
import { isCommitmentOverdue, nextMinutesNumber, normalizeCommitment } from "@/lib/committee";

const T = "2026-12-14";

describe("compromisos del comité", () => {
  it("vencido solo si está abierto y la fecha límite pasó", () => {
    expect(isCommitmentOverdue({ status: "PENDING", dueDate: "2026-12-13" }, T)).toBe(true);
    expect(isCommitmentOverdue({ status: "IN_PROGRESS", dueDate: T }, T)).toBe(false);
    expect(isCommitmentOverdue({ status: "DONE", dueDate: "2026-01-01" }, T)).toBe(false);
    expect(isCommitmentOverdue({ status: "PENDING", dueDate: null }, T)).toBe(false);
  });
  it("cumplido queda al 100 % con fecha de cierre", () => {
    expect(normalizeCommitment({ status: "DONE", progress: 40, closedOn: null }, T)).toEqual({ status: "DONE", progress: 100, closedOn: T });
    expect(normalizeCommitment({ status: "DONE", progress: 40, closedOn: "2026-12-01" }, T).closedOn).toBe("2026-12-01");
  });
  it("pendiente con avance pasa a en proceso y no tiene cierre", () => {
    expect(normalizeCommitment({ status: "PENDING", progress: 30, closedOn: "2026-12-01" }, T)).toEqual({ status: "IN_PROGRESS", progress: 30, closedOn: null });
    expect(normalizeCommitment({ status: "PENDING", progress: 0, closedOn: null }, T).status).toBe("PENDING");
  });
  it("número de acta consecutivo por año", () => {
    expect(nextMinutesNumber([], 2026)).toBe("ACTA-2026-001");
    expect(nextMinutesNumber(["ACTA-2026-002", "ACTA-2025-009", null, "otro"], 2026)).toBe("ACTA-2026-003");
  });
});
