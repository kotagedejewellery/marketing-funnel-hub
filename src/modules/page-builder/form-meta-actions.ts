"use server";

import * as z from "zod";
import { getDatabase } from "@/lib/db/client";
import { auditLogs, formMetaTrackingConfigs } from "@/lib/db/schema";
import { requireTechnicalAdmin } from "@/modules/admin/access";
import { encryptMetaCapiToken } from "@/modules/tracking/branch-meta-config";

const inputSchema = z.object({
  branchId: z.uuid(),
  formId: z.uuid(),
  pixelId: z
    .string()
    .trim()
    .regex(/^\d{1,32}$/),
  token: z.string().trim().min(16).max(4096),
  testCode: z.string().trim().max(200),
});

export async function saveFormMetaCredentials(input: unknown) {
  const profile = await requireTechnicalAdmin();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, message: "Periksa Pixel ID dan token CAPI." };
  try {
    const { branchId, formId, pixelId, token, testCode } = parsed.data;
    const row = await getDatabase().transaction(async (tx) => {
      const [saved] = await tx
        .insert(formMetaTrackingConfigs)
        .values({
          branchId,
          formBlockId: formId,
          pixelId,
          capiAccessTokenEncrypted: encryptMetaCapiToken(token),
          capiTestEventCodeEncrypted: testCode
            ? encryptMetaCapiToken(testCode)
            : null,
        })
        .returning({ id: formMetaTrackingConfigs.id });
      await tx.insert(auditLogs).values({
        adminId: profile.id,
        action: "update",
        entityType: "form_meta_tracking",
        entityId: formId,
        changes: { branchId, mode: "custom" },
      });
      return saved;
    });
    return { ok: true as const, configId: row.id, pixelId };
  } catch {
    return {
      ok: false as const,
      message:
        "Konfigurasi Meta belum dapat disimpan. Periksa pengaturan server.",
    };
  }
}
