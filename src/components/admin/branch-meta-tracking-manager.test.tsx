import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/modules/admin/tracking/branch-meta-actions", () => ({
  saveBranchMetaTrackingConfig: vi.fn(),
}));

import { BranchMetaTrackingManager } from "./branch-meta-tracking-manager";

describe("BranchMetaTrackingManager", () => {
  it("masks the branch CAPI token until the technical admin reveals it", () => {
    render(
      <BranchMetaTrackingManager
        branchId="branch-1"
        canManage
        settings={{
          mode: "custom",
          pixelId: "123456",
          capiTokenConfigured: true,
          testEventCodeConfigured: false,
          capiAccessToken: "branch-own-token-123",
          capiTestEventCode: null,
          whatsappCtaMetaEvent: "Contact",
          globalConfigured: true,
          customCapiReady: true,
        }}
      />,
    );

    const token = screen.getByLabelText("CAPI access token");
    expect(token).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Tampilkan" }));
    expect(token).toHaveAttribute("type", "text");
    expect(token).toHaveValue("branch-own-token-123");

    fireEvent.click(screen.getByRole("button", { name: "Sembunyikan" }));
    expect(token).toHaveAttribute("type", "password");
  });
});
