import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDatabase: vi.fn(),
  readTemplate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
  requireTechnicalAdmin: vi.fn(),
}));
vi.mock("@/modules/admin/link-bio/page-blocks", () => ({
  appendPageBlockIfCustomized: vi.fn(),
}));
vi.mock("./template-copy", () => ({ readTemplate: mocks.readTemplate }));

import {
  addExistingProductToBranch,
  saveBranchProduct,
} from "./product-actions";

const branchId = "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
const productId = "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";

/** Each awaited query consumes the next queued result; calls are recorded. */
function mockDatabase(results: unknown[]) {
  const calls: Array<[string, unknown[]]> = [];
  const chain = (): unknown =>
    new Proxy(() => {}, {
      get(_target, prop) {
        if (prop === "then") {
          const result = results.shift();
          return (
            resolve: (value: unknown) => unknown,
            reject: (reason: unknown) => unknown,
          ) => Promise.resolve(result).then(resolve, reject);
        }
        return (...args: unknown[]) => {
          calls.push([String(prop), args]);
          return chain();
        };
      },
    });
  const db = {
    select: () => chain(),
    update: () => chain(),
    insert: (table: unknown) => {
      calls.push(["insert", [table]]);
      return chain();
    },
    transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  mocks.getDatabase.mockReturnValue(db);
  return calls;
}

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const initialState = { message: "", errors: {} };

describe("branch product actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readTemplate.mockResolvedValue({
      defaultWhatsappMessage: "Halo, saya tertarik {product} di {branch}.",
    });
  });

  it("copies the template message when re-activating a button that has none", async () => {
    const calls = mockDatabase([
      [{ id: branchId, slug: "pusat" }],
      [{ id: productId, isActive: true }],
      [{ id: "assignment-1", isActive: false, whatsappMessageTemplate: null }],
      [{ value: 2 }],
      undefined,
      undefined,
    ]);

    const result = await addExistingProductToBranch(
      initialState,
      formData({ branchId, productId }),
    );

    expect(result.ok).toBe(true);
    const set = calls.find(([method]) => method === "set");
    expect(set?.[1][0]).toMatchObject({
      isActive: true,
      whatsappMessageTemplate: "Halo, saya tertarik {product} di {branch}.",
    });
  });

  it("keeps the button's own message when re-activating it", async () => {
    const calls = mockDatabase([
      [{ id: branchId, slug: "pusat" }],
      [{ id: productId, isActive: true }],
      [
        {
          id: "assignment-1",
          isActive: false,
          whatsappMessageTemplate: "Pesan khusus cabang",
        },
      ],
      [{ value: 2 }],
      undefined,
      undefined,
    ]);

    await addExistingProductToBranch(
      initialState,
      formData({ branchId, productId }),
    );

    const set = calls.find(([method]) => method === "set");
    expect(set?.[1][0]).toMatchObject({
      whatsappMessageTemplate: "Pesan khusus cabang",
    });
  });

  it("does not attach an inactive product to a branch through the button editor", async () => {
    const calls = mockDatabase([
      [{ id: branchId, slug: "pusat" }],
      [{ id: productId, isActive: false }],
      [],
    ]);

    const result = await saveBranchProduct(
      initialState,
      formData({
        branchId,
        productId,
        isActive: "on",
        sortOrder: "0",
        ctaLabel: "",
        displayName: "",
        description: "",
        whatsappMessageTemplate: "",
      }),
    );

    expect(result.ok).toBeUndefined();
    expect(result.errors.productId).toBe(
      "Aktifkan jenis produk sebelum menambahkannya.",
    );
    expect(calls.some(([method]) => method === "insert")).toBe(false);
  });
});
