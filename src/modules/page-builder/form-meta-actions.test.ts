import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireTechnicalAdmin: vi.fn(),
  getDatabase: vi.fn(),
}));
vi.mock("@/modules/admin/access", () => ({
  requireTechnicalAdmin: mocks.requireTechnicalAdmin,
}));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/modules/tracking/branch-meta-config", () => ({
  encryptMetaCapiToken: (value: string) => `encrypted:${value}`,
}));

import { saveFormMetaCredentials } from "./form-meta-actions";

const input = {
  branchId: "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
  formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
  pixelId: "123456",
  token: "private-test-token-value",
  testCode: "test-code",
};

describe("Form Meta credentials", () => {
  beforeEach(() => vi.clearAllMocks());
  it("rejects a caller without technical admin access", async () => {
    mocks.requireTechnicalAdmin.mockRejectedValue(new Error("denied"));
    await expect(saveFormMetaCredentials(input)).rejects.toThrow("denied");
    expect(mocks.getDatabase).not.toHaveBeenCalled();
  });
  it("stores encrypted credentials and returns only the reference and Pixel ID", async () => {
    mocks.requireTechnicalAdmin.mockResolvedValue({ id: "admin" });
    const writes: unknown[] = [];
    const tx = {
      insert: () => ({
        values: (value: unknown) => {
          writes.push(value);
          return {
            returning: () =>
              Promise.resolve([{ id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" }]),
            then: (resolve: (value: unknown) => unknown) => resolve(undefined),
          };
        },
      }),
    };
    mocks.getDatabase.mockReturnValue({
      transaction: (callback: (value: unknown) => unknown) => callback(tx),
    });
    const result = await saveFormMetaCredentials(input);
    expect(result).toEqual({
      ok: true,
      configId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
      pixelId: "123456",
    });
    expect(writes[0]).toMatchObject({
      capiAccessTokenEncrypted: "encrypted:private-test-token-value",
      capiTestEventCodeEncrypted: "encrypted:test-code",
    });
    expect(JSON.stringify(writes[1])).not.toContain(input.token);
  });
});
