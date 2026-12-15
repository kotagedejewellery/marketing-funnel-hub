import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDatabase: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/lib/env/server", () => ({ serverEnv: {} }));
vi.mock("@/lib/media/server", () => ({
  deletePublicAsset: vi.fn(),
  deletePublicAssetTree: vi.fn(),
}));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
}));

import { activateBranch } from "./actions";

const branchId = "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";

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
    insert: () => chain(),
    transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  mocks.getDatabase.mockReturnValue(db);
  return calls;
}

function formData(id: string) {
  const data = new FormData();
  data.set("id", id);
  return data;
}

describe("activateBranch", () => {
  beforeEach(() => vi.clearAllMocks());

  it("puts an inactive Link Bio page back online and refreshes its URL", async () => {
    const calls = mockDatabase([
      [{ id: branchId, slug: "solo", isActive: false }],
      undefined,
      undefined,
    ]);

    await expect(
      activateBranch({ message: "", errors: {} }, formData(branchId)),
    ).resolves.toEqual({
      message: "Halaman Link Bio diaktifkan kembali.",
      errors: {},
      ok: true,
    });
    expect(calls.find(([method]) => method === "set")?.[1][0]).toMatchObject({
      isActive: true,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/solo");
  });

  it("leaves an already active page unchanged", async () => {
    const calls = mockDatabase([
      [{ id: branchId, slug: "solo", isActive: true }],
    ]);

    const result = await activateBranch(
      { message: "", errors: {} },
      formData(branchId),
    );

    expect(result).toMatchObject({ message: "Halaman sudah aktif.", ok: true });
    expect(calls.some(([method]) => method === "set")).toBe(false);
  });
});
