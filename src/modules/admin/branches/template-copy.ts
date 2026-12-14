import { asc, isNull } from "drizzle-orm";

import type { getDatabase } from "@/lib/db/client";
import { contentSections, faqs, siteSettings } from "@/lib/db/schema";
import { branchPageTitle } from "@/modules/public-content/branch-title";

type Transaction = Parameters<
  Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
>[0];

type Template = {
  siteName: string;
  headline: string | null;
  introduction: string | null;
  showProfileName: boolean;
  showHeadline: boolean;
  showIntroduction: boolean;
  logoPath: string | null;
  defaultCtaLabel: string;
};

// Standar & Template KGJ is copied into a branch once, when it is created.
// The branch then owns these values; later template changes never reach it.
export function branchValuesFromTemplate(
  template: Template,
  branchName: string,
  ctaLabel: string | null,
) {
  return {
    profileName: branchPageTitle(template.siteName, branchName),
    headline: template.headline,
    introduction: template.introduction,
    showProfileName: template.showProfileName,
    showHeadline: template.showHeadline,
    showIntroduction: template.showIntroduction,
    logoPath: template.logoPath,
    ctaLabel: ctaLabel ?? template.defaultCtaLabel,
  };
}

export async function readTemplate(tx: Transaction) {
  const [template] = await tx
    .select({
      siteName: siteSettings.siteName,
      headline: siteSettings.headline,
      introduction: siteSettings.introduction,
      showProfileName: siteSettings.showProfileName,
      showHeadline: siteSettings.showHeadline,
      showIntroduction: siteSettings.showIntroduction,
      logoPath: siteSettings.logoPath,
      defaultCtaLabel: siteSettings.defaultCtaLabel,
      defaultWhatsappMessage: siteSettings.defaultWhatsappMessage,
    })
    .from(siteSettings)
    .limit(1);
  if (!template) throw new Error("Standar & Template KGJ is missing.");
  return template;
}

// Call only for a branch created in the same transaction: it has no rows yet.
export async function copyTemplateRowsIntoBranch(
  tx: Transaction,
  branchId: string,
) {
  const [templateSections, templateFaqs] = await Promise.all([
    tx
      .select({
        sectionKey: contentSections.sectionKey,
        label: contentSections.label,
        publicTitle: contentSections.publicTitle,
        isActive: contentSections.isActive,
        spacingAfter: contentSections.spacingAfter,
        showDivider: contentSections.showDivider,
      })
      .from(contentSections)
      .where(isNull(contentSections.branchId))
      .orderBy(asc(contentSections.sortOrder), asc(contentSections.id)),
    tx
      .select({
        question: faqs.question,
        answer: faqs.answer,
        isActive: faqs.isActive,
      })
      .from(faqs)
      .where(isNull(faqs.branchId))
      .orderBy(asc(faqs.sortOrder), asc(faqs.id)),
  ]);
  if (templateSections.length)
    await tx.insert(contentSections).values(
      templateSections.map((section, sortOrder) => ({
        ...section,
        branchId,
        sortOrder,
      })),
    );
  if (templateFaqs.length)
    await tx
      .insert(faqs)
      .values(
        templateFaqs.map((faq, sortOrder) => ({ ...faq, branchId, sortOrder })),
      );
  return { sections: templateSections.length, faqs: templateFaqs.length };
}
