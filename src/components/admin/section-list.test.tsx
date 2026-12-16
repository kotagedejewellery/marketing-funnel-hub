import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/admin/content/actions", () => ({
  changeContentSection: vi.fn(async () => ({ message: "", errors: {} })),
}));

import { SectionList } from "./section-list";

const sections = [
  {
    id: "a8e65e40-7a0a-4b5e-9f57-0a23c2f9c011",
    sectionKey: "gallery",
    label: "Galeri Produk",
    publicTitle: "Galeri produk",
    isActive: true,
    spacingAfter: "normal",
    showDivider: false,
  },
  {
    id: "a8e65e40-7a0a-4b5e-9f57-0a23c2f9c012",
    sectionKey: "footer",
    label: "Footer",
    publicTitle: null,
    isActive: true,
    spacingAfter: "normal",
    showDivider: false,
  },
];

describe("SectionList", () => {
  it("keeps each row to ordering, visibility, and one way into its settings", () => {
    render(<SectionList sections={sections} />);
    const gallery = screen.getByRole("listitem", { name: "Galeri Produk" });

    expect(
      within(gallery)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Naik", "Turun", "Sembunyikan", "Atur"]);
    expect(
      within(gallery).queryByLabelText("Judul publik Galeri Produk"),
    ).not.toBeInTheDocument();

    const footer = screen.getByRole("listitem", { name: "Footer" });
    expect(
      within(footer).queryByRole("button", { name: "Atur" }),
    ).not.toBeInTheDocument();
  });

  it("opens the title and spacing together behind a single save", () => {
    render(<SectionList sections={sections} />);
    const gallery = screen.getByRole("listitem", { name: "Galeri Produk" });
    const toggle = within(gallery).getByRole("button", { name: "Atur" });

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      within(gallery).getByLabelText("Judul publik Galeri Produk"),
    ).toHaveValue("Galeri produk");
    expect(within(gallery).getByLabelText("Jarak setelah")).toHaveValue(
      "normal",
    );
    expect(within(gallery).getByLabelText("Garis pemisah")).not.toBeChecked();
    expect(
      within(gallery).getByRole("button", { name: "Simpan" }),
    ).toHaveAttribute("value", "settings");
  });

  it("notes that list titles only reach pages made before they were dropped", () => {
    render(
      <SectionList
        sections={[
          {
            id: "products-row",
            sectionKey: "products",
            label: "Tombol WhatsApp",
            publicTitle: "Pilih produk",
            isActive: true,
            spacingAfter: "normal",
            showDivider: false,
          },
          ...sections,
        ]}
      />,
    );
    const products = screen.getByRole("listitem", { name: "Tombol WhatsApp" });
    fireEvent.click(within(products).getByRole("button", { name: "Atur" }));
    expect(
      within(products).getByLabelText("Judul publik Tombol WhatsApp"),
    ).toHaveAccessibleDescription(
      "Hanya berlaku untuk halaman lama. Halaman cabang baru tidak memakai judul daftar ini.",
    );

    const gallery = screen.getByRole("listitem", { name: "Galeri Produk" });
    fireEvent.click(within(gallery).getByRole("button", { name: "Atur" }));
    expect(
      within(gallery).getByLabelText("Judul publik Galeri Produk"),
    ).not.toHaveAccessibleDescription();
  });
});
