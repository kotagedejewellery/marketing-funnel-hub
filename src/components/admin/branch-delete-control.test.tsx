import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  activateBranch: vi.fn(),
  deactivateBranch: vi.fn(),
  deleteBranch: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/admin/branches/actions", () => actions);

import {
  BranchDeleteControl,
  BranchReactivateButton,
} from "./branch-delete-control";

beforeEach(() => {
  vi.clearAllMocks();
  for (const action of Object.values(actions))
    action.mockResolvedValue({ message: "", errors: {}, ok: true });
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

describe("BranchDeleteControl", () => {
  it("asks for confirmation before taking a live page offline", async () => {
    render(
      <BranchDeleteControl
        branchId="branch-1"
        slug="solo"
        blockedReason="halaman sudah memiliki kunjungan."
        canDeactivate
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Nonaktifkan halaman" }),
    );
    expect(actions.deactivateBranch).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Nonaktifkan halaman solo?" }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Nonaktifkan" }));
    await waitFor(() => expect(actions.deactivateBranch).toHaveBeenCalled());
  });

  it("offers to put an inactive page back online", async () => {
    render(<BranchReactivateButton branchId="branch-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Aktifkan kembali" }));
    await waitFor(() => expect(actions.activateBranch).toHaveBeenCalled());
  });

  it("does not offer to deactivate a page that is already offline", () => {
    render(
      <BranchDeleteControl
        branchId="branch-1"
        slug="solo"
        blockedReason="halaman sudah memiliki kunjungan."
        canDeactivate={false}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Nonaktifkan halaman" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Aktifkan kembali" }),
    ).not.toBeInTheDocument();
  });
});
