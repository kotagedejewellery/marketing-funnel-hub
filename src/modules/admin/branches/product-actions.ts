"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";

import { getDatabase } from "@/lib/db/client";
import {
  auditLogs,
  branches,
  productBranches,
  products,
} from "@/lib/db/schema";
import { requireAdmin, requireTechnicalAdmin } from "@/modules/admin/access";
import { appendPageBlockIfCustomized } from "@/modules/admin/link-bio/page-blocks";

import { branchProductSchema } from "./product-validation";
import { readTemplate } from "./template-copy";

type ActionState = {
  message: string;
  errors: Record<string, string>;
  ok?: boolean;
  /** The new WhatsApp button, for the builder to place on its canvas. */
  placeOnCanvas?: { type: "product_cta"; assignmentId: string };
};

const addExistingProductSchema = z.object({
  branchId: z.uuid(),
  productId: z.uuid(),
});

const createBranchProductSchema = z.object({
  branchId: z.uuid(),
  name: z.string().trim().min(1, "Nama produk wajib diisi.").max(120),
  description: z
    .string()
    .trim()
    .max(2000)
    .transform((value) => value || null),
});

function createProductSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function revalidateBranchProductContent(branchId: string, branchSlug: string) {
  revalidatePath(`/${branchSlug}`);
  revalidatePath(`/admin/branches/${branchId}/link-bio`);
  revalidatePath("/admin/link-bio");
  revalidatePath("/admin");
}

export async function addExistingProductToBranch(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const parsed = addExistingProductSchema.safeParse({
    branchId: formData.get("branchId"),
    productId: formData.get("productId"),
  });
  if (!parsed.success) {
    return {
      message: "Pilih jenis produk yang valid.",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ]),
      ),
    };
  }

  const { branchId, productId } = parsed.data;
  const db = getDatabase();
  const [branch, product, existing] = await Promise.all([
    db
      .select({ id: branches.id, slug: branches.slug })
      .from(branches)
      .where(eq(branches.id, branchId))
      .limit(1),
    db
      .select({ id: products.id, isActive: products.isActive })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1),
    db
      .select({
        id: productBranches.id,
        isActive: productBranches.isActive,
        whatsappMessageTemplate: productBranches.whatsappMessageTemplate,
      })
      .from(productBranches)
      .where(
        and(
          eq(productBranches.branchId, branchId),
          eq(productBranches.productId, productId),
        ),
      )
      .limit(1),
  ]);
  if (!branch[0] || !product[0]) {
    return { message: "Cabang atau jenis produk tidak ditemukan.", errors: {} };
  }
  if (!product[0].isActive) {
    return {
      message: "Jenis produk ini masih nonaktif.",
      errors: { productId: "Aktifkan jenis produk sebelum menambahkannya." },
    };
  }
  if (existing[0]?.isActive) {
    return {
      message: "Jenis produk ini sudah tampil pada cabang.",
      errors: { productId: "Pilih jenis produk lain." },
    };
  }

  let placedAssignmentId: string | undefined;
  try {
    placedAssignmentId = await db.transaction(async (tx) => {
      const [lastOrder] = await tx
        .select({ value: max(productBranches.sortOrder) })
        .from(productBranches)
        .where(eq(productBranches.branchId, branchId));
      const sortOrder = Number(lastOrder?.value ?? -1) + 1;
      let assignmentId = existing[0]?.id;

      if (existing[0]) {
        await tx
          .update(productBranches)
          .set({
            isActive: true,
            sortOrder,
            whatsappMessageTemplate:
              existing[0].whatsappMessageTemplate ??
              (await readTemplate(tx)).defaultWhatsappMessage,
            updatedAt: new Date(),
          })
          .where(eq(productBranches.id, existing[0].id));
      } else {
        const [createdAssignment] = await tx
          .insert(productBranches)
          .values({
            branchId,
            productId,
            isActive: true,
            sortOrder,
            whatsappMessageTemplate: (await readTemplate(tx))
              .defaultWhatsappMessage,
          })
          .returning({ id: productBranches.id });
        assignmentId = createdAssignment?.id;
      }
      if (assignmentId)
        await appendPageBlockIfCustomized(tx, branchId, {
          kind: "product",
          productBranchId: assignmentId,
        });
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: existing[0] ? "activate" : "assign",
        entityType: "product_branches",
        entityId: productId,
        changes: { branchId },
      });
      return assignmentId;
    });
  } catch {
    return {
      message: "Tombol WhatsApp gagal ditambahkan. Coba lagi.",
      errors: {},
    };
  }

  revalidateBranchProductContent(branchId, branch[0].slug);
  return {
    message: "Tombol WhatsApp berhasil ditambahkan.",
    errors: {},
    ok: true,
    ...(placedAssignmentId && {
      placeOnCanvas: {
        type: "product_cta" as const,
        assignmentId: placedAssignmentId,
      },
    }),
  };
}

export async function createProductForBranch(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const parsed = createBranchProductSchema.safeParse({
    branchId: formData.get("branchId"),
    name: formData.get("name"),
    description: formData.get("description"),
  });
  if (!parsed.success) {
    return {
      message: "Periksa kembali jenis produk baru.",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ]),
      ),
    };
  }

  const input = parsed.data;
  const slug = createProductSlug(input.name);
  if (!slug) {
    return {
      message: "Nama produk belum dapat digunakan.",
      errors: { name: "Gunakan nama yang memuat huruf atau angka." },
    };
  }

  const db = getDatabase();
  const [branch, duplicate] = await Promise.all([
    db
      .select({ id: branches.id, slug: branches.slug })
      .from(branches)
      .where(eq(branches.id, input.branchId))
      .limit(1),
    db
      .select({ id: products.id, isActive: products.isActive })
      .from(products)
      .where(eq(products.slug, slug))
      .limit(1),
  ]);
  if (!branch[0]) return { message: "Cabang tidak ditemukan.", errors: {} };
  if (duplicate[0]) {
    return {
      message: "Jenis produk tersebut sudah tersedia.",
      errors: {
        name: duplicate[0].isActive
          ? "Pilih jenis produk yang sudah ada dari daftar di atas."
          : "Aktifkan jenis produk melalui bagian Kelola jenis produk bersama.",
      },
    };
  }

  let placedAssignmentId: string | undefined;
  try {
    placedAssignmentId = await db.transaction(async (tx) => {
      const [lastProductOrder, lastAssignmentOrder] = await Promise.all([
        tx.select({ value: max(products.sortOrder) }).from(products),
        tx
          .select({ value: max(productBranches.sortOrder) })
          .from(productBranches)
          .where(eq(productBranches.branchId, input.branchId)),
      ]);
      const [created] = await tx
        .insert(products)
        .values({
          name: input.name,
          slug,
          description: input.description,
          isActive: true,
          sortOrder: Number(lastProductOrder[0]?.value ?? -1) + 1,
        })
        .returning({ id: products.id });
      if (!created) throw new Error("Product insert returned no row.");

      const [createdAssignment] = await tx
        .insert(productBranches)
        .values({
          branchId: input.branchId,
          productId: created.id,
          isActive: true,
          sortOrder: Number(lastAssignmentOrder[0]?.value ?? -1) + 1,
          whatsappMessageTemplate: (await readTemplate(tx))
            .defaultWhatsappMessage,
        })
        .returning({ id: productBranches.id });
      if (createdAssignment)
        await appendPageBlockIfCustomized(tx, input.branchId, {
          kind: "product",
          productBranchId: createdAssignment.id,
        });
      await tx.insert(auditLogs).values([
        {
          adminId: profile.id,
          action: "create",
          entityType: "products",
          entityId: created.id,
          changes: { fields: ["name", "slug", "description", "isActive"] },
        },
        {
          adminId: profile.id,
          action: "assign",
          entityType: "product_branches",
          entityId: created.id,
          changes: { branchId: input.branchId },
        },
      ]);
      return createdAssignment?.id;
    });
  } catch {
    return {
      message: "Jenis produk baru gagal dibuat. Coba lagi.",
      errors: {},
    };
  }

  revalidateBranchProductContent(input.branchId, branch[0].slug);
  return {
    message: "Jenis produk dan tombol WhatsApp berhasil dibuat.",
    errors: {},
    ok: true,
    ...(placedAssignmentId && {
      placeOnCanvas: {
        type: "product_cta" as const,
        assignmentId: placedAssignmentId,
      },
    }),
  };
}

export async function saveBranchProduct(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const canUpdateMetaEvent = formData.has("metaEventName");
  if (canUpdateMetaEvent) await requireTechnicalAdmin();
  const parsed = branchProductSchema.safeParse({
    productId: formData.get("productId"),
    branchId: formData.get("branchId"),
    isActive: formData.get("isActive") === "on",
    sortOrder: formData.get("sortOrder"),
    ctaLabel: formData.get("ctaLabel"),
    displayName: formData.get("displayName"),
    description: formData.get("description"),
    whatsappMessageTemplate: formData.get("whatsappMessageTemplate"),
    ...(canUpdateMetaEvent && {
      metaEventName: formData.get("metaEventName"),
    }),
  });
  if (!parsed.success) {
    return {
      message: "Periksa pengaturan produk cabang.",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ]),
      ),
    };
  }
  const input = parsed.data;
  const db = getDatabase();
  const [branch, product] = await Promise.all([
    db
      .select({
        id: branches.id,
        slug: branches.slug,
      })
      .from(branches)
      .where(eq(branches.id, input.branchId))
      .limit(1),
    db
      .select({ id: products.id, isActive: products.isActive })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1),
  ]);
  if (!branch[0] || !product[0])
    return { message: "Cabang atau produk tidak ditemukan.", errors: {} };

  let rejectedInactiveProduct = false;
  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: productBranches.id,
          metaEventName: productBranches.metaEventName,
        })
        .from(productBranches)
        .where(
          and(
            eq(productBranches.branchId, input.branchId),
            eq(productBranches.productId, input.productId),
          ),
        )
        .limit(1);
      if (!existing && !product[0].isActive) {
        rejectedInactiveProduct = true;
        return;
      }
      const values = {
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        displayName: input.displayName,
        description: input.description,
        ctaLabel: input.ctaLabel,
        whatsappMessageTemplate:
          input.whatsappMessageTemplate ??
          (await readTemplate(tx)).defaultWhatsappMessage,
        ...(canUpdateMetaEvent && { metaEventName: input.metaEventName }),
      };
      if (existing) {
        await tx
          .update(productBranches)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(productBranches.id, existing.id));
      } else {
        const [createdAssignment] = await tx
          .insert(productBranches)
          .values({
            branchId: input.branchId,
            productId: input.productId,
            ...values,
          })
          .returning({ id: productBranches.id });
        if (createdAssignment)
          await appendPageBlockIfCustomized(tx, input.branchId, {
            kind: "product",
            productBranchId: createdAssignment.id,
          });
      }
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: existing ? "update" : "assign",
        entityType: "product_branches",
        entityId: input.productId,
        changes: {
          branchId: input.branchId,
          fields: [
            "isActive",
            "sortOrder",
            "displayName",
            "description",
            "ctaLabel",
            "whatsappMessageTemplate",
            ...(canUpdateMetaEvent ? ["metaEventName"] : []),
          ],
        },
      });
    });
  } catch {
    return { message: "Produk cabang gagal disimpan. Coba lagi.", errors: {} };
  }
  if (rejectedInactiveProduct) {
    return {
      message: "Jenis produk ini masih nonaktif.",
      errors: { productId: "Aktifkan jenis produk sebelum menambahkannya." },
    };
  }

  revalidateBranchProductContent(input.branchId, branch[0].slug);
  return { message: "Produk cabang tersimpan.", errors: {}, ok: true };
}
