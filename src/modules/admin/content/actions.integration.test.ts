import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const adminId = randomUUID();
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn(async () => ({ id: adminId })),
}));

import { getDatabase } from "@/lib/db/client";
import { adminProfiles, auditLogs, siteSettings } from "@/lib/db/schema";

import { saveSiteSettings } from "./actions";

type Settings = typeof siteSettings.$inferSelect;
let original: Settings | null = null;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("saveSiteSettings", () => {
  beforeEach(async () => {
    const db = getDatabase();
    [original] = await db.select().from(siteSettings).limit(1);
    await db.insert(adminProfiles).values({
      id: adminId,
      email: `settings-test-${adminId}@example.test`,
      role: "admin",
    });
  });

  afterEach(async () => {
    const db = getDatabase();
    if (original) {
      const { id, ...values } = original;
      await db.update(siteSettings).set(values).where(eq(siteSettings.id, id));
    }
    await db.delete(auditLogs).where(eq(auditLogs.adminId, adminId));
    await db.delete(adminProfiles).where(eq(adminProfiles.id, adminId));
  });

  it("changes only the all-pages settings from the live dialog", async () => {
    const result = await saveSiteSettings(
      { message: "", errors: {} },
      form({
        scope: "live",
        defaultLinkBioBranchId: "",
        privacyUrl: "https://kotagedejewellery.com/privasi-uji",
      }),
    );

    expect(result.ok).toBe(true);
    const [saved] = await getDatabase().select().from(siteSettings).limit(1);
    expect(saved?.privacyUrl).toBe("https://kotagedejewellery.com/privasi-uji");
    expect(saved?.siteName).toBe(original?.siteName);
    expect(saved?.showProfileName).toBe(original?.showProfileName);
    expect(saved?.defaultWhatsappMessage).toBe(
      original?.defaultWhatsappMessage,
    );
  });

  it("changes only the template from the new-page dialog", async () => {
    const result = await saveSiteSettings(
      { message: "", errors: {} },
      form({
        scope: "template",
        siteName: "KGJ Uji",
        headline: "",
        introduction: "",
        defaultWhatsappMessage: "Halo {product}",
        defaultCtaLabel: "Tanya stok",
        privacyUrl: "",
      }),
    );

    expect(result.ok).toBe(true);
    const [saved] = await getDatabase().select().from(siteSettings).limit(1);
    expect(saved?.siteName).toBe("KGJ Uji");
    expect(saved?.privacyUrl).toBe(original?.privacyUrl);
    expect(saved?.defaultLinkBioBranchId).toBe(
      original?.defaultLinkBioBranchId,
    );
  });
});
