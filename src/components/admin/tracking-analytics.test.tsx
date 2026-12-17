import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TrackingAnalytics } from "@/modules/admin/tracking/data";

import { TrackingAnalyticsDashboard } from "./tracking-analytics";

function analytics(
  overrides: Partial<TrackingAnalytics> = {},
): TrackingAnalytics {
  const none = { PageView: 0, Contact: 0, LinkClick: 0 };
  return {
    filters: {
      view: "overview",
      range: "30",
      start: null,
      end: null,
      branchId: null,
      eventName: null,
      product: null,
      source: null,
      campaign: null,
      page: 1,
    },
    range: {
      start: new Date("2026-11-15T17:00:00Z"),
      endExclusive: new Date("2026-12-15T17:00:00Z"),
      startDate: "2026-11-16",
      endDate: "2026-12-15",
      label: "16 Nov 2026 – 15 Des 2026",
    },
    branches: [],
    selectedBranch: null,
    totals: { PageView: 60, Contact: 14, LinkClick: 0 },
    previousTotals: { PageView: 0, Contact: 0, LinkClick: 0 },
    whatsappConversion: 14 / 60,
    trend: [{ day: "2026-12-15", label: "15 Des", ...none }],
    branchPerformance: [],
    products: [],
    sources: [],
    campaigns: [],
    devices: [],
    browsers: [],
    countries: [],
    cities: [],
    detailOptions: { products: [], sources: [], campaigns: [] },
    detailEvents: [],
    detailPage: 1,
    detailPageCount: 1,
    providers: {
      meta: {
        status: "not_configured",
        missing: ["meta_ad_account", "meta_marketing_token"],
      },
      ga4: {
        status: "not_configured",
        missing: ["ga4_property", "ga4_service_account", "ga4_private_key"],
      },
    },
    ...overrides,
  };
}

describe("TrackingAnalyticsDashboard", () => {
  it("uses the dashboard words for the ratio and every comparison", () => {
    render(<TrackingAnalyticsDashboard analytics={analytics()} />);
    const summary = screen.getByRole("region", { name: "Ringkasan periode" });

    expect(within(summary).getByText("Rasio klik WhatsApp")).toBeVisible();
    expect(
      within(summary).getAllByText("Naik dari 0 pada periode sebelumnya"),
    ).toHaveLength(2);
    expect(within(summary).getByText("Belum ada data")).toBeVisible();
    expect(screen.queryByText("Data baru")).not.toBeInTheDocument();
    expect(screen.queryByText(/Konversi WhatsApp/)).not.toBeInTheDocument();
  });

  it("states the previous ratio in words when there was one", () => {
    render(
      <TrackingAnalyticsDashboard
        analytics={analytics({
          previousTotals: { PageView: 40, Contact: 10, LinkClick: 0 },
        })}
      />,
    );

    expect(screen.getByText("25% pada periode sebelumnya")).toBeVisible();
  });

  it("folds the filters behind a summary that names the current selection", () => {
    render(<TrackingAnalyticsDashboard analytics={analytics()} />);
    const toggle = screen.getByRole("button", {
      name: "Ubah filter: 16 Nov 2026 – 15 Des 2026 · Semua cabang",
    });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("offers the event export only when events match", () => {
    const events = analytics({
      filters: { ...analytics().filters, view: "events" },
    });
    const { unmount } = render(
      <TrackingAnalyticsDashboard analytics={events} />,
    );
    expect(
      screen.queryByRole("link", { name: /Export CSV/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Belum ada event untuk diekspor.")).toBeVisible();
    unmount();

    render(
      <TrackingAnalyticsDashboard
        analytics={{
          ...events,
          detailEvents: [
            {
              id: "event-1",
              eventId: "event-1",
              eventName: "PageView",
              eventTime: new Date("2026-12-15T03:00:00Z"),
              anonymousSessionId: "session-1",
              pageUrl: "https://example.com/pusat",
              productCategory: null,
              branchId: null,
              branchName: null,
              linkLabel: null,
              linkType: null,
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
              deviceType: null,
              browserFamily: null,
              countryCode: null,
              city: null,
            } as TrackingAnalytics["detailEvents"][number],
          ],
        }}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Export CSV (maks. 10.000 event)" }),
    ).toBeVisible();
  });

  it("labels the trend chart with its scale", () => {
    render(
      <TrackingAnalyticsDashboard
        analytics={analytics({
          trend: [
            {
              day: "2026-12-14",
              label: "14 Des",
              PageView: 12,
              Contact: 3,
              LinkClick: 1,
            },
            {
              day: "2026-12-15",
              label: "15 Des",
              PageView: 5,
              Contact: 0,
              LinkClick: 0,
            },
          ],
        })}
      />,
    );

    expect(
      screen.getByRole("img", {
        name: "Grafik tren event harian, skala 0 sampai 12 event per hari",
      }),
    ).toBeVisible();
    const trend = screen.getByRole("region", {
      name: "Tren perjalanan pengunjung",
    });
    expect(within(trend).getByText("12")).toBeVisible();
    expect(within(trend).getByText("0")).toBeVisible();
  });
});
