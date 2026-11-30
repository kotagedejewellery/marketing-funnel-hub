import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./google-sheets", () => ({
  readGoogleSheetRows: mocks.read,
  writeGoogleSheetHeaders: mocks.write,
  checkGoogleSheetColumnsEmpty: vi.fn().mockResolvedValue({ ok: true }),
}));
import { getDatabase } from "@/lib/db/client";
import { googleSheetSetupStates } from "@/lib/db/schema";
import { sheetDestinationKey } from "./sheet-coordination";
import { prepareFormSheet } from "./sheet-setup";

describe("persistent sheet setup", () => {
  it("keeps an uncertain write blocked in PostgreSQL", async () => {
    const spreadsheetId = `test${randomUUID().replaceAll("-", "")}`;
    const sheetName = "Integration";
    const key = sheetDestinationKey(spreadsheetId, sheetName);
    const db = getDatabase();
    mocks.read.mockResolvedValue({ ok: true, rows: [] });
    mocks.write.mockResolvedValue(false);
    try {
      await expect(
        prepareFormSheet({
          spreadsheetId,
          sheetName,
          headers: [{ column: "A", label: "Nama" }],
          retiredColumns: [],
          retiredHeaders: [],
          fingerprint: "test",
        }),
      ).resolves.toEqual({ ok: false, code: "setup_uncertain" });
      const rows = await db
        .select()
        .from(googleSheetSetupStates)
        .where(eq(googleSheetSetupStates.destinationKey, key));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.status).toBe("unknown");
      expect(rows[0]?.expectedHeaders).toMatchObject({ fingerprint: "test" });
    } finally {
      await db
        .delete(googleSheetSetupStates)
        .where(eq(googleSheetSetupStates.destinationKey, key));
    }
  });
});
