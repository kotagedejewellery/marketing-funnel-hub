import { describe, expect, it } from "vitest";

import { getPageSourceSummary } from "./page-source-summary";

describe("getPageSourceSummary", () => {
  it("says when an active button or link is not on the page yet", () => {
    const summary = getPageSourceSummary({
      now: new Date("2026-12-16T00:00:00.000Z"),
      branchIsActive: true,
      logoPath: null,
      campaigns: [],
      gallery: [],
      activeCtaCount: 3,
      ctaOnPageCount: 2,
      reviewSource: null,
      reviews: [],
      faqs: [],
      activeLinkCount: 2,
      linkOnPageCount: 2,
    });

    expect(summary.find((item) => item.id === "cta")?.detail).toBe(
      "3 aktif · 2 di halaman",
    );
    expect(summary.find((item) => item.id === "links")?.detail).toBe(
      "2 siap tampil",
    );
  });

  it("flags data that leaves its section empty on the public page", () => {
    const summary = getPageSourceSummary({
      now: new Date("2026-12-16T00:00:00.000Z"),
      branchIsActive: true,
      logoPath: null,
      campaigns: [
        {
          isActive: true,
          activeFrom: null,
          activeUntil: null,
          bannerPath: null,
        },
      ],
      gallery: [{ isActive: false }],
      activeCtaCount: 0,
      reviewSource: null,
      reviews: [],
      faqs: [{ isActive: true }],
      activeLinkCount: 0,
    });
    const ready = Object.fromEntries(
      summary.map((item) => [item.id, item.ready]),
    );

    expect(ready).toMatchObject({
      campaign: false,
      gallery: false,
      reviews: false,
      faq: true,
    });
  });

  it("reports only content that is eligible for public rendering", () => {
    const summary = getPageSourceSummary({
      now: new Date("2026-11-17T00:00:00.000Z"),
      branchIsActive: true,
      logoPath: null,
      campaigns: [
        {
          isActive: true,
          activeFrom: new Date("2026-11-01"),
          activeUntil: null,
          bannerPath: "campaigns/live.webp",
        },
        {
          isActive: true,
          activeFrom: new Date("2026-11-02"),
          activeUntil: null,
          bannerPath: null,
        },
        {
          isActive: true,
          activeFrom: new Date("2026-12-01"),
          activeUntil: null,
          bannerPath: "campaigns/later.webp",
        },
      ],
      gallery: [{ isActive: true }],
      activeCtaCount: 2,
      reviewSource: {
        isEnabled: true,
        minimumRating: 4,
        maximumReviews: 6,
        displayMode: "manual",
      },
      reviews: [
        {
          isHidden: false,
          isSelected: true,
          rating: 5,
          relativeTimeId: "2 hari lalu",
          reviewTextId: "Bagus",
        },
        {
          isHidden: false,
          isSelected: false,
          rating: 5,
          relativeTimeId: "3 hari lalu",
          reviewTextId: "Bagus sekali",
        },
      ],
      faqs: [{ isActive: true }],
      activeLinkCount: 1,
    });

    expect(summary).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "campaign", detail: "1 siap tampil" }),
        expect.objectContaining({ id: "reviews", detail: "1 siap tampil" }),
        expect.objectContaining({ id: "faq", detail: "1 aktif" }),
      ]),
    );
  });
});
