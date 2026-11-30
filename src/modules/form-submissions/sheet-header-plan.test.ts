import { describe, expect, it } from "vitest";
import { isSheetSetupCompatible, planSheetHeaders } from "./sheet-header-plan";
import { sheetSetupFingerprint } from "@/modules/page-builder/sheet-columns";

describe("Google Sheets header preparation", () => {
  const fields = [
    { column: "A", label: "Nama lengkap" },
    { column: "B", label: "Nomor WhatsApp" },
  ];

  it("plans the headers for an empty tab", () => {
    expect(planSheetHeaders([], fields, [])).toEqual({
      ok: true,
      writes: fields,
    });
  });

  it("is idempotent and preserves data below existing headers", () => {
    expect(
      planSheetHeaders(
        [
          ["Nama lengkap", "Nomor WhatsApp"],
          ["Nadia", "0812"],
        ],
        fields,
        [],
      ),
    ).toEqual({ ok: true, writes: [] });
  });

  it("adds a new column without changing a retired column", () => {
    expect(
      planSheetHeaders(
        [
          ["Nama lengkap", "Nomor WhatsApp"],
          ["Nadia", "0812"],
        ],
        [
          { column: "A", label: "Nama lengkap" },
          { column: "C", label: "Budget" },
        ],
        ["B"],
      ),
    ).toEqual({ ok: true, writes: [{ column: "C", label: "Budget" }] });
  });

  it("keeps the table anchored in column A when a previous field is retired", () => {
    expect(
      planSheetHeaders([], [{ column: "B", label: "Kontak" }], ["A"]),
    ).toEqual({ ok: false, code: "retired_label_missing" });
    expect(
      planSheetHeaders(
        [],
        [{ column: "B", label: "Kontak" }],
        ["A"],
        [{ column: "A", label: "Nama" }],
      ),
    ).toEqual({
      ok: true,
      writes: [
        { column: "A", label: "Nama" },
        { column: "B", label: "Kontak" },
      ],
    });
    expect(
      planSheetHeaders(
        [["Nama", "Kontak"]],
        [{ column: "B", label: "Kontak" }],
        ["A"],
      ),
    ).toEqual({ ok: true, writes: [] });
  });

  it("explains when a legacy retired column has no saved label", () => {
    expect(
      planSheetHeaders([], [{ column: "B", label: "Kontak" }], ["A"]),
    ).toEqual({ ok: false, code: "retired_label_missing" });
  });

  it("rejects mismatched headers and occupied new columns", () => {
    expect(planSheetHeaders([["Lainnya"]], fields, [])).toEqual({
      ok: false,
      code: "header_conflict",
    });
    expect(
      planSheetHeaders([["Nama lengkap"], ["Nadia", "data lama"]], fields, []),
    ).toEqual({ ok: false, code: "header_conflict" });
    expect(planSheetHeaders([[], ["data lama"]], fields, [])).toEqual({
      ok: false,
      code: "header_conflict",
    });
  });

  it("keeps delivery for an older published form compatible after a new field is added or retired", () => {
    const fingerprint = sheetSetupFingerprint(
      "form",
      "sheet",
      "Form",
      [{ fieldName: "nama", column: "A" }],
      [{ name: "nama", label: "Nama lengkap" }],
    );
    expect(
      isSheetSetupCompatible(fingerprint, {
        headers: [
          { column: "A", label: "Nama lengkap" },
          { column: "B", label: "Budget" },
        ],
        retiredColumns: [],
      }),
    ).toBe(true);
    expect(
      isSheetSetupCompatible(fingerprint, {
        headers: [{ column: "B", label: "Budget" }],
        retiredColumns: ["A"],
        retiredHeaders: [{ column: "A", label: "Nama lengkap" }],
      }),
    ).toBe(true);
    expect(
      isSheetSetupCompatible(fingerprint, {
        headers: [{ column: "B", label: "Budget" }],
        retiredColumns: ["A"],
        retiredHeaders: [{ column: "A", label: "Salah" }],
      }),
    ).toBe(false);
    expect(
      isSheetSetupCompatible(fingerprint, {
        headers: [{ column: "A", label: "Berbeda" }],
        retiredColumns: [],
      }),
    ).toBe(false);
  });
});
