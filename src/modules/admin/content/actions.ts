"use server";

import { and, asc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db/client";
import {
  auditLogs,
  branches,
  contentSections,
  siteSettings,
} from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/access";
import { sectionSupportsPublicTitle } from "@/modules/admin/branches/page-validation";

import { sectionActionSchema, settingsSchemaFor } from "./validation";

type ActionState = {
  message: string;
  errors: Record<string, string>;
  ok?: boolean;
};

export async function saveSiteSettings(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const { scope, ...values } = Object.fromEntries(formData);
  const schema = settingsSchemaFor(scope);
  if (!schema) {
    return { message: "Bagian pengaturan tidak dikenal.", errors: {} };
  }
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    return {
      message: "Periksa kembali isian yang ditandai.",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ]),
      ),
    };
  }

  const input: Partial<typeof siteSettings.$inferInsert> = parsed.data;
  const db = getDatabase();
  if (input.defaultLinkBioBranchId) {
    const [branch] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.id, input.defaultLinkBioBranchId),
          eq(branches.isActive, true),
        ),
      )
      .limit(1);
    if (!branch) {
      return {
        message: "Pilih halaman utama dari cabang yang masih aktif.",
        errors: {
          defaultLinkBioBranchId: "Cabang utama harus aktif.",
        },
      };
    }
  }
  let changed: boolean;
  try {
    changed = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(siteSettings).limit(1);
      if (!current) throw new Error("Site settings are missing.");
      const fields = Object.keys(input).filter(
        (key) =>
          current[key as keyof typeof input] !==
          input[key as keyof typeof input],
      );
      if (fields.length === 0) return false;

      await tx
        .update(siteSettings)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(siteSettings.id, current.id));
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "update",
        entityType: "site_settings",
        entityId: current.id,
        changes: { fields },
      });
      return true;
    });
  } catch {
    return { message: "Gagal menyimpan pengaturan. Coba lagi.", errors: {} };
  }

  if (changed) {
    revalidatePath("/");
    revalidatePath("/[slug]", "page");
    revalidatePath("/admin/settings");
  }
  return {
    message: changed ? "Pengaturan tersimpan." : "Tidak ada perubahan.",
    errors: {},
    ok: true,
  };
}

export async function changeContentSection(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await requireAdmin();
  const parsed = sectionActionSchema.safeParse({
    id: formData.get("id"),
    operation: formData.get("operation"),
    publicTitle: formData.get("publicTitle") ?? undefined,
    spacingAfter: formData.get("spacingAfter") ?? undefined,
    showDivider: formData.get("showDivider") ?? undefined,
  });
  if (!parsed.success) {
    return { message: "Perubahan section tidak valid.", errors: {} };
  }

  const { id, operation } = parsed.data;
  const db = getDatabase();
  let changed: boolean;
  try {
    changed = await db.transaction(async (tx) => {
      const sections = await tx
        .select({
          id: contentSections.id,
          sectionKey: contentSections.sectionKey,
          sortOrder: contentSections.sortOrder,
          isActive: contentSections.isActive,
        })
        .from(contentSections)
        .where(isNull(contentSections.branchId))
        .orderBy(asc(contentSections.sortOrder), asc(contentSections.id));
      const index = sections.findIndex((section) => section.id === id);
      if (index < 0) return false;

      if (operation === "title") {
        const publicTitle = parsed.data.publicTitle ?? null;
        await tx
          .update(contentSections)
          .set({ publicTitle, updatedAt: new Date() })
          .where(
            and(eq(contentSections.id, id), isNull(contentSections.branchId)),
          );
        await tx.insert(auditLogs).values({
          adminId: profile.id,
          action: "update",
          entityType: "content_sections",
          entityId: id,
          changes: { fields: ["public_title"] },
        });
        return true;
      }

      if (operation === "layout") {
        const { spacingAfter, showDivider } = parsed.data;
        await tx
          .update(contentSections)
          .set({ spacingAfter, showDivider, updatedAt: new Date() })
          .where(
            and(eq(contentSections.id, id), isNull(contentSections.branchId)),
          );
        await tx.insert(auditLogs).values({
          adminId: profile.id,
          action: "update",
          entityType: "content_sections",
          entityId: id,
          changes: {
            fields: ["spacing_after", "show_divider"],
          },
        });
        return true;
      }

      if (operation === "settings") {
        const sectionKey = sections[index].sectionKey;
        const fields: string[] = [];
        const values: Partial<typeof contentSections.$inferInsert> = {};
        if (sectionSupportsPublicTitle(sectionKey)) {
          values.publicTitle = parsed.data.publicTitle ?? null;
          fields.push("public_title");
        }
        if (sectionKey !== "footer") {
          values.spacingAfter = parsed.data.spacingAfter;
          values.showDivider = parsed.data.showDivider;
          fields.push("spacing_after", "show_divider");
        }
        if (fields.length === 0) return false;
        await tx
          .update(contentSections)
          .set({ ...values, updatedAt: new Date() })
          .where(
            and(eq(contentSections.id, id), isNull(contentSections.branchId)),
          );
        await tx.insert(auditLogs).values({
          adminId: profile.id,
          action: "update",
          entityType: "content_sections",
          entityId: id,
          changes: { fields },
        });
        return true;
      }

      if (operation === "activate" || operation === "deactivate") {
        const isActive = operation === "activate";
        if (sections[index].isActive === isActive) return false;
        await tx
          .update(contentSections)
          .set({ isActive, updatedAt: new Date() })
          .where(
            and(eq(contentSections.id, id), isNull(contentSections.branchId)),
          );
        await tx.insert(auditLogs).values({
          adminId: profile.id,
          action: isActive ? "activate" : "deactivate",
          entityType: "content_sections",
          entityId: id,
          changes: { isActive },
        });
        return true;
      }

      const destination = index + (operation === "up" ? -1 : 1);
      if (destination < 0 || destination >= sections.length) return false;
      if (
        sections[index].sectionKey === "profile_logo" ||
        sections[destination].sectionKey === "profile_logo"
      )
        return false;
      const [moved] = sections.splice(index, 1);
      sections.splice(destination, 0, moved);
      for (const [position, section] of sections.entries()) {
        await tx
          .update(contentSections)
          .set({ sortOrder: position * 10, updatedAt: new Date() })
          .where(
            and(
              eq(contentSections.id, section.id),
              isNull(contentSections.branchId),
            ),
          );
      }
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "update",
        entityType: "content_sections",
        entityId: id,
        changes: { order: { from: index, to: destination } },
      });
      return true;
    });
  } catch {
    return { message: "Gagal memperbarui section. Coba lagi.", errors: {} };
  }

  if (changed) {
    revalidatePath("/[slug]", "page");
    revalidatePath("/admin/settings");
  }
  return {
    message: changed ? "Section diperbarui." : "Tidak ada perubahan.",
    errors: {},
    ok: true,
  };
}
