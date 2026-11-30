import "server-only";

import { eq } from "drizzle-orm";
import { getDatabase } from "@/lib/db/client";
import { googleSheetSetupStates } from "@/lib/db/schema";
import {
  checkGoogleSheetColumnsEmpty,
  readGoogleSheetRows,
  writeGoogleSheetHeaders,
} from "./google-sheets";
import {
  planSheetHeaders,
  sheetColumnOffset,
  type SheetHeader,
} from "./sheet-header-plan";
import { sheetDestinationKey, withSheetLock } from "./sheet-coordination";

type HeaderConfiguration = {
  headers: SheetHeader[];
  retiredColumns: string[];
  retiredHeaders: SheetHeader[];
  fingerprint: string;
};
type SetupInput = HeaderConfiguration & {
  spreadsheetId: string;
  sheetName: string;
};
type SetupResult = { ok: true } | { ok: false; code: string };

export async function prepareFormSheet(
  input: SetupInput,
): Promise<SetupResult> {
  const key = sheetDestinationKey(input.spreadsheetId, input.sheetName);
  const db = getDatabase();
  try {
    return await withSheetLock(key, true, async () => {
      const [previous] = await db
        .select()
        .from(googleSheetSetupStates)
        .where(eq(googleSheetSetupStates.destinationKey, key))
        .limit(1);
      if (
        previous &&
        previous.status !== "ready" &&
        Date.now() - previous.updatedAt.getTime() < 210_000
      )
        return { ok: false, code: "setup_uncertain" };

      let result = await readGoogleSheetRows(
        input.spreadsheetId,
        input.sheetName,
        "1:1",
      );
      if (!result.ok) return result;
      const hasHeader = (result.rows[0] ?? []).some(
        (value) => value !== undefined && value !== null && value !== "",
      );
      if (!hasHeader) {
        result = await readGoogleSheetRows(
          input.spreadsheetId,
          input.sheetName,
        );
        if (!result.ok) return result;
      }
      if (previous && previous.status !== "ready") {
        const old = previous.expectedHeaders as HeaderConfiguration;
        if (
          !old ||
          !Array.isArray(old.headers) ||
          !Array.isArray(old.retiredColumns)
        )
          return { ok: false, code: "setup_uncertain" };
        const oldPlan = planSheetHeaders(
          result.rows,
          old.headers,
          old.retiredColumns,
          old.retiredHeaders ?? [],
        );
        if (!oldPlan.ok) return { ok: false, code: "setup_uncertain" };
      }
      const plan = planSheetHeaders(
        result.rows,
        input.headers,
        input.retiredColumns,
        input.retiredHeaders,
      );
      if (!plan.ok) return plan;
      const expectedHeaders: HeaderConfiguration = {
        headers: input.headers,
        retiredColumns: input.retiredColumns,
        retiredHeaders: input.retiredHeaders,
        fingerprint: input.fingerprint,
      };
      if (plan.writes.length) {
        if (hasHeader) {
          const empty = await checkGoogleSheetColumnsEmpty(
            input.spreadsheetId,
            input.sheetName,
            plan.writes.map((write) => write.column),
          );
          if (!empty.ok) return empty;
        }
        await db
          .insert(googleSheetSetupStates)
          .values({ destinationKey: key, status: "preparing", expectedHeaders })
          .onConflictDoUpdate({
            target: googleSheetSetupStates.destinationKey,
            set: {
              status: "preparing",
              expectedHeaders,
              updatedAt: new Date(),
            },
          });
        const written = await writeGoogleSheetHeaders(
          input.spreadsheetId,
          input.sheetName,
          plan.writes,
        );
        if (!written) {
          await db
            .update(googleSheetSetupStates)
            .set({ status: "unknown", updatedAt: new Date() })
            .where(eq(googleSheetSetupStates.destinationKey, key));
          return { ok: false, code: "setup_uncertain" };
        }
        const verified = await readGoogleSheetRows(
          input.spreadsheetId,
          input.sheetName,
          "1:1",
        );
        const verification = verified.ok
          ? planSheetHeaders(
              verified.rows,
              input.headers,
              input.retiredColumns,
              input.retiredHeaders,
            )
          : null;
        if (!verification?.ok || verification.writes.length) {
          await db
            .update(googleSheetSetupStates)
            .set({ status: "unknown", updatedAt: new Date() })
            .where(eq(googleSheetSetupStates.destinationKey, key));
          return { ok: false, code: "setup_uncertain" };
        }
        if (verified.ok) result = verified;
      }
      const retiredHeaders = input.retiredColumns.map((column) => ({
        column,
        label: result.rows[0]?.[sheetColumnOffset(column)],
      }));
      if (
        retiredHeaders.some(
          (header) => typeof header.label !== "string" || !header.label,
        )
      )
        return { ok: false, code: "setup_uncertain" };
      expectedHeaders.retiredHeaders = retiredHeaders as SheetHeader[];
      await db
        .insert(googleSheetSetupStates)
        .values({ destinationKey: key, status: "ready", expectedHeaders })
        .onConflictDoUpdate({
          target: googleSheetSetupStates.destinationKey,
          set: { status: "ready", expectedHeaders, updatedAt: new Date() },
        });
      return { ok: true };
    });
  } catch {
    return { ok: false, code: "setup_busy" };
  }
}
