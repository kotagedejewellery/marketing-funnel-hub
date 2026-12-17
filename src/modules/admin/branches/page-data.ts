import "server-only";

import { and, asc, count, desc, eq } from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import { serverEnv } from "@/lib/env/server";
import {
  branches,
  campaigns,
  branchGoogleReviews,
  branchMetaTrackingConfigs,
  branchPageBuilderLayouts,
  branchReviewSources,
  contentSections,
  faqs,
  galleryItems,
  links,
  pageBlocks,
  productBranches,
  products,
  siteSettings,
} from "@/lib/db/schema";
import { pageBuilderBlocksSchema } from "@/modules/page-builder/schema";

import { getBranch } from "./data";
import { branchSectionKeys, branchSectionLabels } from "./page-validation";
import {
  isMetaCapiTokenDecryptable,
  whatsappCtaMetaEventForConfig,
} from "@/modules/tracking/branch-meta-config";
import {
  initialPageBuilderBlocks,
  type LegacyBuilderBlock,
} from "@/modules/page-builder/initial-blocks";

function withSectionLabel<T extends { sectionKey: string; label: string }>(
  section: T,
) {
  const sectionKey = branchSectionKeys.find(
    (candidate) => candidate === section.sectionKey,
  );
  return {
    ...section,
    label: sectionKey ? branchSectionLabels[sectionKey] : section.label,
  };
}

function isBranchSectionKey(
  value: string | null,
): value is (typeof branchSectionKeys)[number] {
  return Boolean(
    value && branchSectionKeys.some((sectionKey) => sectionKey === value),
  );
}

export async function getBranchPageSettings(id: string) {
  const branch = await getBranch(id);
  const db = getDatabase();
  const sections = await db
    .select()
    .from(contentSections)
    .where(eq(contentSections.branchId, branch.id))
    .orderBy(asc(contentSections.sortOrder), asc(contentSections.id));
  const [
    branchCampaigns,
    branchLinks,
    branchFaqs,
    branchGallery,
    reviewSourceRows,
    branchReviews,
    productRows,
    liveBranchCountRows,
    assignmentRows,
    metaTrackingRows,
    pageBlockRows,
    builderLayouts,
    siteSettingsRows,
  ] = await Promise.all([
    db
      .select()
      .from(campaigns)
      .where(eq(campaigns.branchId, branch.id))
      .orderBy(asc(campaigns.sortOrder), desc(campaigns.createdAt)),
    db
      .select()
      .from(links)
      .where(eq(links.branchId, branch.id))
      .orderBy(asc(links.sortOrder), asc(links.id)),
    db
      .select()
      .from(faqs)
      .where(eq(faqs.branchId, branch.id))
      .orderBy(asc(faqs.sortOrder), asc(faqs.id)),
    db
      .select()
      .from(galleryItems)
      .where(eq(galleryItems.branchId, branch.id))
      .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id)),
    db
      .select()
      .from(branchReviewSources)
      .where(eq(branchReviewSources.branchId, branch.id))
      .limit(1),
    db
      .select()
      .from(branchGoogleReviews)
      .where(eq(branchGoogleReviews.branchId, branch.id))
      .orderBy(asc(branchGoogleReviews.sortOrder), asc(branchGoogleReviews.id)),
    db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        isActive: products.isActive,
        sortOrder: products.sortOrder,
      })
      .from(products)
      .orderBy(asc(products.sortOrder), asc(products.name)),
    db
      .select({ productId: productBranches.productId, value: count() })
      .from(productBranches)
      .innerJoin(branches, eq(productBranches.branchId, branches.id))
      .where(
        and(eq(productBranches.isActive, true), eq(branches.isActive, true)),
      )
      .groupBy(productBranches.productId),
    db
      .select({
        id: productBranches.id,
        productId: productBranches.productId,
        displayName: productBranches.displayName,
        description: productBranches.description,
        ctaLabel: productBranches.ctaLabel,
        whatsappMessageTemplate: productBranches.whatsappMessageTemplate,
        metaEventName: productBranches.metaEventName,
        isActive: productBranches.isActive,
        sortOrder: productBranches.sortOrder,
      })
      .from(productBranches)
      .where(eq(productBranches.branchId, branch.id)),
    db
      .select({
        mode: branchMetaTrackingConfigs.mode,
        pixelId: branchMetaTrackingConfigs.pixelId,
        capiTokenConfigured: branchMetaTrackingConfigs.capiAccessTokenEncrypted,
        testEventCodeConfigured:
          branchMetaTrackingConfigs.capiTestEventCodeEncrypted,
        ctaMetaEvent: branchMetaTrackingConfigs.ctaMetaEvent,
      })
      .from(branchMetaTrackingConfigs)
      .where(eq(branchMetaTrackingConfigs.branchId, branch.id))
      .limit(1),
    db
      .select()
      .from(pageBlocks)
      .where(eq(pageBlocks.branchId, branch.id))
      .orderBy(asc(pageBlocks.sortOrder), asc(pageBlocks.id)),
    db
      .select({
        draftBlocks: branchPageBuilderLayouts.draftBlocks,
        publishedBlocks: branchPageBuilderLayouts.publishedBlocks,
        isPublished: branchPageBuilderLayouts.isPublished,
        revision: branchPageBuilderLayouts.revision,
        publishedAt: branchPageBuilderLayouts.publishedAt,
      })
      .from(branchPageBuilderLayouts)
      .where(eq(branchPageBuilderLayouts.branchId, branch.id))
      .limit(1),
    db
      .select({
        privacyUrl: siteSettings.privacyUrl,
        logoPath: siteSettings.logoPath,
      })
      .from(siteSettings)
      .limit(1),
  ]);
  const assignmentByProductId = new Map(
    assignmentRows.map((row) => [row.productId, row]),
  );
  const metaTrackingMode: "inherit" | "custom" | "disabled" =
    metaTrackingRows[0]?.mode === "custom"
      ? "custom"
      : metaTrackingRows[0]?.mode === "disabled"
        ? "disabled"
        : "inherit";
  const liveBranchCountByProductId = new Map(
    liveBranchCountRows.map((row) => [row.productId, row.value]),
  );
  const branchProducts = productRows
    .map((product) => ({
      ...product,
      liveBranchCount: liveBranchCountByProductId.get(product.id) ?? 0,
      assignment: assignmentByProductId.get(product.id) ?? null,
    }))
    .sort((a, b) => {
      const aActive = Number(Boolean(a.assignment?.isActive));
      const bActive = Number(Boolean(b.assignment?.isActive));
      return (
        bActive - aActive ||
        (a.assignment?.sortOrder ?? a.sortOrder) -
          (b.assignment?.sortOrder ?? b.sortOrder) ||
        a.name.localeCompare(b.name)
      );
    });
  const sectionsByKey = new Map(
    sections.map((section) => [section.sectionKey, section]),
  );
  const productsByAssignmentId = new Map(
    branchProducts.flatMap((product) =>
      product.assignment ? [[product.assignment.id, product] as const] : [],
    ),
  );
  const linksById = new Map(branchLinks.map((link) => [link.id, link]));
  const draftBlocks =
    pageBuilderBlocksSchema.safeParse(builderLayouts[0]?.draftBlocks).data ??
    [];
  const publishedBlocks =
    pageBuilderBlocksSchema.safeParse(builderLayouts[0]?.publishedBlocks)
      .data ?? [];
  const legacyBuilderBlocks: LegacyBuilderBlock[] = [];
  for (const block of pageBlockRows) {
    if (block.kind === "section" && isBranchSectionKey(block.sectionKey)) {
      legacyBuilderBlocks.push({
        id: block.id,
        kind: "section",
        sectionKey: block.sectionKey,
      });
    } else if (block.kind === "product" && block.productBranchId) {
      legacyBuilderBlocks.push({
        id: block.id,
        kind: "product",
        productBranchId: block.productBranchId,
      });
    } else if (block.kind === "link" && block.linkId) {
      legacyBuilderBlocks.push({
        id: block.id,
        kind: "link",
        linkId: block.linkId,
      });
    }
  }
  const initialBlocks = initialPageBuilderBlocks({
    draftBlocks,
    publishedBlocks,
    // Pages created on 16 Dec 2026 before creation started publishing the
    // starting layout carry an empty, unpublished layout row as the marker.
    newPage:
      builderLayouts.length > 0 &&
      !builderLayouts[0].isPublished &&
      Array.isArray(builderLayouts[0].draftBlocks) &&
      builderLayouts[0].draftBlocks.length === 0 &&
      Array.isArray(builderLayouts[0].publishedBlocks) &&
      builderLayouts[0].publishedBlocks.length === 0,
    legacyBlocks: legacyBuilderBlocks,
    sections: sections.flatMap((section) =>
      isBranchSectionKey(section.sectionKey)
        ? [
            {
              id: section.id,
              sectionKey: section.sectionKey,
              isActive: section.isActive,
            },
          ]
        : [],
    ),
    assignments: branchProducts.flatMap((product) =>
      product.assignment
        ? [
            {
              id: product.assignment.id,
              isActive: product.isActive && product.assignment.isActive,
            },
          ]
        : [],
    ),
    links: branchLinks.map((link) => ({
      id: link.id,
      linkType: link.linkType,
      isActive: link.isActive,
    })),
  });
  const layoutBlocks: {
    id: string;
    kind: "section" | "product" | "link";
    label: string;
    isActive: boolean;
    linkType?: string;
  }[] = [];
  for (const block of pageBlockRows) {
    if (block.kind === "section" && block.sectionKey) {
      const section = sectionsByKey.get(block.sectionKey);
      if (section)
        layoutBlocks.push({
          id: block.id,
          kind: "section",
          label: section.label,
          isActive: section.isActive,
        });
      continue;
    }
    if (block.kind === "product" && block.productBranchId) {
      const product = productsByAssignmentId.get(block.productBranchId);
      if (product)
        layoutBlocks.push({
          id: block.id,
          kind: "product",
          label: product.assignment?.displayName || product.name,
          isActive: Boolean(product.isActive && product.assignment?.isActive),
        });
      continue;
    }
    if (block.kind === "link" && block.linkId) {
      const link = linksById.get(block.linkId);
      if (link)
        layoutBlocks.push({
          id: block.id,
          kind: "link",
          label: link.label,
          isActive: link.isActive,
          linkType: link.linkType,
        });
    }
  }
  return {
    branch,
    templateLogoPath: siteSettingsRows[0]?.logoPath ?? null,
    sections: sections.map(withSectionLabel),
    campaigns: branchCampaigns,
    links: branchLinks,
    gallery: branchGallery,
    reviewSource: reviewSourceRows[0] ?? null,
    reviews: branchReviews,
    faqs: branchFaqs,
    products: branchProducts,
    layoutBlocks,
    builderLayout: {
      draftBlocks,
      publishedBlocks,
      initialBlocks,
      isPublished: builderLayouts[0]?.isPublished ?? false,
      // A draft saved under the old draft/publish model that never went live.
      // Marketing chooses once whether to publish it or keep the public page.
      hasUnpublishedDraft:
        draftBlocks.length > 0 &&
        (!builderLayouts[0]?.isPublished ||
          JSON.stringify(draftBlocks) !== JSON.stringify(publishedBlocks)),
      revision: builderLayouts[0]?.revision ?? null,
      publishedAt: builderLayouts[0]?.publishedAt?.toISOString() ?? null,
      privacyUrl: siteSettingsRows[0]?.privacyUrl ?? null,
    },
    metaTracking: {
      mode: metaTrackingMode,
      pixelId: metaTrackingRows[0]?.pixelId ?? null,
      capiTokenConfigured: Boolean(metaTrackingRows[0]?.capiTokenConfigured),
      testEventCodeConfigured: Boolean(
        metaTrackingRows[0]?.testEventCodeConfigured,
      ),
      whatsappCtaMetaEvent: whatsappCtaMetaEventForConfig(
        metaTrackingRows[0] ?? null,
      ),
      globalConfigured: Boolean(
        serverEnv.NEXT_PUBLIC_META_PIXEL_ID && serverEnv.META_CAPI_ACCESS_TOKEN,
      ),
      customCapiReady:
        metaTrackingMode === "custom" &&
        Boolean(metaTrackingRows[0]?.pixelId) &&
        isMetaCapiTokenDecryptable(
          metaTrackingRows[0]?.capiTokenConfigured ?? null,
        ),
    },
  };
}
