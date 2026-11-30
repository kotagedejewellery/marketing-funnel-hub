import "server-only";

import { and, eq, lt, or, sql } from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import {
  formSubmissionDeliveries,
  formSubmissions,
  googleSheetSetupStates,
} from "@/lib/db/schema";
import { googleSheetsDestinationSchema } from "@/modules/page-builder/schema";

import { decryptFormValues } from "./crypto";
import {
  isGoogleSheetsDeliveryRetryable,
  staleDeliveryMilliseconds,
} from "./delivery-state";
import {
  appendGoogleSheetsResponse,
  readGoogleSheetRows,
  spreadsheetId,
  type GoogleSheetsDeliveryErrorCode,
} from "./google-sheets";
import { sheetDestinationKey, withSheetLock } from "./sheet-coordination";
import {
  isSheetSetupCompatible,
  planSheetHeaders,
  type SheetHeader,
} from "./sheet-header-plan";

export type FormDeliveryResult =
  | { ok: true }
  | {
      ok: false;
      code: "not_found" | "busy" | GoogleSheetsDeliveryErrorCode;
    };

export async function deliverGoogleSheetsFormSubmission(
  deliveryId: string,
): Promise<FormDeliveryResult> {
  const db = getDatabase();
  const now = new Date();
  const staleAt = new Date(now.getTime() - staleDeliveryMilliseconds);
  const [delivery] = await db
    .update(formSubmissionDeliveries)
    .set({
      status: "delivering",
      attemptCount: sql`${formSubmissionDeliveries.attemptCount} + 1`,
      lastAttemptAt: now,
      errorCode: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(formSubmissionDeliveries.id, deliveryId),
        eq(formSubmissionDeliveries.provider, "google_sheets"),
        or(
          eq(formSubmissionDeliveries.status, "pending"),
          eq(formSubmissionDeliveries.status, "failed"),
          and(
            eq(formSubmissionDeliveries.status, "delivering"),
            lt(formSubmissionDeliveries.lastAttemptAt, staleAt),
          ),
        ),
      ),
    )
    .returning({
      submissionId: formSubmissionDeliveries.submissionId,
      destination: formSubmissionDeliveries.destination,
    });
  if (!delivery) return { ok: false, code: "busy" };

  const [submission] = await db
    .select({ valuesEncrypted: formSubmissions.valuesEncrypted })
    .from(formSubmissions)
    .where(eq(formSubmissions.id, delivery.submissionId))
    .limit(1);
  if (!submission)
    return updateDelivery(deliveryId, { ok: false, code: "configuration" });

  const destination = googleSheetsDestinationSchema.safeParse(
    delivery.destination,
  );
  let values: Record<string, string | boolean>;
  try {
    values = decryptFormValues(submission.valuesEncrypted);
  } catch {
    return updateDelivery(deliveryId, { ok: false, code: "configuration" });
  }
  if (!destination.success)
    return updateDelivery(deliveryId, { ok: false, code: "configuration" });

  const id = spreadsheetId(destination.data);
  if (!id)
    return updateDelivery(deliveryId, { ok: false, code: "configuration" });
  const key = sheetDestinationKey(id, destination.data.sheetName);
  let appendStarted = false;
  const result = await withSheetLock(key, false, async () => {
    const [state] = await db
      .select({
        status: googleSheetSetupStates.status,
        expectedHeaders: googleSheetSetupStates.expectedHeaders,
      })
      .from(googleSheetSetupStates)
      .where(eq(googleSheetSetupStates.destinationKey, key))
      .limit(1);
    const expected = state?.expectedHeaders as
      | {
          headers?: SheetHeader[];
          retiredColumns?: string[];
          retiredHeaders?: SheetHeader[];
        }
      | undefined;
    if (
      (state && state.status !== "ready") ||
      (destination.data.automatic &&
        (!state ||
          !isSheetSetupCompatible(destination.data.setupFingerprint, expected)))
    )
      return { ok: false as const, code: "sheet_setup_unavailable" as const };
    if (
      destination.data.automatic &&
      expected?.headers &&
      expected.retiredColumns
    ) {
      const actual = await readGoogleSheetRows(
        id,
        destination.data.sheetName,
        "1:1",
      );
      if (!actual.ok)
        return {
          ok: false as const,
          code:
            actual.code === "unknown" || actual.code === "sheet_too_large"
              ? ("provider_unavailable" as const)
              : actual.code,
        };
      const plan = planSheetHeaders(
        actual.rows,
        expected.headers,
        expected.retiredColumns,
        expected.retiredHeaders,
      );
      if (!plan.ok || plan.writes.length)
        return { ok: false as const, code: "sheet_setup_unavailable" as const };
    }
    const [claimed] = await db
      .update(formSubmissionDeliveries)
      .set({ status: "unknown", errorCode: "unknown", updatedAt: new Date() })
      .where(
        and(
          eq(formSubmissionDeliveries.id, deliveryId),
          eq(formSubmissionDeliveries.status, "delivering"),
        ),
      )
      .returning({ id: formSubmissionDeliveries.id });
    if (!claimed) return { ok: false as const, code: "unknown" as const };
    appendStarted = true;
    return appendGoogleSheetsResponse({ ...destination.data, values });
  }).catch((error: unknown) => ({
    ok: false as const,
    code: appendStarted
      ? ("unknown" as const)
      : error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "55P03"
        ? ("sheet_setup_unavailable" as const)
        : ("provider_unavailable" as const),
  }));
  return updateDelivery(deliveryId, result);
}

export { isGoogleSheetsDeliveryRetryable };

export async function retryFailedGoogleSheetsFormSubmission(
  submissionId: string,
): Promise<FormDeliveryResult> {
  const [delivery] = await getDatabase()
    .select({ id: formSubmissionDeliveries.id })
    .from(formSubmissionDeliveries)
    .where(
      and(
        eq(formSubmissionDeliveries.submissionId, submissionId),
        eq(formSubmissionDeliveries.provider, "google_sheets"),
        or(
          eq(formSubmissionDeliveries.status, "pending"),
          eq(formSubmissionDeliveries.status, "failed"),
          and(
            eq(formSubmissionDeliveries.status, "delivering"),
            lt(
              formSubmissionDeliveries.lastAttemptAt,
              new Date(Date.now() - staleDeliveryMilliseconds),
            ),
          ),
        ),
      ),
    )
    .limit(1);
  if (!delivery) return { ok: false, code: "not_found" };
  return deliverGoogleSheetsFormSubmission(delivery.id);
}

async function updateDelivery(
  deliveryId: string,
  result: Exclude<
    FormDeliveryResult,
    { ok: false; code: "not_found" | "busy" }
  >,
) {
  const now = new Date();
  await getDatabase()
    .update(formSubmissionDeliveries)
    .set({
      status: result.ok
        ? "delivered"
        : result.code === "unknown"
          ? "unknown"
          : "failed",
      deliveredAt: result.ok ? now : null,
      errorCode: result.ok ? null : result.code,
      updatedAt: now,
    })
    .where(
      and(
        eq(formSubmissionDeliveries.id, deliveryId),
        or(
          eq(formSubmissionDeliveries.status, "delivering"),
          eq(formSubmissionDeliveries.status, "unknown"),
        ),
      ),
    );
  return result;
}
