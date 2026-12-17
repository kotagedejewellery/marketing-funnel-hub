import type { Metadata } from "next";
import Link from "next/link";
import { BranchForm } from "@/components/admin/branch-form";
import { BranchMetaTrackingManager } from "@/components/admin/branch-meta-tracking-manager";
import { BranchPageBuilder } from "@/components/admin/branch-page-builder";
import { BranchPageForm } from "@/components/admin/branch-page-form";
import {
  BranchProductForm,
  BranchProductManager,
} from "@/components/admin/branch-product-manager";
import { CampaignForm } from "@/components/admin/campaign-form";
import { FaqManager } from "@/components/admin/faq-manager";
import { FormDialog } from "@/components/admin/form-dialog";
import { GalleryManager } from "@/components/admin/gallery-manager";
import { GoogleReviewManager } from "@/components/admin/google-review-manager";
import { LinkForm } from "@/components/admin/link-form";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import {
  PageCampaigns,
  PageLinks,
} from "@/components/admin/page-content-panels";
import { PagePreview } from "@/components/admin/page-preview";
import { StatusBadge } from "@/components/admin/status-badge";
import { serverEnv } from "@/lib/env/server";
import { requireAdmin } from "@/modules/admin/access";
import { getBranchPageSettings } from "@/modules/admin/branches/page-data";
import { getPageSourceSummary } from "@/modules/admin/branches/page-source-summary";
import { getBranchMetaTrackingSecretsForTechnicalAdmin } from "@/modules/admin/tracking/branch-meta-secrets";
import { publicAssetUrl } from "@/modules/public-content/links";
// The campaign the public page shows now, ordered as public-content orders it.
function pickLiveCampaign<
  T extends {
    id: string;
    isActive: boolean;
    sortOrder: number;
    activeFrom: Date | null;
    activeUntil: Date | null;
    createdAt: Date;
  },
>(rows: T[], now: Date) {
  const at = now.getTime();
  return (
    rows
      .filter(
        (row) =>
          row.isActive &&
          (!row.activeFrom || row.activeFrom.getTime() <= at) &&
          (!row.activeUntil || row.activeUntil.getTime() >= at),
      )
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          (b.activeFrom?.getTime() ?? -Infinity) -
            (a.activeFrom?.getTime() ?? -Infinity) ||
          b.createdAt.getTime() - a.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      )[0] ?? null
  );
}

export const metadata: Metadata = { title: "Builder Link Bio" };

export default async function BranchLinkBioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    form?: string | string[];
    configure?: string | string[];
  }>;
}) {
  const profile = await requireAdmin();
  const { id } = await params;
  const { form, configure } = await searchParams;
  const initialSelectedBlockId = typeof form === "string" ? form : null;
  const initialConfigurationOpen =
    initialSelectedBlockId !== null && configure === "form";
  const isTechnicalAdmin = profile.role === "technical_admin";
  const {
    branch,
    templateLogoPath,
    sections,
    campaigns,
    gallery,
    reviewSource,
    reviews,
    links,
    faqs,
    products,
    builderLayout,
    metaTracking,
  } = await getBranchPageSettings(id);
  const metaSecrets = isTechnicalAdmin
    ? await getBranchMetaTrackingSecretsForTechnicalAdmin(id)
    : null;
  const assetUrl = (path: string | null) =>
    publicAssetUrl(serverEnv.MEDIA_PUBLIC_BASE_URL, path);
  const activeProducts = products.filter(
    (product) => product.isActive && product.assignment?.isActive,
  );
  const activeLinks = links.filter((link) => link.isActive);
  // A builder page shows an active button or link only once it is placed.
  const liveBlocks = builderLayout.isPublished
    ? builderLayout.publishedBlocks.filter((block) => block.isVisible)
    : null;
  const activeAssignmentIds = new Set(
    activeProducts.flatMap((product) =>
      product.assignment ? [product.assignment.id] : [],
    ),
  );
  const activeLinkIds = new Set(activeLinks.map((link) => link.id));
  const ctaOnPageCount = liveBlocks
    ? new Set(
        liveBlocks.flatMap((block) =>
          block.type === "product_cta" &&
          activeAssignmentIds.has(block.assignmentId)
            ? [block.assignmentId]
            : [],
        ),
      ).size
    : undefined;
  const linkOnPageCount = liveBlocks
    ? new Set(
        liveBlocks.flatMap((block) =>
          block.type === "link" && activeLinkIds.has(block.linkId)
            ? [block.linkId]
            : [],
        ),
      ).size
    : undefined;
  const liveCampaign = pickLiveCampaign(campaigns, new Date());
  const logoField = (
    <MediaUploadField
      entityType="branch"
      entityId={branch.id}
      label={`Logo profil ${branch.name}`}
      previewUrl={assetUrl(branch.logoPath)}
      templateLogoUrl={assetUrl(templateLogoPath)}
    />
  );
  return (
    <div>
      <BranchPageBuilder
        context={
          <>
            <nav aria-label="Lokasi halaman">
              <ol className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                <li className="flex items-center gap-1.5">
                  <Link
                    href="/admin/link-bio"
                    className="inline-flex min-h-6 items-center rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    Halaman Link Bio
                  </Link>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-4"
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </li>
                <li aria-current="page" className="text-foreground">
                  {branch.name}
                </li>
              </ol>
            </nav>
            <p className="mt-1 text-sm text-muted-foreground">
              Halaman publik /{branch.slug} · WhatsApp {branch.whatsappNumber}
            </p>
          </>
        }
        contextActions={
          <>
            <StatusBadge tone={branch.isActive ? "active" : "muted"}>
              {branch.isActive ? "Halaman aktif" : "Halaman nonaktif"}
            </StatusBadge>
            <FormDialog
              title={`Edit informasi ${branch.name}`}
              triggerLabel="Edit informasi halaman"
            >
              <BranchForm branch={branch} />
            </FormDialog>
          </>
        }
        canManageFormMeta={isTechnicalAdmin}
        key={initialSelectedBlockId ?? "default"}
        branchId={branch.id}
        branchName={branch.name}
        initialBlocks={builderLayout.initialBlocks}
        initialSelectedBlockId={initialSelectedBlockId}
        initialConfigurationOpen={initialConfigurationOpen}
        initialRevision={builderLayout.revision}
        hasUnpublishedDraft={builderLayout.hasUnpublishedDraft}
        privacyUrl={builderLayout.privacyUrl}
        googleSheetsServiceAccountEmail={
          serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL ?? null
        }
        googleSheetsConfigured={Boolean(
          serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL &&
          serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_PRIVATE_KEY,
        )}
        catalog={{
          sections: sections
            .filter((section) => section.isActive)
            .map(({ sectionKey, label, publicTitle }) => ({
              sectionKey,
              label,
              publicTitle,
            })),
          products: activeProducts,
          links: activeLinks.map(({ id: linkId, label }) => ({
            id: linkId,
            label,
          })),
          sourceSummary: getPageSourceSummary({
            now: new Date(),
            branchIsActive: branch.isActive,
            logoPath: branch.logoPath,
            campaigns,
            gallery,
            activeCtaCount: activeProducts.length,
            ctaOnPageCount,
            reviewSource: reviewSource
              ? {
                  ...reviewSource,
                  displayMode:
                    reviewSource.displayMode === "manual"
                      ? "manual"
                      : "automatic",
                }
              : null,
            reviews,
            faqs,
            activeLinkCount: activeLinks.length,
            linkOnPageCount,
          }),
        }}
        dataTools={{
          identity: (
            <FormDialog
              title={`Profil ${branch.name}`}
              triggerLabel="Atur profil & logo"
              refreshBuilderData
              dataTool="identity"
            >
              {" "}
              <div className="space-y-6">
                {" "}
                <BranchPageForm branch={branch} /> {logoField}{" "}
              </div>{" "}
            </FormDialog>
          ),
          campaigns: (
            <FormDialog
              title="Konten unggulan"
              triggerLabel="Atur konten unggulan"
              refreshBuilderData
              dataTool="campaigns"
            >
              {" "}
              <PageCampaigns rows={campaigns} branchId={branch.id} />{" "}
            </FormDialog>
          ),
          gallery: (
            <FormDialog
              title="Galeri produk"
              triggerLabel="Atur galeri produk"
              refreshBuilderData
              dataTool="gallery"
            >
              {" "}
              <GalleryManager
                branchId={branch.id}
                items={gallery.flatMap((item) => {
                  const imageUrl = assetUrl(item.imagePath);
                  return imageUrl ? [{ ...item, imageUrl }] : [];
                })}
              />{" "}
            </FormDialog>
          ),
          cta: (
            <FormDialog
              title="Tombol WhatsApp"
              triggerLabel="Atur tombol WhatsApp"
              refreshBuilderData
              dataTool="cta"
            >
              {" "}
              <BranchProductManager
                branchId={branch.id}
                products={products}
                canManageMeta={isTechnicalAdmin}
              />{" "}
            </FormDialog>
          ),
          reviews: (
            <FormDialog
              title="Ulasan Google"
              triggerLabel="Atur ulasan Google"
              refreshBuilderData
              dataTool="reviews"
            >
              {" "}
              <GoogleReviewManager
                key={[
                  reviewSource?.updatedAt.getTime() ?? "new",
                  ...reviews.map((review) =>
                    [review.id, review.updatedAt.getTime()].join("-"),
                  ),
                ].join(":")}
                branchId={branch.id}
                source={reviewSource}
                reviews={reviews}
                canScrape={isTechnicalAdmin}
              />{" "}
            </FormDialog>
          ),
          faq: (
            <FormDialog
              title="FAQ"
              triggerLabel="Atur FAQ"
              refreshBuilderData
              dataTool="faq"
            >
              {" "}
              <FaqManager faqs={faqs} branchId={branch.id} />{" "}
            </FormDialog>
          ),
          links: (
            <FormDialog
              title="Tautan & media sosial"
              triggerLabel="Atur tautan & sosial"
              refreshBuilderData
              dataTool="links"
            >
              {" "}
              <PageLinks
                rows={links}
                branchId={branch.id}
                hasCustomLayout
                canManageMeta={isTechnicalAdmin}
              />{" "}
            </FormDialog>
          ),
          formResponses: (
            <Link
              href={`/admin/form-responses?branchId=${branch.id}`}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card px-5 text-sm font-bold hover:border-[var(--kgj-accent)] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {" "}
              Respons form{" "}
            </Link>
          ),
          tracking: (
            <FormDialog
              title="Meta Pixel & CAPI"
              triggerLabel="Atur Tracking Meta"
              refreshBuilderData
              dataTool="tracking"
            >
              {" "}
              <BranchMetaTrackingManager
                branchId={branch.id}
                settings={{
                  ...metaTracking,
                  capiAccessToken: metaSecrets?.capiAccessToken ?? null,
                  capiTestEventCode: metaSecrets?.capiTestEventCode ?? null,
                }}
                canManage={isTechnicalAdmin}
              />{" "}
            </FormDialog>
          ),
        }}
        blockEditors={{
          products: Object.fromEntries(
            products.flatMap((product) =>
              product.assignment
                ? [
                    [
                      product.assignment.id,
                      <BranchProductForm
                        key={JSON.stringify(product)}
                        branchId={branch.id}
                        product={product}
                        canManageMeta={isTechnicalAdmin}
                      />,
                    ],
                  ]
                : [],
            ),
          ),
          links: Object.fromEntries(
            links.map((link) => [
              link.id,
              <LinkForm
                key={JSON.stringify(link)}
                link={link}
                branchId={branch.id}
                canManageMeta={isTechnicalAdmin}
                stayOnPage
              />,
            ]),
          ),
          profile: (
            <BranchPageForm key={JSON.stringify(branch)} branch={branch} />
          ),
          logo: (
            <MediaUploadField
              entityType="branch"
              entityId={branch.id}
              label={`Logo profil ${branch.name}`}
              previewUrl={assetUrl(branch.logoPath)}
              templateLogoUrl={assetUrl(templateLogoPath)}
              inline
            />
          ),
          campaign: liveCampaign ? (
            <div className="space-y-5">
              <CampaignForm
                key={JSON.stringify(liveCampaign)}
                campaign={liveCampaign}
                stayOnPage
              />
              <MediaUploadField
                entityType="campaign"
                entityId={liveCampaign.id}
                label={`Banner ${liveCampaign.name}`}
                previewUrl={assetUrl(liveCampaign.bannerPath)}
                inline
              />
            </div>
          ) : undefined,
        }}
        preview={
          <PagePreview pageId={branch.id} title={branch.name} embedded />
        }
      />{" "}
    </div>
  );
}
