import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  state: null as null | {
    status: string;
    expectedHeaders: unknown;
    updatedAt: Date;
  },
  read: vi.fn(),
  write: vi.fn(),
  columns: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./sheet-coordination", () => ({
  sheetDestinationKey: () => "key",
  withSheetLock: (
    _key: string,
    _exclusive: boolean,
    operation: () => Promise<unknown>,
  ) => operation(),
}));
vi.mock("./google-sheets", () => ({
  readGoogleSheetRows: mocks.read,
  writeGoogleSheetHeaders: mocks.write,
  checkGoogleSheetColumnsEmpty: mocks.columns,
}));
vi.mock("@/lib/db/client", () => ({
  getDatabase: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (mocks.state ? [mocks.state] : []),
        }),
      }),
    }),
    insert: () => ({
      values: (value: { status: string; expectedHeaders: unknown }) => ({
        onConflictDoUpdate: async () => {
          mocks.state = { ...value, updatedAt: new Date() };
        },
      }),
    }),
    update: () => ({
      set: (value: { status: string; updatedAt: Date }) => ({
        where: async () => {
          if (mocks.state) mocks.state = { ...mocks.state, ...value };
        },
      }),
    }),
  }),
}));

import { prepareFormSheet } from "./sheet-setup";

const input = {
  spreadsheetId: "12345678901234567890",
  sheetName: "Form",
  fingerprint: "fingerprint",
  headers: [{ column: "A", label: "Nama" }],
  retiredColumns: [],
  retiredHeaders: [],
};

describe("preparing form spreadsheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state = null;
    mocks.columns.mockResolvedValue({ ok: true });
  });

  it("writes only on an empty tab and verifies before marking ready", async () => {
    mocks.read
      .mockResolvedValueOnce({ ok: true, rows: [] })
      .mockResolvedValueOnce({ ok: true, rows: [] })
      .mockResolvedValueOnce({ ok: true, rows: [["Nama"]] });
    mocks.write.mockResolvedValue(true);
    await expect(prepareFormSheet(input)).resolves.toEqual({ ok: true });
    expect(mocks.write).toHaveBeenCalledWith(
      input.spreadsheetId,
      input.sheetName,
      input.headers,
    );
    expect(mocks.state?.status).toBe("ready");
  });

  it("does not write when existing data conflicts", async () => {
    mocks.read.mockResolvedValue({ ok: true, rows: [["Lainnya"]] });
    await expect(prepareFormSheet(input)).resolves.toEqual({
      ok: false,
      code: "header_conflict",
    });
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("does not write a new header above an occupied column", async () => {
    mocks.read.mockResolvedValue({ ok: true, rows: [["Nama"]] });
    mocks.columns.mockResolvedValue({ ok: false, code: "header_conflict" });
    await expect(
      prepareFormSheet({
        ...input,
        headers: [...input.headers, { column: "B", label: "Kontak" }],
      }),
    ).resolves.toEqual({ ok: false, code: "header_conflict" });
    expect(mocks.columns).toHaveBeenCalledWith(
      input.spreadsheetId,
      input.sheetName,
      ["B"],
    );
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("keeps delivery blocked after an uncertain write and refuses immediate retry", async () => {
    mocks.read.mockResolvedValue({ ok: true, rows: [] });
    mocks.write.mockResolvedValue(false);
    await expect(prepareFormSheet(input)).resolves.toEqual({
      ok: false,
      code: "setup_uncertain",
    });
    expect(mocks.state?.status).toBe("unknown");
    await expect(prepareFormSheet(input)).resolves.toEqual({
      ok: false,
      code: "setup_uncertain",
    });
    expect(mocks.write).toHaveBeenCalledTimes(1);
  });

  it("reconciles a timed-out write after the waiting period without writing twice", async () => {
    mocks.state = {
      status: "unknown",
      updatedAt: new Date(Date.now() - 211_000),
      expectedHeaders: {
        headers: input.headers,
        retiredColumns: [],
        fingerprint: input.fingerprint,
      },
    };
    mocks.read.mockResolvedValue({ ok: true, rows: [["Nama"]] });
    await expect(prepareFormSheet(input)).resolves.toEqual({ ok: true });
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.state?.status).toBe("ready");
  });
});
