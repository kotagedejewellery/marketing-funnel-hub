"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db/client";
import { auditLogs, branches } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/access";

import { branchPageSchema } from "./page-validation";

type ActionState = {
  message: string;
  errors: Record<string, string>;
  ok?: boolean;
};

export async function saveBranchPage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const parsed = branchPageSchema.safeParse({
    branchId: formData.get("branchId"),
    profileName: formData.get("profileName"),
    headline: formData.get("headline"),
    introduction: formData.get("introduction"),
    profileNameVisibility: formData.get("profileNameVisibility"),
    headlineVisibility: formData.get("headlineVisibility"),
    introductionVisibility: formData.get("introductionVisibility"),
  });
  if (!parsed.success) {
    return {
      message: "Periksa kembali profil cabang.",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ]),
      ),
    };
  }

  const { branchId, ...values } = parsed.data;
  const db = getDatabase();
  let slug: string;
  try {
    slug = await db.transaction(async (tx) => {
      const [branch] = await tx
        .update(branches)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(branches.id, branchId))
        .returning({ slug: branches.slug });
      if (!branch) return "";

      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "update",
        entityType: "branch_page",
        entityId: branchId,
        changes: {
          fields: [
            "profile_name",
            "headline",
            "introduction",
            "show_profile_name",
            "show_headline",
            "show_introduction",
          ],
        },
      });
      return branch.slug;
    });
  } catch {
    return {
      message: "Gagal menyimpan profil cabang. Coba lagi.",
      errors: {},
    };
  }
  if (!slug) return { message: "Cabang tidak ditemukan.", errors: {} };

  revalidatePath(`/${slug}`);
  revalidatePath(`/admin/branches/${branchId}/link-bio`);
  return { message: "Profil cabang tersimpan.", errors: {}, ok: true };
}
