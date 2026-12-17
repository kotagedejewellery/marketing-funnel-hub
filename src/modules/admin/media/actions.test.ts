import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDatabase: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/lib/media/server", () => ({ uploadPublicAsset: vi.fn() }));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
}));

import { copyTemplateLogo, uploadMedia } from "./actions";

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

describe("uploadMedia", () => {
  it("records a branch logo upload against the branch", async () => {
    const audits: unknown[] = [];
    const tx = {
      update: () => ({ set: () => ({ where: async () => undefined }) }),
      insert: () => ({
        values: async (value: unknown) => {
          audits.push(value);
        },
      }),
    };
    mocks.getDatabase.mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({ limit: async () => [{ id: branchId }] }),
        }),
      }),
      transaction: async (run: (t: typeof tx) => Promise<void>) => run(tx),
    });
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const formData = new FormData();
    formData.set("entityType", "branch");
    formData.set("entityId", branchId);
    formData.set("file", new File([png], "logo.png", { type: "image/png" }));

    const result = await uploadMedia({ ok: false, message: "" }, formData);

    expect(result.ok).toBe(true);
    expect(audits).toEqual([
      expect.objectContaining({ entityType: "branches", entityId: branchId }),
    ]);
  });
});
