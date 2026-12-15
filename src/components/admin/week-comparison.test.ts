import { describe, expect, it } from "vitest";

import { comparePeriods, compareWeeks } from "./week-comparison";

describe("compareWeeks", () => {
  it("says there is nothing yet when both weeks are empty", () => {
    expect(compareWeeks(0, 0)).toBe("Belum ada data");
  });

  it("names the previous count instead of a huge percentage on a small base", () => {
    expect(compareWeeks(302, 17)).toBe("Naik dari 17 pada 7 hari sebelumnya");
    expect(compareWeeks(105, 0)).toBe("Naik dari 0 pada 7 hari sebelumnya");
    expect(compareWeeks(0, 16)).toBe("Turun dari 16 pada 7 hari sebelumnya");
  });

  it("uses a percentage once the previous week is large enough to compare", () => {
    expect(compareWeeks(300, 200)).toBe("Naik 50% dari 7 hari sebelumnya");
    expect(compareWeeks(150, 200)).toBe("Turun 25% dari 7 hari sebelumnya");
  });

  it("calls an unchanged week the same at any size", () => {
    expect(compareWeeks(5, 5)).toBe("Sama dengan 7 hari sebelumnya");
    expect(compareWeeks(200, 200)).toBe("Sama dengan 7 hari sebelumnya");
  });
});

describe("comparePeriods", () => {
  it("names the previous period the caller is reading", () => {
    expect(comparePeriods(60, 0, "periode sebelumnya")).toBe(
      "Naik dari 0 pada periode sebelumnya",
    );
    expect(comparePeriods(300, 200, "periode sebelumnya")).toBe(
      "Naik 50% dari periode sebelumnya",
    );
    expect(comparePeriods(4, 4, "periode sebelumnya")).toBe(
      "Sama dengan periode sebelumnya",
    );
  });
});
