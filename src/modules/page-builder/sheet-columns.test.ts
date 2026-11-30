import { describe, expect, it } from "vitest";
import { reconcileSheetColumns } from "./sheet-columns";

describe("Google Sheets columns", () => {
  it("keeps existing columns and never reuses a removed column", () => {
    const removed = reconcileSheetColumns(
      [{ name: "contact" }],
      [
        { fieldName: "name", column: "A" },
        { fieldName: "contact", column: "B" },
      ],
      [],
      [
        { name: "name", label: "Nama lengkap" },
        { name: "contact", label: "Kontak" },
      ],
    );
    const added = reconcileSheetColumns(
      [{ name: "contact" }, { name: "budget" }],
      removed.fieldMappings,
      removed.retiredMappings,
    );
    expect(added.fieldMappings).toEqual([
      { fieldName: "contact", column: "B" },
      { fieldName: "budget", column: "C" },
    ]);
    expect(added.retiredMappings).toEqual([
      { fieldName: "name", column: "A", label: "Nama lengkap" },
    ]);
  });

  it("does not reserve an unfinished blank column", () => {
    expect(
      reconcileSheetColumns([], [{ fieldName: "unfinished", column: "" }]),
    ).toEqual({ fieldMappings: [], retiredMappings: [] });
  });
});
