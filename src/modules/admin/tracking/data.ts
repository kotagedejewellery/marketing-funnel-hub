import "server-only";

import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import { branches, events, siteSettings } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env/server";
import { requireAdmin } from "@/modules/admin/access";

import { getProviderAnalytics, type ProviderAnalytics } from "./provider-data";

import type { TrackingAnalyticsFilters } from "./validation";

const jakartaTimeZone = "Asia/Jakarta";
const pageSize = 20;
export const eventNames = ["PageView", "Contact", "LinkClick"] as const;
type EventName = (typeof eventNames)[number];
type EventRow = {
  id: string;
  eventId: string;
  eventName: string;
  eventTime: Date;
  anonymousSessionId: string;
  pageUrl: string | null;
  productCategory: string | null;
  branchId: string | null;
  branchName: string | null;
  linkLabel: string | null;
  linkType: string | null;
  source: string | null;
  campaign: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  deviceType: string | null;
  browserFamily: string | null;
  countryCode: string | null;
  city: string | null;
};

export type AnalyticsDateRange = {
  start: Date;
  endExclusive: Date;
  startDate: string;
  endDate: string;
  label: string;
};

export type EventTotals = Record<EventName, number>;

export type TrackingAnalytics = {
  filters: TrackingAnalyticsFilters;
  range: AnalyticsDateRange;
  branches: { id: string; name: string; slug: string }[];
  selectedBranch: string | null;
  totals: EventTotals;
  previousTotals: EventTotals;
  whatsappConversion: number | null;
  trend: Array<{ day: string; label: string } & EventTotals>;
  branchPerformance: Array<
    { id: string; name: string; conversion: number | null } & EventTotals
  >;
  products: { name: string; Contact: number }[];
  sources: { name: string; count: number }[];
  campaigns: { name: string; count: number }[];
  devices: { name: string; count: number }[];
  browsers: { name: string; count: number }[];
  countries: { name: string; count: number }[];
  cities: { name: string; count: number }[];
  detailOptions: {
    products: string[];
    sources: string[];
    campaigns: string[];
  };
  detailEvents: EventRow[];
  detailPage: number;
  detailPageCount: number;
  providers: ProviderAnalytics;
};

function partsInJakarta(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: jakartaTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  ) as { year: string; month: string; day: string };
}

function dateKey(date: Date) {
  const parts = partsInJakarta(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function jakartaMidnight(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1, day - 1, 17));
  return Number.isNaN(result.getTime()) || dateKey(result) !== date
    ? null
    : result;
}

function addDays(date: Date, amount: number) {
  return new Date(date.getTime() + amount * 24 * 60 * 60 * 1000);
}

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: jakartaTimeZone,
  }).format(date);
}

function rangeLabel(start: Date, endExclusive: Date) {
  const lastDay = addDays(endExclusive, -1);
  const formatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: jakartaTimeZone,
  });
  return `${formatter.format(start)} – ${formatter.format(lastDay)}`;
}

export function resolveAnalyticsDateRange(
  filters: Pick<TrackingAnalyticsFilters, "range" | "start" | "end">,
  now = new Date(),
): AnalyticsDateRange {
  const today = jakartaMidnight(dateKey(now));
  if (!today) throw new Error("Waktu dashboard tidak dapat dihitung.");
  let start: Date;
  let endExclusive: Date;
  if (filters.range === "custom") {
    const customStart = filters.start ? jakartaMidnight(filters.start) : null;
    const customEnd = filters.end ? jakartaMidnight(filters.end) : null;
    const maximumEnd = addDays(today, 1);
    if (
      customStart &&
      customEnd &&
      customStart <= customEnd &&
      customEnd < maximumEnd &&
      customEnd.getTime() - customStart.getTime() <= 365 * 24 * 60 * 60 * 1000
    ) {
      start = customStart;
      endExclusive = addDays(customEnd, 1);
    } else {
      start = addDays(today, -29);
      endExclusive = addDays(today, 1);
    }
  } else if (filters.range === "7") {
    start = addDays(today, -6);
    endExclusive = addDays(today, 1);
  } else if (filters.range === "month") {
    const parts = partsInJakarta(today);
    start = jakartaMidnight(`${parts.year}-${parts.month}-01`)!;
    endExclusive = addDays(today, 1);
  } else {
    start = addDays(today, -29);
    endExclusive = addDays(today, 1);
  }
  return {
    start,
    endExclusive,
    startDate: dateKey(start),
    endDate: dateKey(addDays(endExclusive, -1)),
    label: rangeLabel(start, endExclusive),
  };
}

function asEventName(value: string): EventName | null {
  return eventNames.includes(value as EventName) ? (value as EventName) : null;
}

function emptyTotals(): EventTotals {
  return { PageView: 0, Contact: 0, LinkClick: 0 };
}

function ratio(numerator: number, denominator: number) {
  return denominator ? numerator / denominator : null;
}

/** The source/campaign shown in Analytics, with the "Tanpa UTM" fallback. */
function attribution(field: "source" | "campaign") {
  const [value, utmValue] =
    field === "source"
      ? [events.source, events.utmSource]
      : [events.campaign, events.utmCampaign];
  return sql<string>`coalesce(nullif(coalesce(${value}, ${utmValue}), ''), ${`Tanpa UTM ${field}`})`;
}

const canonicalEvent = inArray(events.eventName, [...eventNames]);

/** The Jakarta calendar day of an event, matching `dateKey`. */
const jakartaDay = sql<string>`to_char(${events.eventTime} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`;

/** The page URL used to attribute an event that carries no branch ID. */
const unattributedPageUrl = sql<
  string | null
>`case when ${events.branchId} is null then ${events.pageUrl} end`;

type NamedCount = { name: string; count: number };

function byCountThenName<T extends NamedCount>(rows: T[]) {
  return rows.sort(
    (left, right) =>
      right.count - left.count || left.name.localeCompare(right.name, "id"),
  );
}

function sortedNames(names: string[]) {
  return names.sort((left, right) => left.localeCompare(right, "id"));
}

const deviceLabels: Record<string, string> = {
  mobile: "Ponsel",
  tablet: "Tablet",
  desktop: "Desktop",
  other: "Lainnya",
};

function deviceLabel(device: string | null) {
  if (!device) return null;
  return deviceLabels[device] ?? device;
}

const countryNames = new Intl.DisplayNames(["id-ID"], { type: "region" });

function countryLabel(countryCode: string | null) {
  if (!countryCode) return null;
  return `${countryNames.of(countryCode) ?? countryCode} (${countryCode})`;
}

/** The canonical page URL a branch's PageView events carry. */
export function branchPageUrl(slug: string) {
  return new URL(`/${slug}`, serverEnv.NEXT_PUBLIC_SITE_URL)
    .toString()
    .replace(/\/$/, "");
}

/** The page URL of the home page, served by the default branch. */
export function rootPageUrl() {
  return new URL("/", serverEnv.NEXT_PUBLIC_SITE_URL).toString();
}

function detailCondition(scope: SQL, filters: TrackingAnalyticsFilters) {
  return and(
    scope,
    canonicalEvent,
    filters.eventName ? eq(events.eventName, filters.eventName) : undefined,
    filters.product ? eq(events.productCategory, filters.product) : undefined,
    filters.source ? eq(attribution("source"), filters.source) : undefined,
    filters.campaign
      ? eq(attribution("campaign"), filters.campaign)
      : undefined,
  )!;
}

function scopeCondition(
  range: Pick<AnalyticsDateRange, "start" | "endExclusive">,
  branch: { id: string; slug: string } | null,
  defaultLinkBioBranchId: string | null,
) {
  const conditions: SQL[] = [
    gte(events.eventTime, range.start),
    lt(events.eventTime, range.endExclusive),
  ];
  if (branch) {
    const branchConditions = [
      eq(events.pageUrl, branchPageUrl(branch.slug)),
      eq(events.branchId, branch.id),
    ];
    if (branch.id === defaultLinkBioBranchId) {
      branchConditions.push(eq(events.pageUrl, rootPageUrl()));
    }
    const scopedCondition = or(...branchConditions);
    if (scopedCondition) conditions.push(scopedCondition);
  }
  return and(...conditions)!;
}

const eventRowColumns = {
  id: events.id,
  eventId: events.eventId,
  eventName: events.eventName,
  eventTime: events.eventTime,
  anonymousSessionId: events.anonymousSessionId,
  pageUrl: events.pageUrl,
  productCategory: events.productCategory,
  branchId: events.branchId,
  branchName: events.branchName,
  linkLabel: events.linkLabel,
  linkType: events.linkType,
  source: events.source,
  campaign: events.campaign,
  utmSource: events.utmSource,
  utmMedium: events.utmMedium,
  utmCampaign: events.utmCampaign,
  utmContent: events.utmContent,
  utmTerm: events.utmTerm,
  deviceType: events.deviceType,
  browserFamily: events.browserFamily,
  countryCode: events.countryCode,
  city: events.city,
};

function detailRows(condition: SQL, limit: number, offset = 0) {
  return getDatabase()
    .select(eventRowColumns)
    .from(events)
    .where(condition)
    .orderBy(desc(events.eventTime), desc(events.id))
    .limit(limit)
    .offset(offset);
}

async function scopedInputs(filters: TrackingAnalyticsFilters) {
  const db = getDatabase();
  const [branchRows, range, settings] = await Promise.all([
    db
      .select({ id: branches.id, name: branches.name, slug: branches.slug })
      .from(branches)
      .orderBy(branches.sortOrder, branches.name),
    Promise.resolve(resolveAnalyticsDateRange(filters)),
    db
      .select({ defaultLinkBioBranchId: siteSettings.defaultLinkBioBranchId })
      .from(siteSettings)
      .limit(1),
  ]);
  const selectedBranch = filters.branchId
    ? (branchRows.find((branch) => branch.id === filters.branchId) ?? null)
    : null;
  const defaultLinkBioBranchId = settings[0]?.defaultLinkBioBranchId ?? null;
  return {
    branchRows,
    range,
    selectedBranch,
    defaultLinkBioBranchId,
    scope: scopeCondition(range, selectedBranch, defaultLinkBioBranchId),
  };
}

const minimumCityEvents = 5;

/**
 * The dashboard's city privacy rule: a city is shown only when the range has
 * at least five canonical events from it.
 */
async function citiesWithEnoughEvents(scope: SQL) {
  const rows = await getDatabase()
    .select({ city: events.city })
    .from(events)
    .where(and(scope, canonicalEvent, isNotNull(events.city)))
    .groupBy(events.city)
    .having(gte(count(), minimumCityEvents));
  return new Set(rows.flatMap((row) => (row.city ? [row.city] : [])));
}

/** Blanks the city of rows whose city is not in `allowedCities`. */
export function withoutRareCities<T extends { city: string | null }>(
  rows: T[],
  allowedCities: ReadonlySet<string>,
): T[] {
  return rows.map((row) =>
    row.city && !allowedCities.has(row.city) ? { ...row, city: null } : row,
  );
}

export async function getTrackingExportRows(filters: TrackingAnalyticsFilters) {
  await requireAdmin();
  const { scope } = await scopedInputs(filters);
  const [rows, allowedCities] = await Promise.all([
    detailRows(detailCondition(scope, filters), 10_000),
    citiesWithEnoughEvents(scope),
  ]);
  return withoutRareCities(rows, allowedCities);
}

type SessionDimension =
  "source" | "campaign" | "device" | "browser" | "country" | "city";

/** Distinct PageView sessions per value of every breakdown, in one pass. */
async function pageViewSessions(scope: SQL) {
  const rows = await getDatabase().execute<{
    dimension: SessionDimension;
    name: string;
    sessions: string | number;
  }>(sql`
    select d.dimension, d.name, count(distinct ${events.anonymousSessionId}) as sessions
    from ${events}
    cross join lateral (values
      ('source', ${attribution("source")}),
      ('campaign', ${attribution("campaign")}),
      ('device', ${events.deviceType}),
      ('browser', ${events.browserFamily}),
      ('country', ${events.countryCode}),
      ('city', ${events.city})
    ) as d(dimension, name)
    where ${scope} and ${events.eventName} = 'PageView' and d.name <> ''
    group by d.dimension, d.name
  `);
  const result: Record<SessionDimension, NamedCount[]> = {
    source: [],
    campaign: [],
    device: [],
    browser: [],
    country: [],
    city: [],
  };
  for (const row of rows)
    result[row.dimension].push({ name: row.name, count: Number(row.sessions) });
  return result;
}

type Facet = "contactProduct" | "product" | "source" | "campaign";

/** Contact counts per product and the detail filter options, in one pass. */
async function canonicalFacets(scope: SQL) {
  const rows = await getDatabase().execute<{
    facet: Facet;
    name: string;
    events: string | number;
  }>(sql`
    select d.facet, d.name, count(*) as events
    from ${events}
    cross join lateral (values
      ('contactProduct', case when ${events.eventName} = 'Contact' then ${events.productCategory} end),
      ('product', nullif(${events.productCategory}, '')),
      ('source', ${attribution("source")}),
      ('campaign', ${attribution("campaign")})
    ) as d(facet, name)
    where ${scope} and ${canonicalEvent} and d.name is not null
    group by d.facet, d.name
  `);
  const result: Record<Facet, NamedCount[]> = {
    contactProduct: [],
    product: [],
    source: [],
    campaign: [],
  };
  for (const row of rows)
    result[row.facet].push({ name: row.name, count: Number(row.events) });
  return result;
}

async function eventCounts(scope: SQL) {
  return getDatabase()
    .select({
      eventName: events.eventName,
      day: jakartaDay,
      branchId: events.branchId,
      pageUrl: unattributedPageUrl,
      count: count(),
    })
    .from(events)
    .where(and(scope, canonicalEvent))
    .groupBy(
      events.eventName,
      jakartaDay,
      events.branchId,
      unattributedPageUrl,
    );
}

async function totalsByEvent(scope: SQL) {
  const rows = await getDatabase()
    .select({ eventName: events.eventName, count: count() })
    .from(events)
    .where(and(scope, canonicalEvent))
    .groupBy(events.eventName);
  const totals = emptyTotals();
  for (const row of rows) {
    const eventName = asEventName(row.eventName);
    if (eventName) totals[eventName] += row.count;
  }
  return totals;
}

async function detailPageOf(scope: SQL, filters: TrackingAnalyticsFilters) {
  const condition = detailCondition(scope, filters);
  const [matching] = await getDatabase()
    .select({ value: count() })
    .from(events)
    .where(condition);
  const detailPageCount = Math.max(
    1,
    Math.ceil((matching?.value ?? 0) / pageSize),
  );
  const detailPage = Math.min(filters.page, detailPageCount);
  const detailEvents = await detailRows(
    condition,
    pageSize,
    (detailPage - 1) * pageSize,
  );
  return { detailEvents, detailPage, detailPageCount };
}

export async function getTrackingAnalytics(
  filters: TrackingAnalyticsFilters,
): Promise<TrackingAnalytics> {
  await requireAdmin();
  const { branchRows, range, selectedBranch, defaultLinkBioBranchId, scope } =
    await scopedInputs(filters);
  const lengthInDays = Math.round(
    (range.endExclusive.getTime() - range.start.getTime()) / 86_400_000,
  );
  const previousScope = scopeCondition(
    {
      start: addDays(range.start, -lengthInDays),
      endExclusive: range.start,
    },
    selectedBranch,
    defaultLinkBioBranchId,
  );
  const [
    counts,
    previousTotals,
    sessions,
    facets,
    allowedCities,
    detail,
    providers,
  ] = await Promise.all([
    eventCounts(scope),
    totalsByEvent(previousScope),
    pageViewSessions(scope),
    canonicalFacets(scope),
    citiesWithEnoughEvents(scope),
    detailPageOf(scope, filters),
    getProviderAnalytics(range),
  ]);
  const totals = emptyTotals();
  const days = new Map<string, { day: string; label: string } & EventTotals>();
  for (let day = range.start; day < range.endExclusive; day = addDays(day, 1)) {
    const key = dateKey(day);
    days.set(key, { day: key, label: dateLabel(day), ...emptyTotals() });
  }
  const branchIdByPageUrl = new Map(
    branchRows.map((branch) => [branchPageUrl(branch.slug), branch.id]),
  );
  if (defaultLinkBioBranchId) {
    branchIdByPageUrl.set(rootPageUrl(), defaultLinkBioBranchId);
  }
  const branchById = new Map(branchRows.map((branch) => [branch.id, branch]));
  const branchStats = new Map<
    string,
    { id: string; name: string } & EventTotals
  >();
  for (const row of counts) {
    const eventName = asEventName(row.eventName);
    if (!eventName) continue;
    totals[eventName] += row.count;
    const day = days.get(row.day);
    if (day) day[eventName] += row.count;
    const branchId =
      row.branchId ??
      (row.pageUrl ? branchIdByPageUrl.get(row.pageUrl) : undefined);
    const branch = branchId ? branchById.get(branchId) : null;
    if (branchId && branch) {
      const item = branchStats.get(branchId) ?? {
        id: branchId,
        name: branch.name,
        ...emptyTotals(),
      };
      item[eventName] += row.count;
      branchStats.set(branchId, item);
    }
  }
  const labelled = (
    rows: NamedCount[],
    label: (name: string) => string | null,
  ) =>
    byCountThenName(
      rows.flatMap((row) => {
        const name = label(row.name);
        return name ? [{ name, count: row.count }] : [];
      }),
    );
  return {
    filters,
    range,
    branches: branchRows,
    selectedBranch: selectedBranch?.name ?? null,
    totals,
    previousTotals,
    whatsappConversion: ratio(totals.Contact, totals.PageView),
    trend: [...days.values()],
    branchPerformance: [...branchStats.values()]
      .map((item) => ({
        ...item,
        conversion: ratio(item.Contact, item.PageView),
      }))
      .sort(
        (left, right) =>
          right.Contact - left.Contact ||
          right.PageView - left.PageView ||
          left.name.localeCompare(right.name, "id"),
      ),
    products: byCountThenName(facets.contactProduct).map((item) => ({
      name: item.name,
      Contact: item.count,
    })),
    sources: byCountThenName(sessions.source),
    campaigns: byCountThenName(sessions.campaign),
    devices: labelled(sessions.device, deviceLabel),
    browsers: byCountThenName(sessions.browser),
    countries: labelled(sessions.country, countryLabel),
    cities: byCountThenName(
      sessions.city.filter((row) => allowedCities.has(row.name)),
    ),
    detailOptions: {
      products: sortedNames(facets.product.map((row) => row.name)),
      sources: sortedNames(facets.source.map((row) => row.name)),
      campaigns: sortedNames(facets.campaign.map((row) => row.name)),
    },
    ...detail,
    providers,
  };
}
