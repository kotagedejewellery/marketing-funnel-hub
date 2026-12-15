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
});
