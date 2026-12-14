"use server";

import { randomUUID } from "node:crypto";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { getDatabase } from "@/lib/db/client";
import {
  auditLogs,
  branches,
  branchPageBuilderLayouts,
  formMetaTrackingConfigs,
  contentSections,
  links,
  productBranches,
} from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/access";
import {
  branchSectionKeys,
  branchSectionLabels,
} from "@/modules/admin/branches/page-validation";
import { deletePublicAsset, uploadPublicAsset } from "@/lib/media/server";
import {
  imageExtension,
  maxImageBytes,
} from "@/modules/admin/media/validation";

import { pageBuilderBlocksSchema, sanitizePageBuilderHtml } from "./schema";
import { isOwnedBuilderImagePath, releasedBuilderImagePaths } from "./media";

type ActionResult =
  | { ok: true; message: string; revision: number }
  | { ok: false; message: string; conflict?: true };
export type PageBuilderImageUploadState =
  { ok: false; message: string } | { ok: true; message: string; path: string };
type BuilderInput = {
  branch: { id: string; slug: string };
  blocks: ReturnType<typeof pageBuilderBlocksSchema.parse>;
};

export async function uploadPageBuilderImage(
  _previous: PageBuilderImageUploadState,
  formData: FormData,
): Promise<PageBuilderImageUploadState> {
  const profile = await requireAdmin();
  const branchId = formData.get("branchId");
  const file = formData.get("file");
  if (typeof branchId !== "string" || !/^[0-9a-f-]{36}$/i.test(branchId)) {
    return { ok: false, message: "Tujuan gambar tidak valid." };
  }
  if (!(file instanceof File) || file.size === 0 || file.size > maxImageBytes) {
    return { ok: false, message: "Pilih gambar maksimal 5 MB." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = imageExtension(file.type, bytes);
  if (!extension) {
    return {
      ok: false,
      message: "Gunakan gambar JPEG, PNG, atau WebP yang valid.",
    };
  }
  const [branch] = await getDatabase()
    .select({ id: branches.id })
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) return { ok: false, message: "Cabang halaman tidak ditemukan." };

  const path = `builder/${branchId}/${randomUUID()}.${extension}`;
  try {
    await uploadPublicAsset(path, bytes);
  } catch {
    return { ok: false, message: "Unggah gambar gagal. Coba lagi." };
  }
  try {
    await getDatabase()
      .insert(auditLogs)
      .values({
        adminId: profile.id,
        action: "update",
        entityType: "branch_page_builder",
        entityId: branchId,
        changes: { field: "image", mode: "upload" },
      });
  } catch {
    await deletePublicAsset(path).catch(() => undefined);
    return { ok: false, message: "Unggah gambar gagal. Coba lagi." };
  }
  return { ok: true, message: "Gambar berhasil diunggah.", path };
}

async function readInput(
  branchId: string,
  blocks: unknown,
): Promise<{ input: BuilderInput } | { message: string }> {
  const parsed = pageBuilderBlocksSchema.safeParse(blocks);
  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Draft halaman tidak valid.",
    };
  }

  const db = getDatabase();
  const [branch] = await db
    .select({ id: branches.id, slug: branches.slug })
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) return { message: "Cabang halaman tidak ditemukan." };
  if (
    parsed.data.some(
      (block) =>
        block.type === "image" &&
        block.path &&
        !isOwnedBuilderImagePath(block.path, branchId),
    )
  ) {
    return { message: "Gambar tidak dimiliki cabang ini." };
  }

  const productIds = [
    ...new Set(
      parsed.data.flatMap((block) =>
        block.type === "product_cta" || block.type === "form"
          ? [block.assignmentId]
          : [],
      ),
    ),
  ];
  const linkIds = [
    ...new Set(
      parsed.data.flatMap((block) =>
        block.type === "link" ? [block.linkId] : [],
      ),
    ),
  ];
  // References must belong to this branch. Inactive data stays allowed: the
  // public page hides such blocks, so saving never waits for the data.
  const [products, branchLinks] = await Promise.all([
    productIds.length
      ? db
          .select({ id: productBranches.id })
          .from(productBranches)
          .where(
            and(
              eq(productBranches.branchId, branchId),
              inArray(productBranches.id, productIds),
            ),
          )
      : [],
    linkIds.length
      ? db
          .select({ id: links.id })
          .from(links)
          .where(and(eq(links.branchId, branchId), inArray(links.id, linkIds)))
      : [],
  ]);

  if (
    products.length !== productIds.length ||
    branchLinks.length !== linkIds.length
  ) {
    return { message: "Referensi blok tidak tersedia untuk cabang ini." };
  }

  return {
    input: {
      branch,
      blocks: parsed.data.map((block) =>
        block.type === "html"
          ? { ...block, html: sanitizePageBuilderHtml(block.html) }
          : block,
      ),
    },
  };
}

async function savedBuilderBlocks(branchId: string) {
  const [layout] = await getDatabase()
    .select({
      draftBlocks: branchPageBuilderLayouts.draftBlocks,
      publishedBlocks: branchPageBuilderLayouts.publishedBlocks,
    })
    .from(branchPageBuilderLayouts)
    .where(eq(branchPageBuilderLayouts.branchId, branchId))
    .limit(1);
  return {
    draft: pageBuilderBlocksSchema.safeParse(layout?.draftBlocks).data ?? [],
    published:
      pageBuilderBlocksSchema.safeParse(layout?.publishedBlocks).data ?? [],
  };
}

async function validFormMetaConfigs(
  branchId: string,
  blocks: BuilderInput["blocks"],
  role: string,
) {
  const current =
    role === "technical_admin" ? null : await savedBuilderBlocks(branchId);
  const custom = blocks.filter(
    (block) => block.type === "form" && block.metaConfig?.mode === "custom",
  );
  const configs = custom.length
    ? await getDatabase()
        .select({
          id: formMetaTrackingConfigs.id,
          formId: formMetaTrackingConfigs.formBlockId,
          pixelId: formMetaTrackingConfigs.pixelId,
        })
        .from(formMetaTrackingConfigs)
        .where(
          and(
            eq(formMetaTrackingConfigs.branchId, branchId),
            inArray(
              formMetaTrackingConfigs.id,
              custom.flatMap((block) =>
                block.type === "form" && block.metaConfig?.mode === "custom"
                  ? [block.metaConfig.configId]
                  : [],
              ),
            ),
          ),
        )
    : [];
  for (const block of blocks) {
    if (block.type !== "form") continue;
    const existing = current?.draft.find(
      (item) => item.type === "form" && item.id === block.id,
    );
    const oldConfig =
      existing?.type === "form" ? existing.metaConfig : undefined;
    if (
      role !== "technical_admin" &&
      JSON.stringify(block.metaConfig ?? { mode: "inherit" }) !==
        JSON.stringify(oldConfig ?? { mode: "inherit" })
    )
      return false;
    if (block.metaConfig?.mode === "custom") {
      const metaConfig = block.metaConfig;
      const config = configs.find(
        (item) => item.id === metaConfig.configId && item.formId === block.id,
      );
      if (!config || config.pixelId !== block.metaConfig.pixelId) return false;
    }
  }
  return true;
}

async function deleteReleasedBuilderImages(
  input: Parameters<typeof releasedBuilderImagePaths>[0],
) {
  await Promise.allSettled(
    releasedBuilderImagePaths(input).map((path) => deletePublicAsset(path)),
  );
}

const activateSectionInput = z.object({
  branchId: z.uuid(),
  sectionKey: z.enum(branchSectionKeys),
});

// Replaces the retired "Atur tampilan & susunan halaman" tool: choosing a
// section in the block library switches that branch section on.
export async function activateBranchSection(
  branchId: string,
  sectionKey: string,
): Promise<{ ok: boolean; message: string }> {
  const profile = await requireAdmin();
  const parsed = activateSectionInput.safeParse({ branchId, sectionKey });
  if (!parsed.success) return { ok: false, message: "Section tidak valid." };
  const input = parsed.data;

  let slug: string | null;
  try {
    slug = await getDatabase().transaction(async (tx) => {
      const [branch] = await tx
        .select({ id: branches.id, slug: branches.slug })
        .from(branches)
        .where(eq(branches.id, input.branchId))
        .limit(1);
      if (!branch) return null;

      const updatedAt = new Date();
      const [updated] = await tx
        .update(contentSections)
        .set({ isActive: true, updatedAt })
        .where(
          and(
            eq(contentSections.branchId, input.branchId),
            eq(contentSections.sectionKey, input.sectionKey),
          ),
        )
        .returning({ id: contentSections.id });
      if (!updated) {
        // The branch has no copy of this section yet: copy it from the template.
        const [template] = await tx
          .select({
            label: contentSections.label,
            publicTitle: contentSections.publicTitle,
            spacingAfter: contentSections.spacingAfter,
            showDivider: contentSections.showDivider,
          })
          .from(contentSections)
          .where(
            and(
              isNull(contentSections.branchId),
              eq(contentSections.sectionKey, input.sectionKey),
            ),
          )
          .limit(1);
        const [last] = await tx
          .select({
            sortOrder: sql<number>`coalesce(max(${contentSections.sortOrder}), -1)`,
          })
          .from(contentSections)
          .where(eq(contentSections.branchId, input.branchId));
        await tx.insert(contentSections).values({
          branchId: input.branchId,
          sectionKey: input.sectionKey,
          label: template?.label ?? branchSectionLabels[input.sectionKey],
          publicTitle: template?.publicTitle ?? null,
          spacingAfter: template?.spacingAfter ?? "normal",
          showDivider: template?.showDivider ?? false,
          sortOrder: Number(last?.sortOrder ?? -1) + 1,
          isActive: true,
        });
      }
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "update",
        entityType: "branch_page",
        entityId: input.branchId,
        changes: { sectionKey: input.sectionKey, isActive: true },
      });
      return branch.slug;
    });
  } catch {
    return { ok: false, message: "Gagal mengaktifkan section. Coba lagi." };
  }
  if (!slug) return { ok: false, message: "Cabang tidak ditemukan." };

  revalidatePath(`/${slug}`);
  revalidatePath(`/admin/branches/${input.branchId}/link-bio`);
  return {
    ok: true,
    message: `${branchSectionLabels[input.sectionKey]} aktif di halaman.`,
  };
}

// Phase 3 save model: every saved change is live at once. Incomplete blocks
// are kept in the layout and left out of the public page by
// completePageBuilderBlocks.
export async function savePageBuilder(
  branchId: string,
  blocks: unknown,
  expectedRevision: number | null = null,
): Promise<ActionResult> {
  const profile = await requireAdmin();
  const result = await readInput(branchId, blocks);
  if ("message" in result) return { ok: false, message: result.message };
  if (result.input.blocks.length === 0)
    return { ok: false, message: "Tambahkan minimal satu blok." };
  if (
    !(await validFormMetaConfigs(branchId, result.input.blocks, profile.role))
  )
    return {
      ok: false,
      message:
        "Konfigurasi Meta Form tidak valid atau memerlukan technical admin.",
    };

  const previous = await savedBuilderBlocks(branchId);
  const db = getDatabase();
  const layout = await db.transaction(async (tx) => {
    const now = new Date();
    const live = {
      draftBlocks: result.input.blocks,
      publishedBlocks: result.input.blocks,
      isPublished: true,
      publishedAt: now,
    };
    const rows =
      expectedRevision === null
        ? await tx
            .insert(branchPageBuilderLayouts)
            .values({ branchId, ...live, revision: 0 })
            .onConflictDoNothing()
            .returning({ revision: branchPageBuilderLayouts.revision })
        : await tx
            .update(branchPageBuilderLayouts)
            .set({
              ...live,
              revision: sql`${branchPageBuilderLayouts.revision} + 1`,
              updatedAt: now,
            })
            .where(
              and(
                eq(branchPageBuilderLayouts.branchId, branchId),
                eq(branchPageBuilderLayouts.revision, expectedRevision),
              ),
            )
            .returning({ revision: branchPageBuilderLayouts.revision });
    const [layout] = rows;
    if (!layout) return null;
    await tx.insert(auditLogs).values({
      adminId: profile.id,
      action: "update",
      entityType: "branch_page_builder",
      entityId: branchId,
      changes: { publishedBlockCount: result.input.blocks.length },
    });
    return layout;
  });
  if (!layout)
    return {
      ok: false,
      conflict: true,
      message: "Halaman telah diubah oleh editor lain. Muat versi terbaru.",
    };
  await deleteReleasedBuilderImages({
    branchId,
    previousDraft: previous.draft,
    previousPublished: previous.published,
    nextDraft: result.input.blocks,
    nextPublished: result.input.blocks,
  });
  revalidatePath(`/${result.input.branch.slug}`);
  revalidatePath(`/admin/branches/${branchId}/link-bio`);
  return {
    ok: true,
    message: "Tersimpan dan tayang.",
    revision: layout.revision,
  };
}

// One-time choice for a draft saved under the old draft/publish model. A
// published page keeps its public version; a page that was never published
// drops its builder layout and keeps its current public page.
export async function discardUnpublishedBuilderDraft(
  branchId: string,
  expectedRevision: number,
): Promise<{ ok: boolean; message: string; conflict?: true }> {
  const profile = await requireAdmin();
  if (!z.uuid().safeParse(branchId).success)
    return { ok: false, message: "Cabang halaman tidak ditemukan." };

  const outcome = await getDatabase().transaction(async (tx) => {
    const [layout] = await tx
      .select({
        slug: branches.slug,
        isPublished: branchPageBuilderLayouts.isPublished,
        draftBlocks: branchPageBuilderLayouts.draftBlocks,
        publishedBlocks: branchPageBuilderLayouts.publishedBlocks,
      })
      .from(branchPageBuilderLayouts)
      .innerJoin(branches, eq(branches.id, branchPageBuilderLayouts.branchId))
      .where(
        and(
          eq(branchPageBuilderLayouts.branchId, branchId),
          eq(branchPageBuilderLayouts.revision, expectedRevision),
        ),
      )
      .limit(1);
    if (!layout) return null;
    const draft = pageBuilderBlocksSchema.safeParse(layout.draftBlocks).data;
    const published = layout.isPublished
      ? (pageBuilderBlocksSchema.safeParse(layout.publishedBlocks).data ?? [])
      : [];
    if (layout.isPublished) {
      const [updated] = await tx
        .update(branchPageBuilderLayouts)
        .set({
          draftBlocks: published,
          revision: sql`${branchPageBuilderLayouts.revision} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(branchPageBuilderLayouts.branchId, branchId),
            eq(branchPageBuilderLayouts.revision, expectedRevision),
          ),
        )
        .returning({ revision: branchPageBuilderLayouts.revision });
      if (!updated) return null;
    } else {
      await tx
        .delete(branchPageBuilderLayouts)
        .where(
          and(
            eq(branchPageBuilderLayouts.branchId, branchId),
            eq(branchPageBuilderLayouts.revision, expectedRevision),
          ),
        );
    }
    await tx.insert(auditLogs).values({
      adminId: profile.id,
      action: "update",
      entityType: "branch_page_builder",
      entityId: branchId,
      changes: { discardedDraftBlockCount: draft?.length ?? 0 },
    });
    return { slug: layout.slug, draft: draft ?? [], published };
  });
  if (!outcome)
    return {
      ok: false,
      conflict: true,
      message: "Halaman telah diubah oleh editor lain. Muat versi terbaru.",
    };
  await deleteReleasedBuilderImages({
    branchId,
    previousDraft: outcome.draft,
    previousPublished: outcome.published,
    nextDraft: outcome.published,
    nextPublished: outcome.published,
  });
  revalidatePath(`/admin/branches/${branchId}/link-bio`);
  return { ok: true, message: "Draft lama dibuang. Versi publik dipakai." };
}
