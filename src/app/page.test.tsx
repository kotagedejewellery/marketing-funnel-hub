import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PublicPageError from "./error";
import { LinkBio } from "@/components/public/link-bio";
import type { PublicContent } from "@/modules/public-content/data";

afterEach(() => {
  vi.unstubAllGlobals();
});

const emptyContent: PublicContent = {
  mediaPublicBaseUrl: "https://example.com/media",
  site: {
    siteName: "KGJ",
    headline: null,
    introduction: null,
    showProfileName: true,
    showHeadline: true,
    showIntroduction: true,
    logoUrl: null,
    privacyUrl: null,
  },
  campaign: null,
  gallery: [],
  reviews: null,
  products: [],
  links: [],
  faqs: [],
  tracking: { pixelId: null, whatsappCtaMetaEvent: null },
  sections: [
    {
      sectionKey: "brand_header",
      publicTitle: null,
      spacingAfter: "normal",
      showDivider: false,
    },
    {
      sectionKey: "products",
      publicTitle: null,
      spacingAfter: "normal",
      showDivider: false,
    },
    {
      sectionKey: "footer",
      publicTitle: null,
      spacingAfter: "normal",
      showDivider: false,
    },
  ],
  blocks: [
    {
      kind: "section",
      section: {
        sectionKey: "brand_header",
        publicTitle: null,
        spacingAfter: "normal",
        showDivider: false,
      },
    },
    {
      kind: "section",
      section: {
        sectionKey: "products",
        publicTitle: null,
        spacingAfter: "normal",
        showDivider: false,
      },
    },
    {
      kind: "section",
      section: {
        sectionKey: "footer",
        publicTitle: null,
        spacingAfter: "normal",
        showDivider: false,
      },
    },
  ],
  pageBranch: { id: "branch-1", name: "Solo", slug: "solo" },
  builderBlocks: null,
};

describe("public Link Bio", () => {
  it("keeps campaign content and destination when a builder uses the campaign block", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          campaign: {
            id: "campaign-1",
            title: "Koleksi baru",
            description: "Datang ke butik minggu ini.",
            bannerUrl: "https://example.com/campaign.jpg",
            targetUrl: "https://example.com/koleksi",
          },
          sections: [
            ...emptyContent.sections,
            {
              sectionKey: "campaign_banner",
              publicTitle: null,
              spacingAfter: "normal",
              showDivider: false,
            },
          ],
          builderBlocks: [
            {
              id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
              type: "section",
              sectionKey: "campaign_banner",
              width: "full",
              isVisible: true,
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("link", { name: "Koleksi baru" })).toHaveAttribute(
      "href",
      "https://example.com/koleksi",
    );
    expect(screen.getByText("Koleksi baru")).toBeVisible();
    expect(screen.getByText("Datang ke butik minggu ini.")).toBeVisible();
  });

  it("does not revive a section that Marketing has hidden", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          campaign: {
            id: "campaign-1",
            title: "Tidak boleh tampil",
            description: null,
            bannerUrl: "https://example.com/campaign.jpg",
            targetUrl: null,
          },
          sections: [],
          builderBlocks: [
            {
              id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
              type: "section",
              sectionKey: "campaign_banner",
              width: "full",
              isVisible: true,
            },
          ],
        }}
      />,
    );

    expect(screen.queryByText("Tidak boleh tampil")).not.toBeInTheDocument();
  });

  it("uses the viewport-centering container for public content", () => {
    render(<LinkBio content={emptyContent} />);

    expect(
      screen.getByRole("main").querySelector("#main-content")?.parentElement,
    ).toHaveClass("kgj-public-content");
  });

  it("shows an honest empty state when products have not been published", () => {
    render(<LinkBio content={emptyContent} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "KGJ" }),
    ).toBeVisible();
    expect(screen.getByText(/belum tersedia/i)).toBeVisible();
    expect(
      screen.queryByRole("link", { name: /whatsapp/i }),
    ).not.toBeInTheDocument();
  });

  it("falls back to the established page when a published builder layout is empty", () => {
    render(<LinkBio content={{ ...emptyContent, builderBlocks: [] }} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "KGJ" }),
    ).toBeVisible();
  });

  it("shows multiple branch products with direct WhatsApp links", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          products: [
            {
              id: "product-1",
              assignmentId: "assignment-1",
              name: "Wedding Ring",
              slug: "wedding-ring",
              description: "Cincin custom",
              branches: [
                {
                  id: "branch-1",
                  name: "Solo",
                  slug: "solo",
                  ctaLabel: "Hubungi via WhatsApp",
                  whatsappUrl: "https://wa.me/628123456789?text=Halo",
                  metaEventName: null,
                },
              ],
            },
            {
              id: "product-2",
              assignmentId: "assignment-2",
              name: "Nusantara Series",
              slug: "nusantara-series",
              description: "Cincin motif Nusantara",
              branches: [
                {
                  id: "branch-1",
                  name: "Solo",
                  slug: "solo",
                  ctaLabel: "Konsultasi Nusantara",
                  whatsappUrl: "https://wa.me/628123456789?text=Nusantara",
                  metaEventName: null,
                },
              ],
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Wedding Ring" })).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Nusantara Series" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", {
        name: /Hubungi via WhatsApp, WhatsApp Solo/i,
      }),
    ).toHaveAttribute("href", "https://wa.me/628123456789?text=Halo");
    expect(
      screen.getByRole("link", {
        name: /Konsultasi Nusantara, WhatsApp Solo/i,
      }),
    ).toHaveAttribute("href", "https://wa.me/628123456789?text=Nusantara");
  });

  it("places individual custom and WhatsApp CTAs in the saved page order", () => {
    const product = {
      id: "product-1",
      assignmentId: "assignment-1",
      name: "Wedding Ring",
      slug: "wedding-ring",
      description: null,
      branches: [
        {
          id: "branch-1",
          name: "Solo",
          slug: "solo",
          ctaLabel: "Hubungi via WhatsApp",
          whatsappUrl: "https://wa.me/628123456789?text=Halo",
          metaEventName: null,
        },
      ],
    };
    const link = {
      id: "link-1",
      label: "Lihat katalog",
      url: "https://example.com/catalog",
      linkType: "cta" as const,
      platform: null,
      iconKey: "catalog",
      buttonStyle: "outline" as const,
      metaEventName: null,
    };

    render(
      <LinkBio
        content={{
          ...emptyContent,
          products: [product],
          links: [link],
          blocks: [
            {
              kind: "section",
              section: {
                sectionKey: "products",
                publicTitle: "Pilihan produk",
                spacingAfter: "normal",
                showDivider: false,
              },
            },
            { kind: "link", link },
            { kind: "product", product },
          ],
        }}
      />,
    );

    const catalog = screen.getByRole("link", { name: "Lihat katalog" });
    const whatsapp = screen.getByRole("link", {
      name: /Hubungi via WhatsApp, WhatsApp Solo/i,
    });
    expect(
      screen.getByRole("heading", { name: "Pilihan produk" }),
    ).toBeVisible();
    expect(
      screen.getAllByRole("link", {
        name: /Hubungi via WhatsApp, WhatsApp Solo/i,
      }),
    ).toHaveLength(1);
    expect(catalog).toHaveClass("border-foreground");
    expect(catalog.compareDocumentPosition(whatsapp)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("hides a link list title in a saved page order until a link of its kind is placed", () => {
    const link = {
      id: "link-1",
      label: "Lokasi toko",
      url: "https://example.com/lokasi",
      linkType: "secondary" as const,
      platform: null,
      iconKey: null,
      buttonStyle: "primary" as const,
      metaEventName: null,
    };
    const titleBlock = (sectionKey: string, publicTitle: string) => ({
      kind: "section" as const,
      section: {
        sectionKey,
        publicTitle,
        spacingAfter: "normal" as const,
        showDivider: false,
      },
    });

    render(
      <LinkBio
        content={{
          ...emptyContent,
          links: [link],
          blocks: [
            titleBlock("secondary_links", "Tautan lainnya"),
            { kind: "link", link },
            titleBlock("social_links", "Temukan kami"),
          ],
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Tautan lainnya" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Lokasi toko" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Temukan kami" })).toBeNull();
  });

  it("shows gallery images independently from WhatsApp products", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          gallery: [
            {
              id: "gallery-1",
              title: "Koleksi Favorit",
              description: "Detail cincin bertekstur",
              altText: "Sepasang cincin nikah bertekstur",
              imageUrl: "/favorite.jpg",
            },
          ],
          sections: [
            {
              sectionKey: "gallery",
              publicTitle: null,
              spacingAfter: "normal",
              showDivider: false,
            },
          ],
          blocks: [
            {
              kind: "section",
              section: {
                sectionKey: "gallery",
                publicTitle: null,
                spacingAfter: "normal",
                showDivider: false,
              },
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole("img", { name: "Sepasang cincin nikah bertekstur" }),
    ).toHaveAttribute("src");
    expect(screen.getByText("Koleksi Favorit")).toBeVisible();
    expect(
      screen.queryByRole("link", { name: /WhatsApp/i }),
    ).not.toBeInTheDocument();
  });

  it("loads the logo and the first large image eagerly and the rest lazily", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
    const sectionOf = (sectionKey: string) => ({
      sectionKey,
      publicTitle: null,
      spacingAfter: "normal",
      showDivider: false,
    });
    const keys = ["profile_logo", "gallery", "campaign_banner"];
    render(
      <LinkBio
        content={{
          ...emptyContent,
          site: { ...emptyContent.site, logoUrl: "/logo.png" },
          campaign: {
            id: "campaign-1",
            title: "Promo September",
            description: null,
            bannerUrl: "/promo-september.jpg",
            targetUrl: null,
          },
          gallery: [1, 2].map((n) => ({
            id: `gallery-${n}`,
            title: null,
            description: null,
            altText: `Foto ${n}`,
            imageUrl: `/g${n}.jpg`,
          })),
          sections: keys.map(sectionOf),
          blocks: keys.map((key) => ({
            kind: "section" as const,
            section: sectionOf(key),
          })),
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Logo KGJ" })).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByRole("img", { name: "Foto 1" })).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByRole("img", { name: "Foto 2" })).toHaveAttribute(
      "loading",
      "lazy",
    );
    expect(
      screen.getByRole("img", { name: "Promo September" }),
    ).toHaveAttribute("loading", "lazy");
  });

  it("shows campaign artwork with its own title and description", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          campaign: {
            id: "campaign-1",
            title: "Promo September",
            description: "Penawaran khusus bulan ini",
            bannerUrl: "/promo-september.jpg",
            targetUrl: "https://example.com/promo",
          },
          sections: [
            {
              sectionKey: "campaign_banner",
              publicTitle: null,
              spacingAfter: "normal",
              showDivider: false,
            },
          ],
          blocks: [
            {
              kind: "section",
              section: {
                sectionKey: "campaign_banner",
                publicTitle: null,
                spacingAfter: "normal",
                showDivider: false,
              },
            },
          ],
        }}
      />,
    );

    const banner = screen.getByRole("img", { name: "Promo September" });
    expect(banner).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Promo September" }),
    ).toBeVisible();
    expect(screen.getByText("Penawaran khusus bulan ini")).toBeVisible();
    expect(banner.closest("a")).toHaveAttribute(
      "href",
      "https://example.com/promo",
    );
  });

  it("shows only selected Google reviews supplied by the public loader", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          reviews: {
            sourceUrl: "https://maps.google.com/maps/place/KGJ",
            items: [
              {
                id: "review-1",
                reviewerName: "Maria Prasasti",
                reviewerPhotoUrl: null,
                reviewerReviewCount: 1,
                rating: 5,
                relativeTime: "6 hari lalu",
                reviewText: "Pelayanan sangat memuaskan.",
              },
            ],
          },
          sections: [
            {
              sectionKey: "google_reviews",
              publicTitle: "Review kami",
              spacingAfter: "normal",
              showDivider: false,
            },
          ],
          blocks: [
            {
              kind: "section",
              section: {
                sectionKey: "google_reviews",
                publicTitle: "Review kami",
                spacingAfter: "normal",
                showDivider: false,
              },
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Review kami" })).toBeVisible();
    expect(screen.getByText("Maria Prasasti")).toBeVisible();
    expect(screen.getByText("Pelayanan sangat memuaskan.")).toBeVisible();
    expect(
      screen.queryByText("Geser untuk membaca ulasan lainnya"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Lihat di Google Maps" }),
    ).not.toBeInTheDocument();
  });

  it("applies a configured section gap and divider", () => {
    render(
      <LinkBio
        content={{
          ...emptyContent,
          sections: [
            {
              sectionKey: "products",
              publicTitle: null,
              spacingAfter: "compact",
              showDivider: true,
            },
          ],
          blocks: [
            {
              kind: "section",
              section: {
                sectionKey: "products",
                publicTitle: null,
                spacingAfter: "compact",
                showDivider: true,
              },
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("status").closest("section")).toHaveClass(
      "mb-6",
      "border-b",
    );
  });
});

it("offers a retry without exposing database errors", () => {
  const reset = vi.fn();
  render(<PublicPageError reset={reset} />);

  expect(screen.getByText(/belum dapat dimuat/i)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(reset).toHaveBeenCalledOnce();
});
