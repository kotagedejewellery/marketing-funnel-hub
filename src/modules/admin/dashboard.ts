import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  ne,
  sql,
  type AnyColumn,
} from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import {
  adminProfiles,
  auditLogs,
  branchGoogleReviews,
  branchReviewSources,
  branches,
  campaigns,
  contentSections,
  events,
  faqs,
  formSubmissions,
  galleryItems,
  links,
  productBranches,
  products,
  siteSettings,
} from "@/lib/db/schema";
import { countFormResponsesNeedingSheetsReview } from "@/modules/form-submissions/management";

import { requireAdmin } from "./access";
import {
  branchPageUrl,
  eventNames,
  resolveAnalyticsDateRange,
  rootPageUrl,
  type EventTotals,
} from "./tracking/data";

type RecentChange = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: Date;
};

/**
 * Builder autosave writes one audit row per save; consecutive rows for the
 * same action on the same record are shown once, newest first.
 */
export function collapseRepeatedChanges<T extends RecentChange>(
  rows: T[],
  limit: number,
) {
  const collapsed: T[] = [];
  for (const [index, row] of rows.entries()) {
    const previous = rows[index - 1];
    if (
      previous &&
      previous.action === row.action &&
      previous.entityType === row.entityType &&
      previous.entityId === row.entityId
    )
      continue;
    collapsed.push(row);
    if (collapsed.length === limit) break;
  }
  return collapsed;
}

/** Audit entity types whose `entityId` is the branch the change belongs to. */
const branchEntityTypes = [
  "branches",
  // Branch logo uploads were recorded as "branchs" before 17 Dec 2026.
  "branchs",
  "branch_page",
  "branch_page_builder",
  "branch_meta_tracking_configs",
];

/** Audit entity types stored in a table with its own branch. */
const branchScopedTables = {
  campaigns: [campaigns, campaigns.id, campaigns.branchId],
  content_sections: [
    contentSections,
    contentSections.id,
    contentSections.branchId,
  ],
  faqs: [faqs, faqs.id, faqs.branchId],
  gallery_items: [galleryItems, galleryItems.id, galleryItems.branchId],
  links: [links, links.id, links.branchId],
  product_branches: [
    productBranches,
    productBranches.id,
    productBranches.branchId,
  ],
  branch_review_sources: [
    branchReviewSources,
    branchReviewSources.id,
    branchReviewSources.branchId,
  ],
  branch_google_reviews: [
    branchGoogleReviews,
    branchGoogleReviews.id,
    branchGoogleReviews.branchId,
  ],
} as const;

// The branch a change belongs to: the entity itself, the branch of the
// entity's row, or (for a deleted row) the branch the audit entry recorded.
const auditBranchId = sql`coalesce(
  case when ${inArray(auditLogs.entityType, branchEntityTypes)} then ${auditLogs.entityId}::text end,
  case ${auditLogs.entityType} ${sql.join(
    Object.entries(branchScopedTables).map(
      ([entityType, [table, id, branchId]]) =>
        sql`when ${entityType} then (select ${branchId}::text from ${table} where ${id} = ${auditLogs.entityId})`,
    ),
    sql` `,
  )} end,
  ${auditLogs.changes}->>'branchId'
)`;

type WeekTotals = EventTotals & { responses: number };

function emptyWeek(): WeekTotals {
  return { PageView: 0, Contact: 0, LinkClick: 0, responses: 0 };
}

export async function getAdminDashboard() {
  const profile = await requireAdmin();
  const db = getDatabase();
  // The same "7 hari terakhir" window Analytics uses, so the numbers match.
  const week = resolveAnalyticsDateRange({
    range: "7",
    start: null,
    end: null,
  });
  const previousStart = new Date(
    week.start.getTime() - (week.endExclusive.getTime() - week.start.getTime()),
  );
  const period = (column: AnyColumn) =>
    sql<
      "current" | "previous"
    >`case when ${column} >= ${week.start.toISOString()}::timestamptz then 'current' else 'previous' end`;
  const eventPeriod = period(events.eventTime);
  const responsePeriod = period(formSubmissions.submittedAt);
  const [
    settings,
    buttonCount,
    pageRows,
    pageEventRows,
    eventRows,
    responseRows,
    sheetsReview,
    recentChanges,
  ] = await Promise.all([
    db
      .select({ defaultLinkBioBranchId: siteSettings.defaultLinkBioBranchId })
      .from(siteSettings)
      .limit(1),
    db
      .select({ value: count() })
      .from(productBranches)
      .innerJoin(products, eq(productBranches.productId, products.id))
      .innerJoin(branches, eq(productBranches.branchId, branches.id))
      .where(
        and(
          eq(productBranches.isActive, true),
          eq(products.isActive, true),
          eq(branches.isActive, true),
        ),
      ),
    db
      .select({
        id: branches.id,
        name: branches.name,
        slug: branches.slug,
        isActive: branches.isActive,
      })
      .from(branches)
      .orderBy(asc(branches.sortOrder), asc(branches.name)),
    // PageView carries no branch: like Analytics, its page URL names the page.
    db
      .select({
        eventName: events.eventName,
        branchId: events.branchId,
        pageUrl: sql<
          string | null
        >`case when ${events.branchId} is null then ${events.pageUrl} end`,
        value: count(),
      })
      .from(events)
      .where(
        and(
          inArray(events.eventName, ["PageView", "Contact"]),
          gte(events.eventTime, week.start),
          lt(events.eventTime, week.endExclusive),
        ),
      )
      .groupBy(events.eventName, events.branchId, sql`3`),
    db
      .select({
        eventName: events.eventName,
        period: eventPeriod,
        value: count(),
      })
      .from(events)
      .where(
        and(
          inArray(events.eventName, [...eventNames]),
          gte(events.eventTime, previousStart),
          lt(events.eventTime, week.endExclusive),
        ),
      )
      .groupBy(
        events.eventName,
        // By position: the period's date is a bound parameter, so repeating
        // the expression would not match the selected column.
        sql`2`,
      ),
    db
      .select({ period: responsePeriod, value: count() })
      .from(formSubmissions)
      .where(
        and(
          gte(formSubmissions.submittedAt, previousStart),
          lt(formSubmissions.submittedAt, week.endExclusive),
        ),
      )
      .groupBy(sql`1`),
    countFormResponsesNeedingSheetsReview(),
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        createdAt: auditLogs.createdAt,
        adminName: adminProfiles.displayName,
        branchId: branches.id,
        branchName: branches.name,
      })
      .from(auditLogs)
      .leftJoin(adminProfiles, eq(auditLogs.adminId, adminProfiles.id))
      .leftJoin(branches, sql`${branches.id}::text = ${auditBranchId}`)
      // Opening a form response is an access record, not a content change.
      .where(ne(auditLogs.action, "view"))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50),
  ]);

  const totals = { current: emptyWeek(), previous: emptyWeek() };
  for (const row of eventRows) {
    const eventName = eventNames.find((name) => name === row.eventName);
    if (eventName) totals[row.period][eventName] += row.value;
  }
  for (const row of responseRows) totals[row.period].responses += row.value;
  const defaultLinkBioBranchId = settings[0]?.defaultLinkBioBranchId ?? null;
  const branchIdByPageUrl = new Map(
    pageRows.map((page) => [branchPageUrl(page.slug), page.id]),
  );
  if (defaultLinkBioBranchId)
    branchIdByPageUrl.set(rootPageUrl(), defaultLinkBioBranchId);
  const pageStats = new Map<string, { opens: number; contacts: number }>();
  for (const row of pageEventRows) {
    const branchId =
      row.branchId ??
      (row.pageUrl ? branchIdByPageUrl.get(row.pageUrl) : undefined);
    if (!branchId) continue;
    const stats = pageStats.get(branchId) ?? { opens: 0, contacts: 0 };
    if (row.eventName === "PageView") stats.opens += row.value;
    if (row.eventName === "Contact") stats.contacts += row.value;
    pageStats.set(branchId, stats);
  }
  const pages = pageRows.map((page) => ({
    ...page,
    isDefault: page.id === defaultLinkBioBranchId,
    opens: pageStats.get(page.id)?.opens ?? 0,
    contacts: pageStats.get(page.id)?.contacts ?? 0,
  }));

  return {
    adminName: profile.displayName || "Admin",
    week: {
      label: week.label,
      startDate: week.startDate,
      endDate: week.endDate,
      ...totals,
    },
    attention: {
      sheetsReview,
      inactivePages: pages.filter((page) => !page.isActive).length,
      homePageMissing: !pages.some((page) => page.isDefault && page.isActive),
    },
    pages,
    activeWhatsappButtons: buttonCount[0]?.value ?? 0,
    recentChanges: collapseRepeatedChanges(recentChanges, 5),
  };
}
