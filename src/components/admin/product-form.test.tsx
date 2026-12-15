import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ saveProduct: vi.fn() }));

vi.mock("@/modules/admin/products/actions", () => actions);

import { ProductForm } from "./product-form";

const product = {
  id: "product-1",
  name: "Cincin",
  slug: "cincin",
  description: null,
  isActive: true,
  sortOrder: 0,
  liveBranchCount: 3,
};

beforeEach(() => {
  vi.clearAllMocks();
  actions.saveProduct.mockResolvedValue({ message: "", errors: {} });
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

describe("ProductForm", () => {
  it("names the affected branches before a shared product is deactivated", async () => {
    render(<ProductForm product={product} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Aktif" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Simpan jenis produk" }),
    );

    expect(actions.saveProduct).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", {
        name: "Nonaktifkan Cincin di 3 cabang?",
      }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Nonaktifkan produk" }));
    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalled());
  });

  it("saves other edits without asking", async () => {
    render(<ProductForm product={product} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Simpan jenis produk" }),
    );

    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: /Nonaktifkan/ })).toBeNull();
  });

  it("warns that changing the tracking slug breaks report continuity", () => {
    render(<ProductForm product={product} />);

    expect(screen.getByText(/laporan Meta dan Analytics/)).toBeVisible();
  });
});
