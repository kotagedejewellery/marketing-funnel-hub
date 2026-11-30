import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  selectCount: 0,
  state: { status: "unknown", expectedHeaders: {} } as {
    status: string;
    expectedHeaders: unknown;
  } | null,
  append: vi.fn(),
  read: vi.fn(),
  statuses: [] as string[],
  failAfterOperation: false,
  destination: {
    spreadsheetId: "12345678901234567890",
    sheetName: "Form",
    fieldMappings: [{ fieldName: "nama", column: "A" }],
  } as {
    spreadsheetId: string;
    sheetName: string;
    fieldMappings: { fieldName: string; column: string }[];
    automatic?: boolean;
    setupFingerprint?: string;
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("./crypto", () => ({ decryptFormValues: () => ({ nama: "Nadia" }) }));
vi.mock("./google-sheets", () => ({
  appendGoogleSheetsResponse: mocks.append,
  readGoogleSheetRows: mocks.read,
  spreadsheetId: (destination: { spreadsheetId: string }) =>
    destination.spreadsheetId,
}));
vi.mock("./sheet-coordination", () => ({
  sheetDestinationKey: () => "key",
  withSheetLock: async (
    _key: string,
    _exclusive: boolean,
    operation: () => Promise<unknown>,
  ) => {
    const result = await operation();
    if (mocks.failAfterOperation) throw new Error("commit failed");
    return result;
  },
}));
vi.mock("@/lib/db/client", () => ({
  getDatabase: () => ({
    update: () => ({
      set: (value: { status?: string }) => ({
        where: () => ({
          returning: async () => {
            if (value.status) mocks.statuses.push(value.status);
            return [
              { submissionId: "submission", destination: mocks.destination },
            ];
          },
          then: (resolve: (value: unknown) => unknown) => {
            if (value.status) mocks.statuses.push(value.status);
            return Promise.resolve(resolve(undefined));
          },
        }),
      }),
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () =>
            ++mocks.selectCount === 1
              ? [{ valuesEncrypted: "encrypted" }]
              : mocks.state
                ? [mocks.state]
                : [],
        }),
      }),
    }),
  }),
}));
import { deliverGoogleSheetsFormSubmission } from "./delivery";

describe("delivery during sheet setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectCount = 0;
    mocks.state = { status: "unknown", expectedHeaders: {} };
    mocks.statuses = [];
    mocks.failAfterOperation = false;
    delete mocks.destination.automatic;
    delete mocks.destination.setupFingerprint;
  });
  it("keeps the response in KGJ and does not append while setup is uncertain", async () => {
    await expect(
      deliverGoogleSheetsFormSubmission("delivery"),
    ).resolves.toEqual({ ok: false, code: "sheet_setup_unavailable" });
    expect(mocks.append).not.toHaveBeenCalled();
  });
  it("preserves delivery for a legacy destination without a setup record", async () => {
    mocks.state = null;
    mocks.append.mockResolvedValue({ ok: true });
    await expect(
      deliverGoogleSheetsFormSubmission("delivery"),
    ).resolves.toEqual({ ok: true });
    expect(mocks.append).toHaveBeenCalledOnce();
  });
  it("records an uncertain result if the lock transaction fails after Google accepted the row", async () => {
    mocks.state = null;
    mocks.append.mockResolvedValue({ ok: true });
    mocks.failAfterOperation = true;
    await expect(
      deliverGoogleSheetsFormSubmission("delivery"),
    ).resolves.toEqual({ ok: false, code: "unknown" });
    expect(mocks.statuses).toContain("unknown");
  });
  it("refuses to append if an automatic sheet header has changed", async () => {
    mocks.destination.automatic = true;
    mocks.destination.setupFingerprint = JSON.stringify({
      mappings: [{ fieldName: "nama", column: "A" }],
      fields: [{ name: "nama", label: "Nama" }],
    });
    mocks.state = {
      status: "ready",
      expectedHeaders: {
        headers: [{ column: "A", label: "Nama" }],
        retiredColumns: [],
        retiredHeaders: [],
      },
    };
    mocks.read.mockResolvedValue({ ok: true, rows: [["Berbeda"]] });
    await expect(
      deliverGoogleSheetsFormSubmission("delivery"),
    ).resolves.toEqual({ ok: false, code: "sheet_setup_unavailable" });
    expect(mocks.append).not.toHaveBeenCalled();
  });
  it("appends after the actual header is verified", async () => {
    mocks.destination.automatic = true;
    mocks.destination.setupFingerprint = JSON.stringify({
      mappings: [{ fieldName: "nama", column: "A" }],
      fields: [{ name: "nama", label: "Nama" }],
    });
    mocks.state = {
      status: "ready",
      expectedHeaders: {
        headers: [{ column: "A", label: "Nama" }],
        retiredColumns: [],
        retiredHeaders: [],
      },
    };
    mocks.read.mockResolvedValue({ ok: true, rows: [["Nama"]] });
    mocks.append.mockResolvedValue({ ok: true });
    await expect(
      deliverGoogleSheetsFormSubmission("delivery"),
    ).resolves.toEqual({ ok: true });
    expect(mocks.statuses).toContain("unknown");
    expect(mocks.append).toHaveBeenCalledOnce();
  });
});
