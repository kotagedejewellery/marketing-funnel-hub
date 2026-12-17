export type PageSourceSummaryItem = {
  id: string;
  label: string;
  detail: string;
  /** false: the section this data fills renders nothing publicly yet. */
  ready?: boolean;
};

// On a builder page an active item shows only once it is on the canvas.
function readiness(active: number, onPage: number | undefined) {
  return onPage === undefined || onPage >= active
    ? `${active} siap tampil`
    : `${active} aktif · ${onPage} di halaman`;
}

export function getPageSourceSummary({
  now,
  branchIsActive,
  logoPath,
  campaigns,
  gallery,
  activeCtaCount,
  reviewSource,
  reviews,
  faqs,
  activeLinkCount,
  ctaOnPageCount,
  linkOnPageCount,
}: {
  now: Date;
  branchIsActive: boolean;
  logoPath: string | null;
  campaigns: {
    isActive: boolean;
    activeFrom: Date | null;
    activeUntil: Date | null;
    bannerPath: string | null;
  }[];
  gallery: { isActive: boolean }[];
  activeCtaCount: number;
  /** Active buttons placed on a builder page; omit for a legacy page. */
  ctaOnPageCount?: number;
  reviewSource: {
    isEnabled: boolean;
    minimumRating: number;
    maximumReviews: number;
    displayMode: "automatic" | "manual";
  } | null;
  reviews: {
    isHidden: boolean;
    isSelected: boolean;
    rating: number;
    relativeTimeId: string | null;
    reviewTextId: string | null;
  }[];
  faqs: { isActive: boolean }[];
  activeLinkCount: number;
  /** Active links placed on a builder page; omit for a legacy page. */
  linkOnPageCount?: number;
}): PageSourceSummaryItem[] {
  // The public page shows a campaign only with its banner image.
  const eligibleCampaigns = campaigns.filter(
    (campaign) =>
      campaign.isActive &&
      Boolean(campaign.bannerPath) &&
      (!campaign.activeFrom || campaign.activeFrom <= now) &&
      (!campaign.activeUntil || campaign.activeUntil >= now),
  );
  const visibleReviews = reviewSource?.isEnabled
    ? reviews
        .filter(
          (review) =>
            !review.isHidden &&
            review.rating >= reviewSource.minimumRating &&
            (reviewSource.displayMode === "automatic" || review.isSelected) &&
            review.relativeTimeId !== null &&
            review.reviewTextId !== null,
        )
        .slice(0, reviewSource.maximumReviews)
    : [];

  return [
    {
      id: "profile",
      label: "Profil & logo",
      detail: logoPath ? "Logo tersedia" : "Belum ada logo",
    },
    {
      id: "campaign",
      label: "Konten unggulan",
      detail: `${eligibleCampaigns.length} siap tampil`,
      ready: eligibleCampaigns.length > 0,
    },
    {
      id: "gallery",
      label: "Galeri produk",
      detail: `${gallery.filter((item) => item.isActive).length} aktif`,
      ready: gallery.some((item) => item.isActive),
    },
    {
      id: "cta",
      label: "Tombol WhatsApp",
      detail: branchIsActive
        ? readiness(activeCtaCount, ctaOnPageCount)
        : "Cabang nonaktif",
    },
    {
      id: "reviews",
      label: "Ulasan Google",
      detail: reviewSource?.isEnabled
        ? `${visibleReviews.length} siap tampil`
        : "Tidak ditampilkan",
      ready: Boolean(reviewSource?.isEnabled) && visibleReviews.length > 0,
    },
    {
      id: "faq",
      label: "FAQ",
      detail: `${faqs.filter((item) => item.isActive).length} aktif`,
      ready: faqs.some((item) => item.isActive),
    },
    {
      id: "links",
      label: "Tautan & sosial",
      detail: branchIsActive
        ? readiness(activeLinkCount, linkOnPageCount)
        : "Cabang nonaktif",
    },
  ];
}
