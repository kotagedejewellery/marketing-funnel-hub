import { randomUUID } from "node:crypto";

import { eq, inArray, or } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn(async () => ({ id: randomUUID() })),
}));
vi.mock("./provider-data", () => ({
  getProviderAnalytics: vi.fn(async () => ({})),
}));

import { getDatabase } from "@/lib/db/client";
import { branches, events, links, products } from "@/lib/db/schema";

import { getTrackingAnalytics, getTrackingExportRows } from "./data";
import type { TrackingAnalyticsFilters } from "./validation";

type Fixture = {
  branchId: string;
  pageUrl: string;
  productIds: string[];
  run: string;
};

const fixtures: Fixture[] = [];

/** A wall-clock time in Jakarta (UTC+7). */
function jakarta(local: string) {
  return new Date(`${local}+07:00`);
}

function filtersFor(
  branchId: string,
  overrides: Partial<TrackingAnalyticsFilters> = {},
): TrackingAnalyticsFilters {
  return {
    view: "events",
    range: "custom",
    start: "2026-11-01",
    end: "2026-11-07",
    branchId,
    eventName: null,
    product: null,
    source: null,
    campaign: null,
    page: 1,
    ...overrides,
  };
}

async function createBranch(name: string) {
  const db = getDatabase();
  const run = randomUUID().slice(0, 8);
  const branchId = randomUUID();
  const slug = `analytics-test-${run}`;
  await db.insert(branches).values({
    id: branchId,
    name,
    slug,
    whatsappNumber: "628123456789",
    sortOrder: 99_999,
  });
  const fixture: Fixture = {
    branchId,
    pageUrl: `http://127.0.0.1:3100/${slug}`,
    productIds: [],
    run,
  };
  fixtures.push(fixture);
  return fixture;
}

async function clearFixture(fixture: Fixture) {
  const db = getDatabase();
  await db
    .delete(events)
    .where(
      or(
        eq(events.branchId, fixture.branchId),
        eq(events.pageUrl, fixture.pageUrl),
      ),
    );
  await db.delete(links).where(eq(links.branchId, fixture.branchId));
  if (fixture.productIds.length)
    await db.delete(products).where(inArray(products.id, fixture.productIds));
  await db.delete(branches).where(eq(branches.id, fixture.branchId));
}

afterEach(async () => {
  while (fixtures.length) await clearFixture(fixtures.pop()!);
});

/**
 * Sessions s1–s5 visit the branch page during 1–7 Nov 2026 (Jakarta).
 * Event numbers in comments match the eventId suffixes asserted below.
 */
async function seedBranchTraffic() {
  const db = getDatabase();
  const fixture = await createBranch("Cabang uji analytics");
  const { branchId, pageUrl, run } = fixture;
  const productId = randomUUID();
  const linkId = randomUUID();
  fixture.productIds.push(productId);
  await db.insert(products).values({
    id: productId,
    name: "Produk uji analytics",
    slug: `analytics-product-${run}`,
    sortOrder: 99_999,
  });
  await db.insert(links).values({
    id: linkId,
    branchId,
    label: "Tautan uji",
    url: "https://example.test",
    linkType: "secondary",
    sortOrder: 0,
  });
  const session = (name: string) => `${run}-${name}`;
  const pageView = (
    number: number,
    sessionName: string,
    time: string,
    extra: Partial<typeof events.$inferInsert> = {},
  ): typeof events.$inferInsert => ({
    eventId: `${run}-e${number}`,
    anonymousSessionId: session(sessionName),
    eventName: "PageView",
    eventTime: jakarta(time),
    pageUrl,
    ...extra,
  });
  const contact = (
    number: number,
    sessionName: string,
    time: string,
    productCategory: string,
    extra: Partial<typeof events.$inferInsert> = {},
  ): typeof events.$inferInsert => ({
    eventId: `${run}-e${number}`,
    anonymousSessionId: session(sessionName),
    eventName: "Contact",
    eventTime: jakarta(time),
    pageUrl,
    productId,
    productCategory,
    branchId,
    branchName: "Cabang uji analytics",
    cta: "whatsapp",
    ...extra,
  });
  const instagram = {
    source: "instagram",
    campaign: "promo-nov",
    deviceType: "mobile",
    browserFamily: "Chrome",
    countryCode: "ID",
    city: "Yogyakarta",
  } as const;

  await db.insert(events).values([
    // Current range, canonical events.
    pageView(1, "s1", "2026-11-01T00:00:00", instagram),
    pageView(2, "s1", "2026-11-02T00:30:00", instagram), // 1 Nov in UTC
    pageView(3, "s1", "2026-11-02T09:00:00", instagram),
    pageView(4, "s2", "2026-11-03T10:00:00", {
      utmSource: "facebook",
      deviceType: "desktop",
      browserFamily: "Safari",
      countryCode: "ID",
      city: "Sleman",
    }),
    pageView(5, "s3", "2026-11-03T11:00:00", {
      source: "", // an empty source does not fall back to utm_source
      utmSource: "tiktok",
      city: "Purworejo",
    }),
    pageView(6, "s4", "2026-11-04T10:00:00", {
      deviceType: "mobile",
      browserFamily: "Chrome",
      countryCode: "SG",
      city: "Sleman",
    }),
    pageView(7, "s5", "2026-11-07T23:59:00", {
      source: "instagram",
      deviceType: "mobile",
      browserFamily: "Safari",
      countryCode: "ID",
      city: "Yogyakarta",
    }),
    contact(8, "s1", "2026-11-02T09:05:00", "cincin", {
      source: "instagram",
      campaign: "promo-nov",
    }),
    contact(9, "s2", "2026-11-03T10:05:00", "cincin", {
      utmSource: "facebook",
      city: "Sleman",
    }),
    contact(10, "s5", "2026-11-07T23:59:30", "kalung", {
      source: "instagram",
      city: "Yogyakarta",
    }),
    {
      eventId: `${run}-e11`,
      anonymousSessionId: session("s4"),
      eventName: "LinkClick",
      eventTime: jakarta("2026-11-04T10:01:00"),
      pageUrl,
      branchId,
      branchName: "Cabang uji analytics",
      linkId,
      linkLabel: "Tautan uji",
      linkType: "secondary",
      cta: "link",
      city: "Sleman",
    },
    // Current range, non-canonical: ignored everywhere.
    {
      eventId: `${run}-e12`,
      anonymousSessionId: session("s3"),
      eventName: "ViewContent",
      eventTime: jakarta("2026-11-03T11:01:00"),
      pageUrl,
      productId,
      productCategory: "gelang",
      source: "ignored-source",
      city: "Sleman",
    },
    // Outside both ranges.
    pageView(13, "s6", "2026-11-08T00:00:00", { city: "Sleman" }),
    pageView(17, "p3", "2026-10-24T23:59:00"),
    // Previous range (25–31 Oct).
    pageView(14, "p1", "2026-10-31T23:59:00"),
    pageView(15, "p2", "2026-10-25T00:00:00"),
    contact(16, "p1", "2026-10-30T10:00:00", "cincin"),
  ]);
  return fixture;
}

const ids = (run: string, rows: { eventId: string }[]) =>
  rows.map((row) => row.eventId.replace(`${run}-`, ""));

describe("tracking analytics", () => {
  it("summarises a branch's canonical events for the Jakarta date range", async () => {
    const { branchId, run } = await seedBranchTraffic();

    const analytics = await getTrackingAnalytics(filtersFor(branchId));

    expect(analytics.range).toMatchObject({
      startDate: "2026-11-01",
      endDate: "2026-11-07",
    });
    expect(analytics.selectedBranch).toBe("Cabang uji analytics");
    expect(analytics.totals).toEqual({ PageView: 7, Contact: 3, LinkClick: 1 });
    expect(analytics.previousTotals).toEqual({
      PageView: 2,
      Contact: 1,
      LinkClick: 0,
    });
    expect(analytics.whatsappConversion).toBeCloseTo(3 / 7);
    expect(
      analytics.trend.map(({ day, PageView, Contact, LinkClick }) => [
        day,
        PageView,
        Contact,
        LinkClick,
      ]),
    ).toEqual([
      ["2026-11-01", 1, 0, 0],
      ["2026-11-02", 2, 1, 0],
      ["2026-11-03", 2, 1, 0],
      ["2026-11-04", 1, 0, 1],
      ["2026-11-05", 0, 0, 0],
      ["2026-11-06", 0, 0, 0],
      ["2026-11-07", 1, 1, 0],
    ]);
    expect(analytics.branchPerformance).toEqual([
      {
        id: branchId,
        name: "Cabang uji analytics",
        PageView: 7,
        Contact: 3,
        LinkClick: 1,
        conversion: 3 / 7,
      },
    ]);
    expect(analytics.products).toEqual([
      { name: "cincin", Contact: 2 },
      { name: "kalung", Contact: 1 },
    ]);
    expect(analytics.sources).toEqual([
      { name: "instagram", count: 2 },
      { name: "Tanpa UTM source", count: 2 },
      { name: "facebook", count: 1 },
    ]);
    expect(analytics.campaigns).toEqual([
      { name: "Tanpa UTM campaign", count: 4 },
      { name: "promo-nov", count: 1 },
    ]);
    expect(analytics.devices).toEqual([
      { name: "Ponsel", count: 3 },
      { name: "Desktop", count: 1 },
    ]);
    expect(analytics.browsers).toEqual([
      { name: "Chrome", count: 2 },
      { name: "Safari", count: 2 },
    ]);
    expect(analytics.countries).toEqual([
      { name: expect.stringContaining("(ID)"), count: 3 },
      { name: expect.stringContaining("(SG)"), count: 1 },
    ]);
    // Yogyakarta has exactly five canonical events; Sleman has four plus a
    // ViewContent and an out-of-range PageView, so it stays hidden.
    expect(analytics.cities).toEqual([{ name: "Yogyakarta", count: 2 }]);
    expect(analytics.detailOptions).toEqual({
      products: ["cincin", "kalung"],
      sources: ["facebook", "instagram", "Tanpa UTM source"],
      campaigns: ["promo-nov", "Tanpa UTM campaign"],
    });
    expect(ids(run, analytics.detailEvents)).toEqual([
      "e10",
      "e7",
      "e11",
      "e6",
      "e5",
      "e9",
      "e4",
      "e8",
      "e3",
      "e2",
      "e1",
    ]);
    expect(analytics.detailPage).toBe(1);
    expect(analytics.detailPageCount).toBe(1);
  });

  it("filters the event detail by event, attribution, and product", async () => {
    const { branchId, run } = await seedBranchTraffic();

    const untagged = await getTrackingAnalytics(
      filtersFor(branchId, {
        eventName: "PageView",
        source: "Tanpa UTM source",
        page: 3,
      }),
    );
    const campaign = await getTrackingAnalytics(
      filtersFor(branchId, { campaign: "promo-nov", product: "cincin" }),
    );

    expect(ids(run, untagged.detailEvents)).toEqual(["e6", "e5"]);
    expect(untagged.detailPage).toBe(1);
    expect(untagged.totals).toEqual({ PageView: 7, Contact: 3, LinkClick: 1 });
    expect(ids(run, campaign.detailEvents)).toEqual(["e8"]);
  });

  it("pages the event detail twenty rows at a time", async () => {
    const fixture = await createBranch("Cabang uji halaman");
    await getDatabase()
      .insert(events)
      .values(
        Array.from({ length: 25 }, (_, index) => ({
          eventId: `${fixture.run}-p${index + 1}`,
          anonymousSessionId: `${fixture.run}-s${index + 1}`,
          eventName: "PageView",
          eventTime: jakarta(
            `2026-11-05T10:${String(index).padStart(2, "0")}:00`,
          ),
          pageUrl: fixture.pageUrl,
        })),
      );

    const second = await getTrackingAnalytics(
      filtersFor(fixture.branchId, { page: 2 }),
    );
    const beyond = await getTrackingAnalytics(
      filtersFor(fixture.branchId, { page: 9 }),
    );

    expect(second.detailPageCount).toBe(2);
    expect(second.detailPage).toBe(2);
    expect(ids(fixture.run, second.detailEvents)).toEqual([
      "p5",
      "p4",
      "p3",
      "p2",
      "p1",
    ]);
    expect(beyond.detailPage).toBe(2);
    expect(ids(fixture.run, beyond.detailEvents)).toHaveLength(5);
  });

  it("exports filtered canonical events and hides rare cities", async () => {
    const { branchId, run } = await seedBranchTraffic();

    const all = await getTrackingExportRows(filtersFor(branchId));
    const contacts = await getTrackingExportRows(
      filtersFor(branchId, { eventName: "Contact" }),
    );

    expect(
      Object.fromEntries(
        all.map((row) => [row.eventId.replace(`${run}-`, ""), row.city]),
      ),
    ).toEqual({
      e1: "Yogyakarta",
      e2: "Yogyakarta",
      e3: "Yogyakarta",
      e4: null,
      e5: null,
      e6: null,
      e7: "Yogyakarta",
      e8: null,
      e9: null,
      e10: "Yogyakarta",
      e11: null,
    });
    expect(ids(run, contacts)).toEqual(["e10", "e9", "e8"]);
  });
});
