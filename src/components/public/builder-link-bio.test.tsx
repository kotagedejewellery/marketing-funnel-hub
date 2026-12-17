import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PublicContent } from "@/modules/public-content/data";

import {
  BuilderFreeBlock,
  BuilderLinkBio,
  BuilderSection,
} from "./builder-link-bio";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BuilderFreeBlock", () => {
  it("renders an exact text size with its selected visual style", () => {
    render(
      <BuilderFreeBlock
        block={{
          id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "rich_text",
          text: "Hubungi kami",
          fontSize: 18,
          fontUnit: "pt",
          isBold: true,
          isItalic: true,
          textAlign: "center",
          width: "full",
          isVisible: true,
        }}
      />,
    );

    expect(screen.getByText("Hubungi kami")).toHaveStyle({
      fontSize: "18pt",
      fontStyle: "italic",
      fontWeight: "700",
      lineHeight: "1.5",
      textAlign: "center",
    });
    expect(screen.getByText("Hubungi kami")).toHaveClass("break-words");
  });

  it("renders the selected semantic heading level", () => {
    render(
      <BuilderFreeBlock
        block={{
          id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "heading",
          text: "Koleksi cincin",
          level: "h3",
          isBold: true,
          isItalic: false,
          textAlign: "left",
          width: "full",
          isVisible: true,
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "Koleksi cincin" }),
    ).toBeVisible();
  });

  it("keeps legacy custom HTML safe to render", () => {
    const { container } = render(
      <BuilderFreeBlock
        block={{
          id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "html",
          html: "<p>Konten lama</p><script>alert(1)</script>",
          width: "full",
          isVisible: true,
        }}
      />,
    );

    expect(screen.getByText("Konten lama")).toBeVisible();
    expect(container.querySelector("script")).toBeNull();
  });

  it("renders a custom section title instead of its source fallback", () => {
    render(
      <BuilderSection
        content={
          {
            faqs: [
              {
                id: "faq-1",
                question: "Apakah tersedia?",
                answer: "Tersedia.",
              },
            ],
          } as PublicContent
        }
        section={
          {
            sectionKey: "faq",
            publicTitle: null,
            spacingAfter: "normal",
            showDivider: false,
          } as PublicContent["sections"][number]
        }
        block={{
          id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "section",
          sectionKey: "faq",
          title: {
            mode: "custom",
            text: "Tanya jawab",
            level: "h3",
            fontSize: 20,
            fontUnit: "pt",
            lineHeight: 1.4,
            isBold: true,
            isItalic: false,
            textAlign: "center",
          },
          width: "full",
          isVisible: true,
        }}
      />,
    );

    const title = screen.getByRole("heading", {
      level: 3,
      name: "Tanya jawab",
    });
    expect(title).toHaveStyle({
      fontSize: "20pt",
      lineHeight: "1.4",
      textAlign: "center",
    });
    expect(screen.queryByRole("heading", { name: "FAQ" })).toBeNull();
  });

  it("keeps the source title for legacy layouts and hides only the heading", () => {
    const content = {
      faqs: [
        {
          id: "faq-1",
          question: "Apakah tersedia?",
          answer: "Tersedia.",
        },
      ],
    } as PublicContent;
    const section = {
      sectionKey: "faq",
      publicTitle: "FAQ",
      spacingAfter: "normal",
      showDivider: false,
    } as PublicContent["sections"][number];

    const { rerender } = render(
      <BuilderSection
        content={content}
        section={section}
        block={{
          id: "7f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "section",
          sectionKey: "faq",
          width: "full",
          isVisible: true,
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "FAQ" }),
    ).toBeVisible();

    rerender(
      <BuilderSection
        content={content}
        section={section}
        block={{
          id: "8f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "section",
          sectionKey: "faq",
          title: {
            mode: "hidden",
            level: "h2",
            isBold: true,
            isItalic: false,
            textAlign: "left",
          },
          width: "full",
          isVisible: true,
        }}
      />,
    );

    expect(screen.queryByRole("heading", { name: "FAQ" })).toBeNull();
    expect(screen.getByText("Apakah tersedia?")).toBeVisible();
  });

  it("shows a link list title only while the page has links of that kind", () => {
    const section = {
      sectionKey: "social_links",
      publicTitle: "Temukan kami",
      spacingAfter: "normal",
      showDivider: false,
    } as PublicContent["sections"][number];
    const block = {
      id: "9f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
      type: "section",
      sectionKey: "social_links",
      width: "full",
      isVisible: true,
    } as const;
    const secondaryOnly = {
      links: [{ id: "link-1", label: "Lokasi toko", linkType: "secondary" }],
    } as PublicContent;

    const { rerender } = render(
      <BuilderSection
        content={secondaryOnly}
        section={section}
        block={block}
      />,
    );
    expect(screen.queryByRole("heading", { name: "Temukan kami" })).toBeNull();

    rerender(
      <BuilderSection
        content={
          {
            links: [{ id: "link-2", label: "Instagram", linkType: "social" }],
          } as PublicContent
        }
        section={section}
        block={block}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Temukan kami" }),
    ).toBeVisible();

    rerender(
      <BuilderSection
        content={{ links: [] } as unknown as PublicContent}
        section={{
          ...section,
          sectionKey: "secondary_links",
          publicTitle: "Tautan lainnya",
        }}
        block={{ ...block, sectionKey: "secondary_links" }}
      />,
    );
    expect(
      screen.queryByRole("heading", { name: "Tautan lainnya" }),
    ).toBeNull();
  });

  it("hides a link list title when none of its links are placed on the page", () => {
    render(
      <BuilderSection
        content={
          {
            links: [{ id: "link-2", label: "Instagram", linkType: "social" }],
          } as PublicContent
        }
        section={
          {
            sectionKey: "social_links",
            publicTitle: "Temukan kami",
            spacingAfter: "normal",
            showDivider: false,
          } as PublicContent["sections"][number]
        }
        block={{
          id: "af16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "section",
          sectionKey: "social_links",
          width: "full",
          isVisible: true,
        }}
        linkTypesOnPage={new Set(["secondary"])}
      />,
    );

    expect(screen.queryByRole("heading", { name: "Temukan kami" })).toBeNull();
  });
});

const uuid = (n: number) => `${n}f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4`;
const section = (sectionKey: string, publicTitle: string | null = null) => ({
  sectionKey,
  publicTitle,
  spacingAfter: "normal",
  showDivider: false,
});
const appearanceContent = {
  mediaPublicBaseUrl: "https://example.com/media",
  site: {
    siteName: "KGJ Pusat",
    headline: "Perhiasan perak",
    introduction: null,
    showProfileName: true,
    showHeadline: true,
    showIntroduction: true,
    logoUrl: null,
    privacyUrl: "https://example.com/privasi",
  },
  campaign: {
    id: "campaign-1",
    title: "Koleksi baru",
    description: "Datang minggu ini.",
    bannerUrl: "https://example.com/campaign.jpg",
    targetUrl: null,
  },
  gallery: [1, 2, 3].map((n) => ({
    id: `gallery-${n}`,
    imageUrl: `https://example.com/g${n}.jpg`,
    altText: `Foto ${n}`,
    title: null,
    description: null,
  })),
  reviews: {
    sourceUrl: "https://maps.google.com/maps/place/KGJ",
    items: [1, 2].map((n) => ({
      id: `review-${n}`,
      reviewerName: `Pengulas ${n}`,
      reviewerPhotoUrl: null,
      reviewerReviewCount: 1,
      rating: 5,
      relativeTime: "6 hari lalu",
      reviewText: `Ulasan ${n}`,
    })),
  },
  products: [
    {
      id: "product-1",
      assignmentId: uuid(1),
      name: "Cincin perak",
      slug: "cincin-perak",
      description: "Perak 925.",
      branches: [
        {
          id: "branch-1",
          name: "Pusat",
          slug: "pusat",
          ctaLabel: "Hubungi via WhatsApp",
          whatsappUrl: "https://wa.me/628123456789?text=Halo",
          metaEventName: null,
        },
      ],
    },
  ],
  links: [
    {
      id: uuid(2),
      label: "Katalog",
      url: "https://example.com/katalog",
      linkType: "cta",
      platform: null,
      iconKey: null,
      buttonStyle: "primary",
      metaEventName: null,
    },
  ],
  faqs: [1, 2].map((n) => ({
    id: `faq-${n}`,
    question: `Pertanyaan ${n}`,
    answer: `Jawaban ${n}`,
  })),
  tracking: { pixelId: null, whatsappCtaMetaEvent: null },
  sections: [
    section("profile_logo"),
    section("brand_header"),
    section("campaign_banner"),
    section("gallery", "Galeri"),
    section("google_reviews", "Ulasan"),
    section("faq", "FAQ"),
    section("footer"),
  ],
  blocks: [],
  pageBranch: { id: "branch-1", name: "Pusat", slug: "pusat" },
  builderBlocks: null,
} as unknown as PublicContent;

function renderBuilderPage(blocks: unknown[]) {
  return render(
    <BuilderLinkBio
      content={{
        ...appearanceContent,
        builderBlocks: blocks.map((block, index) => ({
          id: uuid(index + 3),
          width: "full",
          isVisible: true,
          ...(block as object),
        })),
      }}
      trackingContext={null}
      preview
    />,
  );
}

describe("Builder block appearance", () => {
  it("styles WhatsApp buttons, links, and headings from their block settings", () => {
    renderBuilderPage([
      {
        type: "heading",
        text: "Koleksi",
        level: "h2",
        fontSize: 40,
        lineHeight: 1.2,
      },
      {
        type: "product_cta",
        assignmentId: uuid(1),
        buttonStyle: "outline",
        showDescription: false,
        textAlign: "left",
      },
      {
        type: "link",
        linkId: uuid(2),
        buttonStyle: "card",
        textAlign: "center",
      },
    ]);

    expect(screen.getByRole("heading", { name: "Koleksi" })).toHaveStyle({
      fontSize: "40px",
      lineHeight: "1.2",
    });
    const whatsapp = screen.getByRole("link", {
      name: /Hubungi via WhatsApp, WhatsApp Pusat/,
    });
    expect(whatsapp).toHaveClass("border-foreground");
    expect(whatsapp).toHaveAttribute(
      "href",
      "https://wa.me/628123456789?text=Halo",
    );
    expect(whatsapp).toHaveAttribute("data-track", "whatsapp");
    expect(screen.queryByText("Perak 925.")).not.toBeInTheDocument();
    expect(screen.getByText("Cincin perak").parentElement).toHaveClass(
      "text-left",
    );
    const link = screen.getByRole("link", { name: "Katalog" });
    expect(link).toHaveClass("bg-card");
    expect(link).toHaveAttribute("data-track", "link");
    expect(screen.getByText("Katalog")).toHaveClass("text-center");
  });

  it("frames an image with its ratio, corners, and caption", () => {
    renderBuilderPage([
      {
        type: "image",
        path: `builder/${uuid(1)}/${uuid(2)}.webp`,
        alt: "Etalase",
        caption: "Etalase cabang pusat",
        aspectRatio: "16:9",
        corner: "square",
      },
    ]);

    expect(screen.getByRole("img", { name: "Etalase" })).toHaveClass(
      "aspect-video",
      "rounded-none",
    );
    expect(screen.getByText("Etalase cabang pusat").tagName).toBe("FIGCAPTION");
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
    render(
      <BuilderLinkBio
        content={{
          ...appearanceContent,
          site: {
            ...appearanceContent.site,
            logoUrl: "https://example.com/logo.png",
          },
          builderBlocks: ["profile_logo", "campaign_banner", "gallery"].map(
            (sectionKey, index) => ({
              id: uuid(index + 3),
              type: "section",
              sectionKey,
              width: "full",
              isVisible: true,
            }),
          ),
        }}
        trackingContext={null}
        preview
      />,
    );

    expect(screen.getByRole("img", { name: "Logo KGJ Pusat" })).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByRole("img", { name: "Koleksi baru" })).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByRole("img", { name: "Foto 1" })).toHaveAttribute(
      "loading",
      "lazy",
    );
  });

  it("loads the first gallery photo eagerly when it is the first large image", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
    renderBuilderPage([
      { type: "section", sectionKey: "gallery" },
      { type: "section", sectionKey: "campaign_banner" },
    ]);

    expect(screen.getByRole("img", { name: "Foto 1" })).toHaveAttribute(
      "loading",
      "eager",
    );
    expect(screen.getByRole("img", { name: "Foto 2" })).toHaveAttribute(
      "loading",
      "lazy",
    );
    expect(screen.getByRole("img", { name: "Koleksi baru" })).toHaveAttribute(
      "loading",
      "lazy",
    );
  });

  it("applies each data section's own appearance settings", () => {
    renderBuilderPage([
      {
        type: "section",
        sectionKey: "profile_logo",
        appearance: { logoSize: "lg", logoShape: "rounded" },
      },
      {
        type: "section",
        sectionKey: "brand_header",
        appearance: { nameSize: "lg", textAlign: "left" },
      },
      {
        type: "section",
        sectionKey: "campaign_banner",
        appearance: { showTitle: false, imageRatio: "1:1" },
      },
      {
        type: "section",
        sectionKey: "gallery",
        appearance: { galleryLayout: "grid", galleryInitialCount: 2 },
      },
      {
        type: "section",
        sectionKey: "google_reviews",
        appearance: { reviewLimit: 1 },
      },
      {
        type: "section",
        sectionKey: "faq",
        appearance: { faqStyle: "line", faqOpenFirst: true },
      },
      {
        type: "section",
        sectionKey: "footer",
        appearance: { footerLayout: "center", showPrivacyLink: false },
      },
    ]);

    expect(screen.getByText("KJ")).toHaveClass("size-32", "rounded-2xl");
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-4xl");
    expect(screen.getByRole("heading", { level: 1 }).parentElement).toHaveClass(
      "text-left",
    );
    expect(screen.queryByText("Koleksi baru")).not.toBeInTheDocument();
    expect(screen.getByText("Datang minggu ini.")).toBeVisible();
    expect(screen.getByRole("img", { name: "Koleksi baru" })).toHaveClass(
      "aspect-square",
    );
    const gallery = screen.getByRole("list", { name: "Galeri produk" });
    expect(gallery).toHaveClass("grid");
    expect(within(gallery).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Lihat semua koleksi (3)")).toBeInTheDocument();
    expect(screen.getByText("Ulasan 1")).toBeInTheDocument();
    expect(screen.queryByText("Ulasan 2")).not.toBeInTheDocument();
    expect(screen.getByText("Pertanyaan 1").closest("details")).toHaveAttribute(
      "open",
    );
    expect(
      screen.getByText("Pertanyaan 2").closest("details"),
    ).not.toHaveAttribute("open");
    expect(screen.getByText("Pertanyaan 1").closest("div")).not.toHaveClass(
      "bg-card",
    );
    expect(screen.getByRole("contentinfo")).toHaveClass("justify-center");
    expect(
      screen.queryByRole("link", { name: "Privasi" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the established look when a block has no appearance settings", () => {
    renderBuilderPage([
      { type: "product_cta", assignmentId: uuid(1) },
      { type: "section", sectionKey: "profile_logo" },
      { type: "section", sectionKey: "footer" },
    ]);

    expect(
      screen.getByRole("link", { name: /Hubungi via WhatsApp/ }),
    ).toHaveClass("bg-[#0e0d0d]");
    expect(screen.getByText("Perak 925.")).toBeVisible();
    expect(screen.getByText("KJ")).toHaveClass("size-24", "rounded-full");
    expect(screen.getByRole("contentinfo")).toHaveClass("justify-between");
    expect(screen.getByRole("link", { name: "Privasi" })).toBeVisible();
  });
});
