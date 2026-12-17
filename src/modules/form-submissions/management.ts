import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  TransactionRollbackError,
  type SQL,
} from "drizzle-orm";
import * as z from "zod";

import { getDatabase } from "@/lib/db/client";
import {
  auditLogs,
  branches,
  branchPageBuilderLayouts,
  formSubmissionDeliveries,
  formSubmissions,
  productBranches,
  products,
} from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/access";
import {
  pageBuilderBlocksSchema,
  pageBuilderFormFieldSchema,
} from "@/modules/page-builder/schema";

import {
  decryptFormValues,
  encryptFormValues,
  hashFormContactForSearch,
} from "./crypto";
import {
  isGoogleSheetsDeliveryRetryable,
  staleDeliveryMilliseconds,
} from "./delivery-state";

const pageSize = 50;
const identityBackfillBatchSize = 100;
const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}, "Tanggal tidak valid.");
const searchSchema = z
  .object({
    branchId: z.union([z.uuid(), z.literal("")]).optional(),
    formId: z.union([z.uuid(), z.literal("")]).optional(),
    productBranchId: z.union([z.uuid(), z.literal("")]).optional(),
    start: z.union([dateSchema, z.literal("")]).optional(),
    end: z.union([dateSchema, z.literal("")]).optional(),
    whatsappStatus: z
      .union([z.enum(["continued", "auto", "pending"]), z.literal("")])
      .optional(),
    sheetsStatus: z
      .union([z.literal("needs_review"), z.literal("")])
      .optional(),
    cursor: z.string().min(1).max(256).optional(),
    page: z.coerce.number().int().positive().max(10_000).optional(),
  })
  .superRefine((value, context) => {
    if (value.start && value.end && value.start > value.end)
      context.addIssue({
        code: "custom",
        message: "Rentang tanggal tidak valid.",
      });
  });

export type FormResponseFilters = {
  branchId: string | null;
  formId: string | null;
  productBranchId: string | null;
  start: string | null;
  end: string | null;
  /** `auto`: opened automatically and never clicked, per the stored setting. */
  whatsappStatus: "continued" | "auto" | "pending" | null;
  /** `needs_review`: the Google Sheets copy failed, is uncertain, or stalled. */
  sheetsStatus: "needs_review" | null;
  cursor: string | null;
  page: number;
};

type ResponseCursor = { submittedAt: Date; id: string };

function parseCursor(value: string | null): ResponseCursor | null {
  if (!value) return null;
  try {
    const [submittedAt, id] = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as [unknown, unknown];
    const date = new Date(String(submittedAt));
    if (!z.uuid().safeParse(id).success || Number.isNaN(date.getTime()))
      return null;
    return { submittedAt: date, id: String(id) };
  } catch {
    return null;
  }
}

function responseCursor(row: { submittedAt: Date; id: string }) {
  return Buffer.from(
    JSON.stringify([row.submittedAt.toISOString(), row.id]),
  ).toString("base64url");
}

type QueryInput = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function filterInput(input: QueryInput) {
  return {
    branchId: firstValue(input.branchId),
    formId: firstValue(input.formId),
    productBranchId: firstValue(input.productBranchId),
    start: firstValue(input.start),
    end: firstValue(input.end),
    whatsappStatus: firstValue(input.whatsappStatus),
    sheetsStatus: firstValue(input.sheetsStatus),
    cursor: firstValue(input.cursor),
    page: firstValue(input.page),
  };
}

export function hasValidFormResponseFilters(input: QueryInput) {
  return searchSchema.safeParse(filterInput(input)).success;
}

export function parseFormResponseFilters(
  input: QueryInput,
): FormResponseFilters {
  const parsed = searchSchema.safeParse(filterInput(input));
  const value = parsed.success ? parsed.data : searchSchema.parse({});
  return {
    branchId: value.branchId || null,
    formId: value.formId || null,
    productBranchId: value.productBranchId || null,
    start: value.start || null,
    end: value.end || null,
    whatsappStatus: value.whatsappStatus || null,
    sheetsStatus: value.sheetsStatus || null,
    cursor: value.cursor || null,
    page: 1,
  };
}

function jakartaStart(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1, 17));
}

function identitySummary(value: string | null) {
  if (!value) return null;
  try {
    const summary = decryptFormValues(value);
    const name = typeof summary.name === "string" ? summary.name.trim() : "";
    const contact =
      typeof summary.contact === "string" ? summary.contact.trim() : "";
    return { name: name || null, contact: maskContact(contact) };
  } catch {
    return null;
  }
}

function maskContact(value: string) {
  if (!value) return null;
  const [local, domain] = value.split("@");
  if (domain) return `${local.slice(0, 2)}••@${domain}`;
  if (value.length <= 4) return "••••";
  return `${value.slice(0, 3)}••••${value.slice(-4)}`;
}

// The setting stored with the response; a response saved before it was
// recorded counts as not opened automatically.
const autoOpenedSnapshot = sql<boolean>`(${formSubmissions.formSchema} -> 'autoWhatsapp') = 'true'::jsonb`;

function conditions(filters: FormResponseFilters) {
  const result: SQL[] = [];
  if (filters.branchId)
    result.push(eq(formSubmissions.branchId, filters.branchId));
  if (filters.formId)
    result.push(eq(formSubmissions.formBlockId, filters.formId));
  if (filters.productBranchId)
    result.push(eq(formSubmissions.productBranchId, filters.productBranchId));
  if (filters.start)
    result.push(gte(formSubmissions.submittedAt, jakartaStart(filters.start)));
  if (filters.end) {
    const end = jakartaStart(filters.end);
    end.setUTCDate(end.getUTCDate() + 1);
    result.push(lt(formSubmissions.submittedAt, end));
  }
  if (filters.whatsappStatus === "continued")
    result.push(isNotNull(formSubmissions.whatsappContinuedAt));
  if (filters.whatsappStatus === "auto")
    result.push(
      isNull(formSubmissions.whatsappContinuedAt),
      autoOpenedSnapshot,
    );
  if (filters.whatsappStatus === "pending")
    result.push(
      isNull(formSubmissions.whatsappContinuedAt),
      sql`(${autoOpenedSnapshot}) is not true`,
    );
  if (filters.sheetsStatus === "needs_review")
    result.push(needsGoogleSheetsReview);
  return result;
}

/**
 * A response whose Google Sheets copy needs an admin: it failed, its result is
 * uncertain, or it stalled (never ran after the response, or an attempt hung).
 */
const needsGoogleSheetsReview = sql`exists (
  select 1 from ${formSubmissionDeliveries}
  where ${formSubmissionDeliveries.submissionId} = ${formSubmissions.id}
    and ${formSubmissionDeliveries.provider} = 'google_sheets'
    and (
      ${formSubmissionDeliveries.status} in ('failed', 'unknown')
      or (${formSubmissionDeliveries.status} = 'pending'
        and ${formSubmissionDeliveries.createdAt} < now() - interval '15 minutes')
      or (${formSubmissionDeliveries.status} = 'delivering'
        and ${formSubmissionDeliveries.lastAttemptAt}
          < now() - make_interval(secs => ${staleDeliveryMilliseconds / 1000}))
    )
)`;

/** How many responses need a Google Sheets review, for navigation badges. */
export async function countFormResponsesNeedingSheetsReview() {
  await requireAdmin();
  const [row] = await getDatabase()
    .select({ value: count() })
    .from(formSubmissions)
    .where(needsGoogleSheetsReview);
  return row?.value ?? 0;
}

async function responseRows(
  filters: FormResponseFilters,
  limit: number,
  contactSearchHash?: string,
) {
  const cursor = parseCursor(filters.cursor);
  const where = and(
    ...conditions(filters),
    ...(contactSearchHash
      ? [eq(formSubmissions.contactSearchHash, contactSearchHash)]
      : []),
    ...(cursor
      ? [
          or(
            lt(formSubmissions.submittedAt, cursor.submittedAt),
            and(
              eq(formSubmissions.submittedAt, cursor.submittedAt),
              lt(formSubmissions.id, cursor.id),
            ),
          ),
        ]
      : []),
  );
  return getDatabase()
    .select({
      id: formSubmissions.id,
      submittedAt: formSubmissions.submittedAt,
      whatsappContinuedAt: formSubmissions.whatsappContinuedAt,
      formTitle: formSubmissions.formTitle,
      formBlockId: formSubmissions.formBlockId,
      autoWhatsappSnapshot: sql<
        boolean | null
      >`(${formSubmissions.formSchema}->>'autoWhatsapp')::boolean`,
      identitySummaryEncrypted: formSubmissions.identitySummaryEncrypted,
      googleSheetsStatus: formSubmissionDeliveries.status,
      googleSheetsErrorCode: formSubmissionDeliveries.errorCode,
      googleSheetsLastAttemptAt: formSubmissionDeliveries.lastAttemptAt,
      branchId: branches.id,
      branchName: branches.name,
      productBranchId: productBranches.id,
      productName: products.name,
    })
    .from(formSubmissions)
    .innerJoin(branches, eq(formSubmissions.branchId, branches.id))
    .innerJoin(
      productBranches,
      eq(formSubmissions.productBranchId, productBranches.id),
    )
    .innerJoin(products, eq(productBranches.productId, products.id))
    .leftJoin(
      formSubmissionDeliveries,
      and(
        eq(formSubmissionDeliveries.submissionId, formSubmissions.id),
        eq(formSubmissionDeliveries.provider, "google_sheets"),
      ),
    )
    .where(where)
    .orderBy(desc(formSubmissions.submittedAt), desc(formSubmissions.id))
    .limit(limit + 1);
}

function responseRowWithIdentity(
  row: Awaited<ReturnType<typeof responseRows>>[number],
  layout: ResponseLayout | undefined,
  identityConfiguration?:
    "needs_setup" | "needs_publish" | "ready" | "form_removed",
) {
  const {
    identitySummaryEncrypted,
    googleSheetsLastAttemptAt,
    autoWhatsappSnapshot,
    ...metadata
  } = row;
  return {
    ...metadata,
    whatsappAutoOpened: responseAutoOpensWhatsapp(
      { autoWhatsapp: autoWhatsappSnapshot ?? undefined },
      layout,
      row.formBlockId,
    ),
    hasIdentitySummary: identitySummaryEncrypted !== null,
    identity: identitySummary(identitySummaryEncrypted),
    identityConfiguration,
    googleSheetsRetryable: isGoogleSheetsDeliveryRetryable(
      metadata.googleSheetsStatus,
      googleSheetsLastAttemptAt,
    ),
  };
}

function hasFormBlock(blocks: unknown, formBlockId: string) {
  const parsed = pageBuilderBlocksSchema.safeParse(blocks);
  return (
    parsed.success &&
    parsed.data.some(
      (block) => block.type === "form" && block.id === formBlockId,
    )
  );
}

function hasConfiguredResponseIdentity(blocks: unknown, formBlockId: string) {
  const parsed = pageBuilderBlocksSchema.safeParse(blocks);
  if (!parsed.success) return false;
  const form = parsed.data.find(
    (block): block is Extract<(typeof parsed.data)[number], { type: "form" }> =>
      block.type === "form" && block.id === formBlockId,
  );
  return Boolean(
    form?.responseIdentity?.nameField || form?.responseIdentity?.contactField,
  );
}

type ResponseLayout = { publishedBlocks: unknown; draftBlocks: unknown };

/**
 * Whether the Form opened WhatsApp by itself after this response. The setting
 * saved with the response wins; older responses use the live Form's setting.
 */
export function responseAutoOpensWhatsapp(
  formSchema: { autoWhatsapp?: unknown },
  layout: ResponseLayout | undefined,
  formBlockId: string,
) {
  if (typeof formSchema.autoWhatsapp === "boolean")
    return formSchema.autoWhatsapp;
  const parsed = pageBuilderBlocksSchema.safeParse(layout?.publishedBlocks);
  if (!parsed.success) return false;
  return parsed.data.some(
    (block) =>
      block.type === "form" &&
      block.id === formBlockId &&
      block.autoWhatsapp === true,
  );
}

async function responseLayouts(branchIds: string[]) {
  const rows = branchIds.length
    ? await getDatabase()
        .select({
          branchId: branchPageBuilderLayouts.branchId,
          draftBlocks: branchPageBuilderLayouts.draftBlocks,
          publishedBlocks: branchPageBuilderLayouts.publishedBlocks,
        })
        .from(branchPageBuilderLayouts)
        .where(inArray(branchPageBuilderLayouts.branchId, branchIds))
    : [];
  return new Map(rows.map((layout) => [layout.branchId, layout]));
}

/** What the response list should offer for a Form's identity mapping. */
export function responseIdentityConfiguration(
  layout: { publishedBlocks: unknown; draftBlocks: unknown } | undefined,
  formBlockId: string,
) {
  if (hasConfiguredResponseIdentity(layout?.publishedBlocks, formBlockId))
    return "ready";
  if (hasConfiguredResponseIdentity(layout?.draftBlocks, formBlockId))
    return "needs_publish";
  if (
    hasFormBlock(layout?.publishedBlocks, formBlockId) ||
    hasFormBlock(layout?.draftBlocks, formBlockId)
  )
    return "needs_setup";
  return "form_removed";
}

export async function searchFormResponsesByContact(contact: string) {
  await requireAdmin();
  const contactSearchHash = hashFormContactForSearch(contact);
  if (!contactSearchHash) return [];
  const rows = await responseRows(
    parseFormResponseFilters({}),
    pageSize,
    contactSearchHash,
  );
  const layouts = await responseLayouts([
    ...new Set(rows.map((row) => row.branchId)),
  ]);
  return rows.map((row) =>
    responseRowWithIdentity(row, layouts.get(row.branchId)),
  );
}

export async function getFormResponseManagement(filters: FormResponseFilters) {
  await requireAdmin();
  const db = getDatabase();
  const where = and(...conditions(filters));
  const summaryFilters = { ...filters, whatsappStatus: null };
  const summaryWhere = and(...conditions(summaryFilters));
  const [
    totalRow,
    summaryTotalRow,
    continuedRow,
    autoOpenedRow,
    branchRows,
    formRows,
    productRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(formSubmissions).where(where),
    db.select({ value: count() }).from(formSubmissions).where(summaryWhere),
    db
      .select({ value: count() })
      .from(formSubmissions)
      .where(and(summaryWhere, isNotNull(formSubmissions.whatsappContinuedAt))),
    db
      .select({ value: count() })
      .from(formSubmissions)
      .where(
        and(
          summaryWhere,
          isNull(formSubmissions.whatsappContinuedAt),
          autoOpenedSnapshot,
        ),
      ),
    db
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .orderBy(asc(branches.name)),
    db
      .selectDistinctOn([formSubmissions.formBlockId], {
        id: formSubmissions.formBlockId,
        title: formSubmissions.formTitle,
      })
      .from(formSubmissions)
      .orderBy(
        asc(formSubmissions.formBlockId),
        desc(formSubmissions.submittedAt),
      ),
    db
      .select({
        id: productBranches.id,
        productName: products.name,
        branchName: branches.name,
      })
      .from(productBranches)
      .innerJoin(products, eq(productBranches.productId, products.id))
      .innerJoin(branches, eq(productBranches.branchId, branches.id))
      .orderBy(asc(products.name), asc(branches.name)),
  ]);
  const total = totalRow[0]?.value ?? 0;
  const rawRows = await responseRows(filters, pageSize);
  const pageRows = rawRows.slice(0, pageSize);
  const layoutsByBranch = await responseLayouts([
    ...new Set(pageRows.map((row) => row.branchId)),
  ]);
  const rows = pageRows.map((row) => {
    const layout = layoutsByBranch.get(row.branchId);
    const identityConfiguration = responseIdentityConfiguration(
      layout,
      row.formBlockId,
    );
    return responseRowWithIdentity(row, layout, identityConfiguration);
  });
  return {
    filters,
    total,
    summary: {
      submitted: Number(summaryTotalRow[0]?.value ?? 0),
      continued: Number(continuedRow[0]?.value ?? 0),
      autoOpened: Number(autoOpenedRow[0]?.value ?? 0),
    },
    nextCursor:
      rawRows.length > pageSize ? responseCursor(rawRows[pageSize - 1]) : null,
    rows,
    branches: branchRows,
    forms: formRows.sort((left, right) =>
      left.title.localeCompare(right.title, "id"),
    ),
    products: productRows,
  };
}

export async function getFormResponseExportRows(filters: FormResponseFilters) {
  await requireAdmin();
  const where = and(...conditions(filters));
  return getDatabase()
    .select({
      id: formSubmissions.id,
      submittedAt: formSubmissions.submittedAt,
      whatsappContinuedAt: formSubmissions.whatsappContinuedAt,
      whatsappAutoOpened: sql<boolean>`coalesce(${autoOpenedSnapshot}, false)`,
      formTitle: formSubmissions.formTitle,
      formSchema: formSubmissions.formSchema,
      valuesEncrypted: formSubmissions.valuesEncrypted,
      branchName: branches.name,
      productName: products.name,
    })
    .from(formSubmissions)
    .innerJoin(branches, eq(formSubmissions.branchId, branches.id))
    .innerJoin(
      productBranches,
      eq(formSubmissions.productBranchId, productBranches.id),
    )
    .innerJoin(products, eq(productBranches.productId, products.id))
    .where(where)
    .orderBy(asc(formSubmissions.submittedAt), asc(formSubmissions.id))
    .limit(1_000);
}

export async function getFormResponseDetail(id: string) {
  const profile = await requireAdmin();
  const db = getDatabase();
  const [row] = await db
    .select({
      id: formSubmissions.id,
      formTitle: formSubmissions.formTitle,
      formSchema: formSubmissions.formSchema,
      valuesEncrypted: formSubmissions.valuesEncrypted,
    })
    .from(formSubmissions)
    .where(eq(formSubmissions.id, id))
    .limit(1);
  if (!row) return null;
  // Opening a response reveals customer answers: record who looked, never what.
  await db.insert(auditLogs).values({
    adminId: profile.id,
    action: "view",
    entityType: "form_submissions",
    entityId: row.id,
    changes: null,
  });
  const fields =
    pageBuilderFormFieldSchema
      .array()
      .safeParse((row.formSchema as { fields?: unknown }).fields).data ?? [];
  try {
    const values = decryptFormValues(row.valuesEncrypted);
    return {
      id: row.id,
      title: row.formTitle,
      decryptable: true,
      values: fields.map((field) => ({
        label: field.label,
        value: String(values[field.name] ?? ""),
      })),
    };
  } catch {
    return { id: row.id, title: row.formTitle, decryptable: false, values: [] };
  }
}

export const formResponseDeleteLimit = 50;

/**
 * Permanently deletes test, spam, or customer-requested responses. All or
 * nothing: if any selected response is already gone, nothing is deleted.
 * Their Google Sheets delivery status cascades; rows already appended to a
 * spreadsheet stay there. The audit records who deleted which ids, never the
 * answers.
 */
export async function deleteFormResponses(ids: string[]) {
  const profile = await requireAdmin();
  const uniqueIds = [...new Set(ids)];
  return getDatabase()
    .transaction(async (tx) => {
      const deleted = await tx
        .delete(formSubmissions)
        .where(inArray(formSubmissions.id, uniqueIds))
        .returning({ id: formSubmissions.id });
      if (deleted.length !== uniqueIds.length) {
        tx.rollback();
      }
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "delete",
        entityType: "form_submissions",
        entityId: uniqueIds.length === 1 ? uniqueIds[0] : null,
        changes: { deletedCount: deleted.length, ids: uniqueIds },
      });
      return { ok: true as const, deleted: deleted.length };
    })
    .catch((error: unknown) => {
      if (error instanceof TransactionRollbackError)
        return { ok: false as const, code: "not_found" };
      throw error;
    });
}

const identityBackfillSchema = z.object({
  branchId: z.uuid(),
  formId: z.uuid(),
  cursor: z.string().min(1).max(256).optional(),
});

function readableIdentityValue(
  values: Record<string, unknown>,
  fieldName: string | undefined,
) {
  if (!fieldName) return "";
  const value = values[fieldName];
  return typeof value === "string" ? value.trim() : "";
}

export async function backfillFormResponseIdentity(input: unknown) {
  const parsedInput = identityBackfillSchema.safeParse(input);
  if (!parsedInput.success)
    return { ok: false as const, code: "invalid_input" };

  const profile = await requireAdmin();
  const { branchId, formId, cursor: cursorValue } = parsedInput.data;
  const cursor = cursorValue ? parseCursor(cursorValue) : null;
  if (cursorValue && !cursor)
    return { ok: false as const, code: "invalid_cursor" };
  const db = getDatabase();
  const [layout] = await db
    .select({ publishedBlocks: branchPageBuilderLayouts.publishedBlocks })
    .from(branchPageBuilderLayouts)
    .where(eq(branchPageBuilderLayouts.branchId, branchId))
    .limit(1);
  const publishedBlocks = pageBuilderBlocksSchema.safeParse(
    layout?.publishedBlocks,
  );
  const form = publishedBlocks.success
    ? publishedBlocks.data.find(
        (
          block,
        ): block is Extract<
          (typeof publishedBlocks.data)[number],
          { type: "form" }
        > => block.type === "form" && block.id === formId,
      )
    : null;
  const identity = form?.responseIdentity;
  if (!identity?.nameField && !identity?.contactField)
    return { ok: false as const, code: "identity_not_configured" };

  const candidates = await db
    .select({
      id: formSubmissions.id,
      submittedAt: formSubmissions.submittedAt,
      formSchema: formSubmissions.formSchema,
      valuesEncrypted: formSubmissions.valuesEncrypted,
    })
    .from(formSubmissions)
    .where(
      and(
        eq(formSubmissions.branchId, branchId),
        eq(formSubmissions.formBlockId, formId),
        isNull(formSubmissions.identitySummaryEncrypted),
        ...(cursor
          ? [
              or(
                lt(formSubmissions.submittedAt, cursor.submittedAt),
                and(
                  eq(formSubmissions.submittedAt, cursor.submittedAt),
                  lt(formSubmissions.id, cursor.id),
                ),
              ),
            ]
          : []),
      ),
    )
    .orderBy(desc(formSubmissions.submittedAt), desc(formSubmissions.id))
    .limit(identityBackfillBatchSize + 1);
  const rows = candidates.slice(0, identityBackfillBatchSize);
  const nextCursor =
    candidates.length > identityBackfillBatchSize
      ? responseCursor(rows[rows.length - 1])
      : null;

  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    const fields = pageBuilderFormFieldSchema
      .array()
      .safeParse((row.formSchema as { fields?: unknown }).fields);
    if (!fields.success) {
      skipped += 1;
      continue;
    }
    const nameField = fields.data.find(
      (field) => field.name === identity?.nameField && field.type === "text",
    );
    const contactField = fields.data.find(
      (field) =>
        field.name === identity?.contactField &&
        ["text", "tel", "email"].includes(field.type),
    );
    if (
      (identity?.nameField && !nameField) ||
      (identity?.contactField && !contactField)
    ) {
      skipped += 1;
      continue;
    }

    let name: string;
    let contact: string;
    let encryptedSummary: string;
    let contactSearchHash: string | null;
    try {
      const values = decryptFormValues(row.valuesEncrypted);
      name = readableIdentityValue(values, identity?.nameField);
      contact = readableIdentityValue(values, identity?.contactField);
      if (!name && !contact) {
        skipped += 1;
        continue;
      }
      encryptedSummary = encryptFormValues({ name, contact });
      contactSearchHash = hashFormContactForSearch(contact);
    } catch {
      // Historical encryption failures must not block the rest of the batch.
      skipped += 1;
      continue;
    }
    const changed = await db
      .update(formSubmissions)
      .set({
        identitySummaryEncrypted: encryptedSummary,
        contactSearchHash,
      })
      .where(
        and(
          eq(formSubmissions.id, row.id),
          isNull(formSubmissions.identitySummaryEncrypted),
        ),
      )
      .returning({ id: formSubmissions.id });
    updated += changed.length;
  }

  await db.insert(auditLogs).values({
    adminId: profile.id,
    action: "backfill",
    entityType: "form_submission_identity",
    entityId: formId,
    changes: {
      branchId,
      updated,
      skipped,
      batchSize: identityBackfillBatchSize,
    },
  });
  return {
    ok: true as const,
    updated,
    skipped,
    nextCursor,
  };
}
