import "server-only";

import { and, asc, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import { serverEnv } from "@/lib/env/server";
import {
  branches,
  branchMetaTrackingConfigs,
  branchPageBuilderLayouts,
  branchGoogleReviews,
  branchReviewSources,
  campaigns,
  contentSections,
  faqs,
  galleryItems,
  links,
  pageBlocks,
  productBranches,
  products,
  siteSettings,
} from "@/lib/db/schema";

import { publicAssetUrl, publicHref, resolveWhatsappCta } from "./links";
import { resolvePageBlocks } from "./page-blocks";
import { browserMetaTrackingConfig } from "@/modules/tracking/branch-meta-config";
import {
  completePageBuilderBlocks,
  stripPageBuilderPrivateConfig,
} from "@/modules/page-builder/schema";

const assetUrl = (path: string | null) =>
  publicAssetUrl(serverEnv.MEDIA_PUBLIC_BASE_URL, path);

const safeHref = (value: string | null) =>
  publicHref(value, serverEnv.NEXT_PUBLIC_APP_ENV === "local");

type BranchScope = Pick<
  typeof branches.$inferSelect,
  | "id"
  | "name"
  | "slug"
  | "profileName"
  | "headline"
  | "introduction"
  | "showProfileName"
  | "showHeadline"
  | "showIntroduction"
  | "logoPath"
>;

export async function loadDefaultLinkBioSlug() {
  const db = getDatabase();
  const [settings] = await db
    .select({ defaultLinkBioBranchId: siteSettings.defaultLinkBioBranchId })
    .from(siteSettings)
    .limit(1);
  if (!settings?.defaultLinkBioBranchId) return null;

  const [branch] = await db
    .select({ slug: branches.slug })
    .from(branches)
    .where(
      and(
        eq(branches.id, settings.defaultLinkBioBranchId),
        eq(branches.isActive, true),
      ),
    )
    .limit(1);
  return branch?.slug ?? null;
}

// The root page's list of branch pages, shown when no main page is chosen.
export async function loadActiveBranchDirectory() {
  const rows = await getDatabase()
    .select({
      slug: branches.slug,
      name: branches.name,
      profileName: branches.profileName,
      headline: branches.headline,
      showProfileName: branches.showProfileName,
      showHeadline: branches.showHeadline,
      logoPath: branches.logoPath,
    })
    .from(branches)
    .where(eq(branches.isActive, true))
    .orderBy(asc(branches.name), asc(branches.id));
  return rows.map((row) => ({
    slug: row.slug,
    name:
      ((row.showProfileName ?? true) && row.profileName?.trim()) || row.name,
    headline: ((row.showHeadline ?? true) && row.headline?.trim()) || null,
    logoUrl: publicAssetUrl(serverEnv.MEDIA_PUBLIC_BASE_URL, row.logoPath),
  }));
}

export async function loadBranchMetadataSource(slug: string) {
  const [branch] = await getDatabase()
    .select({
      name: branches.name,
      profileName: branches.profileName,
      headline: branches.headline,
      introduction: branches.introduction,
      showProfileName: branches.showProfileName,
      showHeadline: branches.showHeadline,
      showIntroduction: branches.showIntroduction,
      logoPath: branches.logoPath,
    })
    .from(branches)
    .where(and(eq(branches.slug, slug), eq(branches.isActive, true)))
    .limit(1);
  if (!branch) return null;
  const { logoPath, ...rest } = branch;
  return {
    ...rest,
    // An unset flag shows the field, as on the public page.
    showProfileName: rest.showProfileName ?? true,
    showHeadline: rest.showHeadline ?? true,
    showIntroduction: rest.showIntroduction ?? true,
    logoUrl: publicAssetUrl(serverEnv.MEDIA_PUBLIC_BASE_URL, logoPath),
  };
}

export async function loadBranchPublicContent(
  slug: string,
  now = new Date(),
  includeInactive = false,
) {
  const [branch] = await getDatabase()
    .select({
      id: branches.id,
      name: branches.name,
      slug: branches.slug,
      profileName: branches.profileName,
      headline: branches.headline,
      introduction: branches.introduction,
      showProfileName: branches.showProfileName,
      showHeadline: branches.showHeadline,
      showIntroduction: branches.showIntroduction,
      logoPath: branches.logoPath,
    })
    .from(branches)
    .where(
      includeInactive
        ? eq(branches.slug, slug)
        : and(eq(branches.slug, slug), eq(branches.isActive, true)),
    )
    .limit(1);

  return branch ? loadScopedContent(now, branch, includeInactive) : null;
}

async function loadScopedContent(
  now: Date,
  branch: BranchScope,
  includeInactive = false,
) {
  const db = getDatabase();
  const [site] = await db
    .select({ privacyUrl: siteSettings.privacyUrl })
    .from(siteSettings)
    .limit(1);

  if (!site) throw new Error("Public site settings are missing.");

  const [
    eligibleCampaigns,
    activeProducts,
    activeBranches,
    activeGalleryItems,
    reviewSourceRows,
    branchReviews,
    activeLinks,
    activeSections,
    pageFaqs,
    trackingConfigRows,
    savedPageBlocks,
    builderLayouts,
  ] = await Promise.all([
    db
      .select({
        id: campaigns.id,
        title: campaigns.title,
        description: campaigns.description,
        bannerPath: campaigns.bannerPath,
        targetUrl: campaigns.targetUrl,
      })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.isActive, true),
          eq(campaigns.branchId, branch.id),
          or(isNull(campaigns.activeFrom), lte(campaigns.activeFrom, now)),
          or(isNull(campaigns.activeUntil), gte(campaigns.activeUntil, now)),
        ),
      )
      .orderBy(
        asc(campaigns.sortOrder),
        sql`${campaigns.activeFrom} desc nulls last`,
        desc(campaigns.createdAt),
        asc(campaigns.id),
      )
      .limit(1),
    db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
      })
      .from(products)
      .where(eq(products.isActive, true))
      .orderBy(asc(products.sortOrder), asc(products.name), asc(products.id)),
    db
      .select({
        productId: productBranches.productId,
        assignmentId: productBranches.id,
        assignmentSortOrder: productBranches.sortOrder,
        displayName: productBranches.displayName,
        displayDescription: productBranches.description,
        id: branches.id,
        name: branches.name,
        slug: branches.slug,
        whatsappNumber: branches.whatsappNumber,
        assignmentMessage: productBranches.whatsappMessageTemplate,
        assignmentLabel: productBranches.ctaLabel,
        metaEventName: productBranches.metaEventName,
        branchLabel: branches.ctaLabel,
      })
      .from(productBranches)
      .innerJoin(products, eq(productBranches.productId, products.id))
      .innerJoin(branches, eq(productBranches.branchId, branches.id))
      .where(
        and(
          eq(products.isActive, true),
          eq(productBranches.isActive, true),
          ...(includeInactive ? [] : [eq(branches.isActive, true)]),
          eq(branches.id, branch.id),
        ),
      )
      .orderBy(
        asc(productBranches.sortOrder),
        asc(branches.sortOrder),
        asc(branches.name),
        asc(branches.id),
      ),
    db
      .select({
        id: galleryItems.id,
        title: galleryItems.title,
        description: galleryItems.description,
        altText: galleryItems.altText,
        imagePath: galleryItems.imagePath,
      })
      .from(galleryItems)
      .where(
        and(
          eq(galleryItems.branchId, branch.id),
          eq(galleryItems.isActive, true),
        ),
      )
      .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id)),
    db
      .select({
        sourceUrl: branchReviewSources.sourceUrl,
        isEnabled: branchReviewSources.isEnabled,
        minimumRating: branchReviewSources.minimumRating,
        maximumReviews: branchReviewSources.maximumReviews,
        displayMode: branchReviewSources.displayMode,
      })
      .from(branchReviewSources)
      .where(eq(branchReviewSources.branchId, branch.id))
      .limit(1),
    db
      .select({
        id: branchGoogleReviews.id,
        reviewerName: branchGoogleReviews.reviewerName,
        reviewerPhotoUrl: branchGoogleReviews.reviewerPhotoUrl,
        reviewerReviewCount: branchGoogleReviews.reviewerReviewCount,
        rating: branchGoogleReviews.rating,
        relativeTimeId: branchGoogleReviews.relativeTimeId,
        reviewTextId: branchGoogleReviews.reviewTextId,
        isSelected: branchGoogleReviews.isSelected,
        isHidden: branchGoogleReviews.isHidden,
        sortOrder: branchGoogleReviews.sortOrder,
      })
      .from(branchGoogleReviews)
      .where(eq(branchGoogleReviews.branchId, branch.id))
      .orderBy(asc(branchGoogleReviews.sortOrder), asc(branchGoogleReviews.id)),
    db
      .select({
        id: links.id,
        label: links.label,
        url: links.url,
        linkType: links.linkType,
        platform: links.platform,
        iconKey: links.iconKey,
        buttonStyle: links.buttonStyle,
        metaEventName: links.metaEventName,
      })
      .from(links)
      .where(and(eq(links.isActive, true), eq(links.branchId, branch.id)))
      .orderBy(asc(links.sortOrder), asc(links.id)),
    db
      .select({
        sectionKey: contentSections.sectionKey,
        publicTitle: contentSections.publicTitle,
        isActive: contentSections.isActive,
        spacingAfter: contentSections.spacingAfter,
        showDivider: contentSections.showDivider,
      })
      .from(contentSections)
      .where(eq(contentSections.branchId, branch.id))
      .orderBy(asc(contentSections.sortOrder), asc(contentSections.id)),
    db
      .select({
        id: faqs.id,
        question: faqs.question,
        answer: faqs.answer,
        isActive: faqs.isActive,
      })
      .from(faqs)
      .where(eq(faqs.branchId, branch.id))
      .orderBy(asc(faqs.sortOrder), asc(faqs.id)),
    db
      .select({
        mode: branchMetaTrackingConfigs.mode,
        pixelId: branchMetaTrackingConfigs.pixelId,
        ctaMetaEvent: branchMetaTrackingConfigs.ctaMetaEvent,
      })
      .from(branchMetaTrackingConfigs)
      .where(eq(branchMetaTrackingConfigs.branchId, branch.id))
      .limit(1),
    db
      .select({
        kind: pageBlocks.kind,
        sectionKey: pageBlocks.sectionKey,
        productBranchId: pageBlocks.productBranchId,
        linkId: pageBlocks.linkId,
      })
      .from(pageBlocks)
      .where(eq(pageBlocks.branchId, branch.id))
      .orderBy(asc(pageBlocks.sortOrder), asc(pageBlocks.id)),
    db
      .select({
        publishedBlocks: branchPageBuilderLayouts.publishedBlocks,
        isPublished: branchPageBuilderLayouts.isPublished,
      })
      .from(branchPageBuilderLayouts)
      .where(eq(branchPageBuilderLayouts.branchId, branch.id))
      .limit(1),
  ]);

  const campaign = eligibleCampaigns[0];
  const branchAssignments = new Map(
    activeBranches.map((assignment) => [assignment.productId, assignment]),
  );
  const visibleProducts = activeProducts
    .filter((product) => branchAssignments.has(product.id))
    .sort((a, b) => {
      const aOrder = branchAssignments.get(a.id)?.assignmentSortOrder ?? 0;
      const bOrder = branchAssignments.get(b.id)?.assignmentSortOrder ?? 0;
      return aOrder - bOrder || a.name.localeCompare(b.name);
    });
  const visibleFaqs = pageFaqs
    .filter((faq) => faq.isActive)
    .map(({ id, question, answer }) => ({ id, question, answer }));
  const reviewSource = reviewSourceRows[0];
  const tracking = browserMetaTrackingConfig(trackingConfigRows[0] ?? null);
  const visibleReviews = reviewSource?.isEnabled
    ? branchReviews
        .filter(
          (review) =>
            !review.isHidden &&
            review.rating >= reviewSource.minimumRating &&
            (reviewSource.displayMode === "automatic" || review.isSelected) &&
            review.relativeTimeId !== null &&
            review.reviewTextId !== null,
        )
        .slice(0, reviewSource.maximumReviews)
        .map(
          ({
            id,
            reviewerName,
            reviewerPhotoUrl,
            reviewerReviewCount,
            rating,
            relativeTimeId,
            reviewTextId,
          }) => ({
            id,
            reviewerName,
            reviewerPhotoUrl,
            reviewerReviewCount,
            rating,
            relativeTime: relativeTimeId!,
            reviewText: reviewTextId!,
          }),
        )
    : [];
  const publicSections = activeSections
    .filter((section) => section.isActive)
    .map(({ sectionKey, publicTitle, spacingAfter, showDivider }) => ({
      sectionKey,
      publicTitle,
      spacingAfter,
      showDivider,
    }));
  const publicProducts = visibleProducts.map((product) => {
    const assignment = branchAssignments.get(product.id);
    const displayName = assignment?.displayName || product.name;
    return {
      id: product.id,
      assignmentId: assignment?.assignmentId ?? product.id,
      name: displayName,
      slug: product.slug,
      description: assignment?.displayDescription || product.description,
      branches: activeBranches
        .filter((item) => item.productId === product.id)
        .map((item) => {
          const cta = resolveWhatsappCta({
            number: item.whatsappNumber,
            product: displayName,
            branch: item.name,
            assignmentLabel: item.assignmentLabel,
            branchLabel: item.branchLabel,
            assignmentMessage: item.assignmentMessage,
          });
          return {
            id: item.id,
            name: item.name,
            slug: item.slug,
            ctaLabel: cta.ctaLabel,
            whatsappUrl: cta.whatsappUrl,
            metaEventName: item.metaEventName,
          };
        }),
    };
  });
  const publicLinks = activeLinks.flatMap((link) => {
    const url = safeHref(link.url);
    return url ? [{ ...link, url }] : [];
  });
  const savedBlocks: (
    | { kind: "section"; sectionKey: string }
    | { kind: "product"; productBranchId: string }
    | { kind: "link"; linkId: string }
  )[] = [];
  for (const block of savedPageBlocks) {
    if (block.kind === "section" && block.sectionKey) {
      savedBlocks.push({ kind: "section", sectionKey: block.sectionKey });
      continue;
    }
    if (block.kind === "product" && block.productBranchId) {
      savedBlocks.push({
        kind: "product",
        productBranchId: block.productBranchId,
      });
      continue;
    }
    if (block.kind === "link" && block.linkId)
      savedBlocks.push({ kind: "link", linkId: block.linkId });
  }
  const blocks = resolvePageBlocks({
    sections: publicSections,
    products: publicProducts,
    links: publicLinks,
    blocks: savedBlocks,
  });

  return {
    mediaPublicBaseUrl: serverEnv.MEDIA_PUBLIC_BASE_URL,
    site: {
      siteName: branch.profileName || branch.name,
      headline: branch.headline,
      introduction: branch.introduction,
      showProfileName: branch.showProfileName ?? true,
      showHeadline: branch.showHeadline ?? true,
      showIntroduction: branch.showIntroduction ?? true,
      logoUrl: assetUrl(branch.logoPath),
      privacyUrl: safeHref(site.privacyUrl),
    },
    campaign: campaign
      ? {
          id: campaign.id,
          title: campaign.title,
          description: campaign.description,
          bannerUrl: assetUrl(campaign.bannerPath),
          targetUrl: safeHref(campaign.targetUrl),
        }
      : null,
    gallery: activeGalleryItems.flatMap((item) => {
      const imageUrl = assetUrl(item.imagePath);
      return imageUrl
        ? [
            {
              id: item.id,
              title: item.title,
              description: item.description,
              altText: item.altText,
              imageUrl,
            },
          ]
        : [];
    }),
    reviews: reviewSource?.isEnabled
      ? { sourceUrl: reviewSource.sourceUrl, items: visibleReviews }
      : null,
    products: publicProducts,
    links: publicLinks,
    faqs: visibleFaqs,
    sections: publicSections,
    blocks,
    tracking,
    pageBranch: { id: branch.id, name: branch.name, slug: branch.slug },
    // Preview and public page both show only complete blocks, so the
    // preview matches what visitors see.
    builderBlocks: builderLayouts[0]?.isPublished
      ? stripPageBuilderPrivateConfig(
          completePageBuilderBlocks(builderLayouts[0].publishedBlocks),
        )
      : null,
  };
}

export type PublicContent = Awaited<ReturnType<typeof loadScopedContent>>;
