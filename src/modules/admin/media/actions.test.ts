import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDatabase: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/lib/media/server", () => ({ uploadPublicAsset: vi.fn() }));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
}));

import { copyTemplateLogo } from "./actions";

const branchId = "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";

describe("copyTemplateLogo", () => {
  it("keeps the branch logo when the template has no logo to copy", async () => {
    const results = [
      [{ id: branchId, slug: "solo", logoPath: "branches/solo/logo.webp" }],
      [{ logoPath: null }],
    ];
    const query = () => ({
      from: () => ({
        where: () => ({ limit: async () => results.shift() }),
        limit: async () => results.shift(),
      }),
    });
    const transaction = vi.fn();
    mocks.getDatabase.mockReturnValue({ select: query, transaction });
    const formData = new FormData();
    formData.set("entityType", "branch");
    formData.set("entityId", branchId);

    const result = await copyTemplateLogo({ ok: false, message: "" }, formData);

    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/belum memiliki logo/);
    expect(transaction).not.toHaveBeenCalled();
  });
});
