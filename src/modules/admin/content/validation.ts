import * as z from "zod";

import { isAllowedPublicUrl } from "@/modules/admin/url-validation";

const profileVisibilitySchema = z
  .literal("on")
  .optional()
  .transform((value) => value === "on");

// Standar & Template KGJ has two dialogs. Live settings reach every Link Bio
// at once; template values are only copied when a branch or WhatsApp button
// is created. Each dialog saves its own fields and never the other group.
export const liveSettingsSchema = z.object({
  defaultLinkBioBranchId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((value) => value || null),
  privacyUrl: z
    .string()
    .trim()
    .max(2048)
    .transform((value) => value || null)
    .refine(
      (value) => !value || isAllowedPublicUrl(value),
      "Gunakan URL HTTPS yang valid.",
    ),
});

export const templateSettingsSchema = z.object({
  siteName: z.string().trim().min(1, "Nama situs wajib diisi.").max(120),
  showProfileName: profileVisibilitySchema,
  showHeadline: profileVisibilitySchema,
  showIntroduction: profileVisibilitySchema,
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
  defaultWhatsappMessage: z
    .string()
    .trim()
    .min(1, "Pesan WhatsApp wajib diisi.")
    .max(500)
    .refine(
      (value) =>
        !/[{}]/.test(
          value.replaceAll("{product}", "").replaceAll("{branch}", ""),
        ),
      "Hanya variabel {product} dan {branch} yang didukung.",
    ),
  defaultCtaLabel: z.string().trim().min(1, "Label CTA wajib diisi.").max(80),
});

export const settingsSchema = liveSettingsSchema.extend(
  templateSettingsSchema.shape,
);

export type SettingsScope = "live" | "template";

export function settingsSchemaFor(scope: unknown) {
  if (scope === "live") return liveSettingsSchema;
  if (scope === "template") return templateSettingsSchema;
  return null;
}

export const sectionActionSchema = z.object({
  id: z.uuid(),
  operation: z.enum([
    "up",
    "down",
    "activate",
    "deactivate",
    "title",
    "layout",
    "settings",
  ]),
  publicTitle: z
    .string()
    .trim()
    .max(160)
    .transform((value) => value || null)
    .optional(),
  spacingAfter: z
    .enum(["compact", "normal", "relaxed"])
    .optional()
    .default("normal"),
  showDivider: z
    .literal("on")
    .optional()
    .transform((value) => value === "on"),
});
