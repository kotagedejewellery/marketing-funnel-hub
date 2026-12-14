import * as z from "zod";

const visibilitySchema = z
  .enum(["show", "hide"])
  .transform((value) => value === "show");

export const branchSectionKeys = [
  "profile_logo",
  "brand_header",
  "campaign_banner",
  "gallery",
  "products",
  "google_reviews",
  "faq",
  "secondary_links",
  "social_links",
  "footer",
] as const;

export const branchSectionLabels: Record<
  (typeof branchSectionKeys)[number],
  string
> = {
  profile_logo: "Logo profil",
  brand_header: "Profil",
  campaign_banner: "Konten unggulan",
  gallery: "Galeri Produk",
  products: "Tombol WhatsApp",
  google_reviews: "Ulasan Google",
  faq: "FAQ",
  secondary_links: "Tautan tambahan",
  social_links: "Media sosial",
  footer: "Footer",
};

export function sectionSupportsPublicTitle(sectionKey: string) {
  return ![
    "profile_logo",
    "brand_header",
    "campaign_banner",
    "footer",
  ].includes(sectionKey);
}

export const branchPageSchema = z
  .object({
    branchId: z.uuid(),
    profileName: z
      .string()
      .trim()
      .max(160)
      .transform((value) => value || null),
    headline: z
      .string()
      .trim()
      .max(160)
      .transform((value) => value || null),
    introduction: z
      .string()
      .trim()
      .max(1000)
      .transform((value) => value || null),
    profileNameVisibility: visibilitySchema,
    headlineVisibility: visibilitySchema,
    introductionVisibility: visibilitySchema,
  })
  .transform(
    ({
      profileNameVisibility,
      headlineVisibility,
      introductionVisibility,
      ...profile
    }) => ({
      ...profile,
      showProfileName: profileNameVisibility,
      showHeadline: headlineVisibility,
      showIntroduction: introductionVisibility,
    }),
  );
