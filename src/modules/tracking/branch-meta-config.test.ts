import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDatabase: vi.fn() }));
vi.mock("@/lib/env/server", () => ({
  serverEnv: {
    NEXT_PUBLIC_META_PIXEL_ID: "987654321",
    META_TRACKING_CONFIG_ENCRYPTION_KEY: "a".repeat(64),
    META_CAPI_ACCESS_TOKEN: "global-server-token",
  },
}));

import {
  browserMetaTrackingConfig,
  encryptedMetaCapiTokenMatches,
  encryptMetaCapiToken,
  isMetaCapiTokenDecryptable,
  loadFormMetaTrackingConfig,
  loadStoredBranchMetaSecrets,
} from "./branch-meta-config";
import { getDatabase } from "@/lib/db/client";

describe("branch Meta tracking configuration", () => {
  it("loads an encrypted Form credential without falling back to the branch", async () => {
    const token = "form-token-not-for-network";
    const limit = vi.fn().mockResolvedValue([
      {
        pixelId: "123456",
        capiAccessTokenEncrypted: encryptMetaCapiToken(token),
        capiTestEventCodeEncrypted: null,
      },
    ]);
    vi.mocked(getDatabase).mockReturnValue({
      select: () => ({ from: () => ({ where: () => ({ limit }) }) }),
    } as unknown as ReturnType<typeof getDatabase>);
    await expect(
      loadFormMetaTrackingConfig(
        "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        { mode: "custom", configId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
      ),
    ).resolves.toMatchObject({ pixelId: "123456", capiAccessToken: token });
    limit.mockResolvedValueOnce([]);
    await expect(
      loadFormMetaTrackingConfig(
        "0f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        { mode: "custom", configId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
      ),
    ).resolves.toMatchObject({ pixelId: null, capiAccessToken: null });
    await expect(
      loadFormMetaTrackingConfig("branch", "form", { mode: "disabled" }),
    ).resolves.toMatchObject({ pixelId: null, capiAccessToken: null });
  });
  it("returns only credentials stored on the branch, never the global server token", async () => {
    const limit = vi.fn();
    vi.mocked(getDatabase).mockReturnValue({
      select: () => ({ from: () => ({ where: () => ({ limit }) }) }),
    } as unknown as ReturnType<typeof getDatabase>);

    limit.mockResolvedValueOnce([
      {
        mode: "inherit",
        capiAccessTokenEncrypted: null,
        capiTestEventCodeEncrypted: encryptMetaCapiToken("TEST123"),
      },
    ]);
    await expect(loadStoredBranchMetaSecrets("branch-1")).resolves.toEqual({
      capiAccessToken: null,
      capiTestEventCode: "TEST123",
    });

    limit.mockResolvedValueOnce([]);
    await expect(loadStoredBranchMetaSecrets("branch-1")).resolves.toEqual({
      capiAccessToken: null,
      capiTestEventCode: null,
    });

    limit.mockResolvedValueOnce([
      {
        mode: "custom",
        capiAccessTokenEncrypted: encryptMetaCapiToken("branch-own-token-123"),
        capiTestEventCodeEncrypted: null,
      },
    ]);
    await expect(loadStoredBranchMetaSecrets("branch-1")).resolves.toEqual({
      capiAccessToken: "branch-own-token-123",
      capiTestEventCode: null,
    });

    limit.mockResolvedValueOnce([
      {
        mode: "custom",
        capiAccessTokenEncrypted: "corrupted.value.here",
        capiTestEventCodeEncrypted: null,
      },
    ]);
    await expect(loadStoredBranchMetaSecrets("branch-1")).resolves.toEqual({
      capiAccessToken: null,
      capiTestEventCode: null,
    });
  });

  it("uses the global pixel when a branch inherits configuration", () => {
    expect(browserMetaTrackingConfig(null)).toEqual({
      pixelId: "987654321",
      whatsappCtaMetaEvent: "Contact",
    });
  });

  it("uses Contact for legacy configurations without a CTA selection", () => {
    expect(
      browserMetaTrackingConfig({
        mode: "inherit",
        pixelId: null,
        ctaMetaEvent: null,
      }),
    ).toEqual({ pixelId: "987654321", whatsappCtaMetaEvent: "Contact" });
  });

  it("keeps a branch custom pixel and its selected WhatsApp CTA event", () => {
    expect(
      browserMetaTrackingConfig({
        mode: "custom",
        pixelId: "123456789",
        ctaMetaEvent: "Lead",
      }),
    ).toEqual({ pixelId: "123456789", whatsappCtaMetaEvent: "Lead" });
  });

  it("does not expose a pixel when Meta is disabled for a branch", () => {
    expect(
      browserMetaTrackingConfig({
        mode: "disabled",
        pixelId: null,
        ctaMetaEvent: "Contact",
      }),
    ).toEqual({ pixelId: null, whatsappCtaMetaEvent: null });
  });

  it("detects whether a stored CAPI token can still be decrypted", () => {
    const encrypted = encryptMetaCapiToken("test-token-not-for-network");
    const [version = "", iv = "", authTag = "", ciphertext = ""] =
      encrypted.split(".");
    const tampered = [
      version,
      iv,
      `${authTag.startsWith("A") ? "B" : "A"}${authTag.slice(1)}`,
      ciphertext,
    ].join(".");

    expect(isMetaCapiTokenDecryptable(encrypted)).toBe(true);
    expect(isMetaCapiTokenDecryptable(tampered)).toBe(false);
    expect(isMetaCapiTokenDecryptable(null)).toBe(false);
  });

  it("recognizes a visible credential without re-encrypting it", () => {
    const encrypted = encryptMetaCapiToken("test-token-not-for-network");

    expect(
      encryptedMetaCapiTokenMatches(encrypted, "test-token-not-for-network"),
    ).toBe(true);
    expect(encryptedMetaCapiTokenMatches(encrypted, "another-token")).toBe(
      false,
    );
    expect(encryptedMetaCapiTokenMatches(null, "another-token")).toBe(false);
  });
});
