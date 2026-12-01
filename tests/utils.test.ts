import { describe, it, expect } from "vitest";
import { bmi, fmtDate, kgToLb, lbToKg, spansMultipleYears } from "../src/lib/utils";

describe("utilidades", () => {
  it("anos cortos solo si el historial cruza anos", () => {
    expect(spansMultipleYears(["2026-01-01", "2026-12-31"])).toBe(false);
    expect(spansMultipleYears(["2026-12-31", "2027-01-01"])).toBe(true);
    expect(fmtDate("2027-01-05", true)).toMatch(/27/);
    expect(fmtDate("2027-01-05", false)).not.toMatch(/27/);
  });

  it("IMC y conversion de unidades", () => {
    expect(bmi(80, 180)).toBe(24.7);
    expect(kgToLb(80)).toBe(176.4);
    expect(lbToKg(176.4)).toBeCloseTo(80, 1);
  });
});
