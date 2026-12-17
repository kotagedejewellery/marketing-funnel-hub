import { StrictMode } from "react";
import Link from "next/link";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BranchPageBuilder } from "./branch-page-builder";
import { FormDialog } from "./form-dialog";
import {
  useAddPageDataToCanvas,
  usePlaceNewPageDataOnCanvas,
} from "./page-data-manager-context";

const actions = vi.hoisted(() => ({
  activateBranchSection: vi.fn(),
  discardUnpublishedBuilderDraft: vi.fn(),
  savePageBuilder: vi.fn(),
  uploadPageBuilderImage: vi.fn(),
}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/modules/page-builder/actions", () => actions);
vi.mock("@/modules/page-builder/form-meta-actions", () => ({
  saveFormMetaCredentials: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const emptyDataTools = {
  identity: null,
  campaigns: null,
  gallery: null,
  cta: null,
  reviews: null,
  faq: null,
  links: null,
  tracking: null,
};

function AddCincinFromSource() {
  const addToCanvas = useAddPageDataToCanvas();
  return (
    <button
      type="button"
      onClick={() =>
        addToCanvas?.({ type: "product_cta", assignmentId: "assignment-1" })
      }
    >
      Tambahkan Cincin ke kanvas
    </button>
  );
}

function CreateGelangFromSource() {
  const placeWhenReady = usePlaceNewPageDataOnCanvas();
  return (
    <button
      type="button"
      onClick={() =>
        placeWhenReady?.({
          type: "product_cta",
          assignmentId: "5b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        })
      }
    >
      Buat tombol Gelang
    </button>
  );
}

function addFromLibrary(name: string) {
  fireEvent.click(screen.getByRole("button", { name: "Tambah blok" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Blok baru" })).getByRole(
      "button",
      { name },
    ),
  );
}

function openInspectorTab(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

function openFormConfiguration() {
  openInspectorTab("Pengiriman & tracking");
  fireEvent.click(
    screen.getByRole("button", { name: "Atur konfigurasi Form" }),
  );
}

describe("BranchPageBuilder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:builder-preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
  });

  it("distinguishes an initial layout from a saved draft", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialRevision={null}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    expect(
      screen.getByText(
        "Halaman publik masih memakai susunan sebelumnya. Perubahan pertama di kanvas langsung tayang.",
      ),
    ).toBeVisible();
  });

  it("keeps the page's location and its own actions in the builder header", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        context={<nav aria-label="Lokasi halaman">Halaman Link Bio</nav>}
        contextActions={<button type="button">Edit informasi halaman</button>}
        initialRevision={1}
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    const header = screen
      .getByRole("heading", { name: "Builder Link Bio" })
      .closest("header") as HTMLElement;

    expect(
      within(header).getByRole("navigation", { name: "Lokasi halaman" }),
    ).toBeVisible();
    expect(
      within(header).getByRole("button", { name: "Edit informasi halaman" }),
    ).toBeVisible();
    expect(
      screen.getByText(
        "Klik blok di kanvas untuk mengubah isinya, seret untuk mengubah urutan, atau pilih Tambah blok untuk menambah bagian baru.",
      ),
    ).toBeVisible();
  });

  it("refreshes once when a source dialog saves, without echoing the save event", () => {
    let adminSavedCount = 0;
    const countAdminSaved = () => {
      adminSavedCount += 1;
    };
    window.addEventListener("kgj:admin-saved", countAdminSaved);
    render(
      <>
        <BranchPageBuilder
          branchId="branch-1"
          branchName="Pusat"
          initialRevision={1}
          initialBlocks={[]}
          catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
          dataTools={emptyDataTools}
          preview={null}
        />
        <FormDialog
          title="FAQ"
          triggerLabel="Kelola FAQ"
          initiallyOpen
          closeOnSave={false}
          refreshBuilderData
        >
          <p>Isi FAQ</p>
        </FormDialog>
      </>,
    );

    window.dispatchEvent(new Event("kgj:admin-saved"));
    window.removeEventListener("kgj:admin-saved", countAdminSaved);

    expect(adminSavedCount).toBe(1);
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("says which live block is hidden because its data is unavailable", () => {
    const blocks = [
      {
        id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "product_cta" as const,
        assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        width: "full" as const,
        isVisible: true,
      },
    ];
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialRevision={1}
        initialBlocks={blocks}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    expect(screen.getByText("Tersimpan dan tayang")).toBeVisible();
    expect(
      screen.getByText("1 blok belum tampil di halaman publik."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /Perbaiki/ })).toBeVisible();
  });

  it("opens the Form selected from a response-management link", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialSelectedBlockId="form-1"
        initialBlocks={[
          {
            id: "text-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
          {
            id: "form-1",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "assignment-1",
            fields: [
              {
                id: "field-1",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: {
                id: "assignment-1",
              },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getByRole("button", { name: /^Konsultasi/ })).toHaveFocus();
    fireEvent.click(screen.getByRole("tab", { name: "Pengiriman & tracking" }));
    expect(
      screen.getByRole("region", { name: "Ringkasan konfigurasi Form" }),
    ).toBeVisible();
  });

  it("leaves focus in place when the builder opens without a requested block", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "text-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(document.body).toHaveFocus();
  });

  it("keeps connected data controls inside the builder workspace", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Draft builder tersimpan.",
    });

    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "1f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "faq", label: "FAQ" }],
          products: [],
          links: [],
          sourceSummary: [
            { id: "gallery", label: "Galeri produk", detail: "2 aktif" },
            { id: "cta", label: "Tombol WhatsApp", detail: "1 aktif" },
          ],
        }}
        dataTools={{
          ...emptyDataTools,
          reviews: <button type="button">Atur ulasan Google</button>,
        }}
        preview={<p>Pratinjau tersimpan</p>}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Builder Link Bio" }),
    ).toBeVisible();
    expect(screen.getByText("Kanvas halaman")).toBeVisible();
    expect(screen.queryByText("Pratinjau tersimpan")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pratinjau" }));
    expect(screen.getByText("Pratinjau tersimpan")).toBeVisible();
    expect(screen.getByRole("button", { name: "Pratinjau" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByText("Pratinjau tersimpan")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Semua data halaman" })[0],
    );
    expect(
      screen.getByRole("heading", { name: "Semua data halaman" }),
    ).toBeVisible();
    expect(screen.getByText("Galeri produk")).toBeVisible();
    expect(screen.getByText("2 aktif")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^Ulasan Google/ }));
    expect(
      screen.getByRole("button", { name: "Atur ulasan Google" }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Semua data$/ }));

    const sourceDataTitle = screen.getByRole("heading", {
      name: "Semua data halaman",
    });
    expect(sourceDataTitle).toHaveFocus();
    expect(sourceDataTitle.closest("[role=dialog]")).toHaveAttribute(
      "aria-modal",
      "true",
    );
    expect(sourceDataTitle.closest("[role=dialog]")?.parentElement).toHaveClass(
      "kgj-admin",
    );
    expect(
      screen
        .getByRole("heading", { name: "Builder Link Bio", hidden: true })
        .closest("section")?.parentElement,
    ).toHaveProperty("inert", true);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: "Semua data halaman" })[0],
      ).toHaveFocus(),
    );

    window.dispatchEvent(new Event("kgj:branch-source-saved"));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    router.refresh.mockClear();

    expect(
      screen.queryByRole("button", { name: "Simpan draft" }),
    ).not.toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("offers uploaded images without a YouTube or external URL block", () => {
    render(
      <BranchPageBuilder
        branchId="3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "+ Embed YouTube" }),
    ).not.toBeInTheDocument();
    addFromLibrary("Gambar");
    expect(screen.getByLabelText("Unggah gambar")).toHaveAttribute(
      "type",
      "file",
    );
    expect(
      screen.getByText(
        "Disarankan 1080 × 1350 px (4:5). JPEG, PNG, atau WebP; maksimal 5 MB.",
      ),
    ).toBeVisible();
    expect(screen.queryByLabelText("URL gambar HTTPS")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Unggah gambar"), {
      target: {
        files: [new File(["preview"], "cincin.webp", { type: "image/webp" })],
      },
    });
    expect(
      screen.getByAltText("Pratinjau gambar yang dipilih"),
    ).toHaveAttribute("src", "blob:builder-preview");
  });

  it("saves a changed canvas automatically without a draft button", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
      revision: 1,
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "2f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.change(screen.getByLabelText("Teks"), {
      target: { value: "Halo terbaru" },
    });
    openInspectorTab("Tampilan");
    fireEvent.change(screen.getByLabelText("Ukuran teks"), {
      target: { value: "18" },
    });
    fireEvent.change(screen.getByLabelText("Unit"), {
      target: { value: "pt" },
    });
    fireEvent.change(screen.getByLabelText("Jarak baris"), {
      target: { value: "1.6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tebal" }));

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              text: "Halo terbaru",
              fontSize: 18,
              fontUnit: "pt",
              lineHeight: 1.6,
              isBold: true,
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
    expect(
      screen.queryByRole("button", { name: "Simpan draft" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Perubahan tersimpan otomatis.")).toBeVisible();
  });

  it("keeps the source-data drawer open during development strict effects", () => {
    render(
      <StrictMode>
        <BranchPageBuilder
          branchId="branch-1"
          branchName="KGJ Pusat"
          initialBlocks={[]}
          catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
          dataTools={emptyDataTools}
          preview={null}
        />
      </StrictMode>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "Semua data halaman" })[0],
    );

    expect(
      screen.getByRole("heading", { name: "Semua data halaman" }),
    ).toBeVisible();
  });

  it("lists each page data once as a row that opens its manager and says whether the page uses it", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "2f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "faq",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "faq", label: "FAQ" }],
          products: [],
          links: [],
          sourceSummary: [
            { id: "faq", label: "FAQ", detail: "8 aktif" },
            { id: "gallery", label: "Galeri produk", detail: "0 aktif" },
          ],
        }}
        dataTools={{
          ...emptyDataTools,
          faq: <p>Daftar FAQ cabang</p>,
          tracking: <p>Pengaturan Pixel</p>,
        }}
        preview={null}
      />,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "Semua data halaman" })[0],
    );
    const drawer = screen.getByRole("dialog");
    expect(
      within(drawer).getByRole("button", {
        name: /^FAQ 8 aktif Dipakai di halaman/,
      }),
    ).toBeVisible();
    expect(
      within(drawer).getByRole("button", {
        name: /^Galeri produk 0 aktif Belum dipakai/,
      }),
    ).toBeVisible();
    expect(within(drawer).queryByText("Distribusi")).not.toBeInTheDocument();
    expect(within(drawer).queryByText("Identitas")).not.toBeInTheDocument();
    expect(
      within(
        within(drawer).getByRole("region", { name: "Pengaturan cabang" }),
      ).getByRole("button", { name: /^Tracking Meta/ }),
    ).toBeVisible();
    expect(
      within(
        within(drawer).getByRole("region", { name: "Pengaturan cabang" }),
      ).getByRole("link", { name: /^Respons form/ }),
    ).toHaveAttribute("href", "/admin/form-responses?branchId=branch-1");

    fireEvent.click(within(drawer).getByRole("button", { name: /^FAQ/ }));
    expect(screen.getByRole("heading", { name: "Atur FAQ" })).toBeVisible();
    expect(screen.getByText("Daftar FAQ cabang")).toBeVisible();
    expect(within(drawer).queryByText(/draft/i)).not.toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("button", { name: /Semua data/ }));
    fireEvent.click(
      within(drawer).getByRole("button", { name: /^Tracking Meta/ }),
    );
    expect(
      screen.getByRole("heading", { name: "Lihat Tracking Meta" }),
    ).toBeVisible();
    expect(
      within(drawer).getByText(/Hanya-baca: dikelola admin teknis/),
    ).toBeVisible();
    expect(
      within(drawer).queryByText(/langsung tampil di halaman publik/),
    ).not.toBeInTheDocument();
  });

  it("lets a technical admin manage Tracking Meta from the drawer", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={{ ...emptyDataTools, tracking: <p>Pengaturan Pixel</p> }}
        canManageFormMeta
        preview={null}
      />,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "Semua data halaman" })[0],
    );
    const drawer = screen.getByRole("dialog");
    fireEvent.click(
      within(drawer).getByRole("button", { name: /^Tracking Meta/ }),
    );
    expect(
      screen.getByRole("heading", { name: "Atur Tracking Meta" }),
    ).toBeVisible();
    expect(
      within(drawer).getByText(/tidak mengubah tampilan halaman publik/),
    ).toBeVisible();
    expect(
      within(drawer).queryByText(/langsung tampil di halaman publik/),
    ).not.toBeInTheDocument();
  });

  it("shows only the selected block's data manager", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "section",
            sectionKey: "products",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [],
          links: [],
          sourceSummary: [
            { id: "cta", label: "Tombol WhatsApp", detail: "1 aktif" },
            { id: "gallery", label: "Galeri produk", detail: "2 aktif" },
          ],
        }}
        dataTools={{
          ...emptyDataTools,
          cta: <button type="button">Atur tombol WhatsApp</button>,
          gallery: <button type="button">Atur galeri produk</button>,
        }}
        preview={null}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Atur Pengaturan section/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Atur tombol WhatsApp/i }),
    );

    const sourceDataTitle = screen.getByRole("heading", {
      name: "Atur tombol WhatsApp",
    });
    expect(sourceDataTitle).toBeVisible();
    expect(sourceDataTitle).toHaveFocus();
    expect(
      within(screen.getByRole("dialog")).getByText("1 aktif"),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Atur galeri produk" }),
    ).not.toBeInTheDocument();
  });

  it("offers keyboard-accessible controls to reorder blocks", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
          {
            id: "block-2",
            type: "spacer",
            size: "md",
            showDivider: false,
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Naikkan Pemisah & jarak" }),
    );

    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(
      "Pemisah & jarak",
    );
  });

  it("keeps form field keys internal and offers plain-language question types", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "assignment-1",
            fields: [
              {
                id: "field-1",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "assignment-1" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.queryByText("Nama sistem")).not.toBeInTheDocument();
    expect(screen.getByText("Jenis jawaban")).toBeVisible();
    expect(screen.getByLabelText("Tombol WhatsApp tujuan")).toHaveValue(
      "assignment-1",
    );
    expect(screen.getByRole("option", { name: "Cincin" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Lihat respons form ini" }),
    ).toHaveAttribute(
      "href",
      "/admin/form-responses?branchId=branch-1&formId=block-1",
    );
    expect(
      screen.getByRole("button", { name: "+ Nama lengkap" }),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("Jenis jawaban"), {
      target: { value: "select" },
    });
    expect(screen.getByLabelText("Pilihan 1")).toHaveValue("Pilihan 1");
    expect(screen.getByLabelText("Pilihan 2")).toHaveValue("Pilihan 2");
    fireEvent.click(screen.getByRole("button", { name: "Tambah pilihan" }));
    expect(screen.getByLabelText("Pilihan 3")).toHaveValue("Pilihan 3");
    fireEvent.click(screen.getByRole("button", { name: "Hapus pilihan 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah pilihan" }));
    expect(screen.getByLabelText("Pilihan 3")).toHaveValue("Pilihan 2");
  });

  it("shows a repair marker and reorders form questions by touch without changing their response IDs", () => {
    const { container } = render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "assignment-1",
            fields: [
              {
                id: "field-1",
                name: "nama",
                label: "Nama",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
              {
                id: "field-2",
                name: "model",
                label: "Model",
                type: "select",
                placeholder: "",
                help: "",
                required: false,
                options: ["Classic", "Custom"],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "assignment-1" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Model/ })[0]);
    fireEvent.change(screen.getByLabelText("Pilihan 2"), {
      target: { value: "classic" },
    });
    expect(screen.getByText(/Perlu diperbaiki/)).toBeVisible();
    const fields = container.querySelectorAll("[data-form-field-index]");
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => fields[1],
    });
    const handle = container.querySelector("[data-form-field-drag-handle]");
    if (!handle) throw new Error("Drag handle field form tidak ditemukan.");
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType: "touch" });
    fireEvent.pointerMove(handle, {
      clientX: 0,
      clientY: 0,
      pointerId: 1,
      pointerType: "touch",
    });
    fireEvent.pointerUp(handle, { pointerId: 1, pointerType: "touch" });

    expect(
      container.querySelectorAll("[data-form-field-index]")[0],
    ).toHaveTextContent("Model");
    expect(screen.getByText(/ID respons dibuat otomatis/i)).toBeInTheDocument();
  });

  it("activates an inactive section when it is chosen from the block library", async () => {
    actions.activateBranchSection.mockResolvedValue({
      ok: true,
      message: "Ulasan Google aktif di halaman.",
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Ulasan Google");

    await waitFor(() =>
      expect(actions.activateBranchSection).toHaveBeenCalledWith(
        "branch-1",
        "google_reviews",
      ),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("listitem")).toHaveLength(1),
    );
    expect(router.refresh).toHaveBeenCalled();
    expect(
      screen.getByText("Ulasan Google aktif di halaman."),
    ).toBeInTheDocument();
  });

  it("offers to activate a section block that is no longer active", async () => {
    actions.activateBranchSection.mockResolvedValue({
      ok: true,
      message: "FAQ aktif di halaman.",
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d5",
            type: "section",
            sectionKey: "faq",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Aktifkan section" }));

    await waitFor(() =>
      expect(actions.activateBranchSection).toHaveBeenCalledWith(
        "branch-1",
        "faq",
      ),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("offers one Taplink-style block library without title-only list blocks", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [
            { sectionKey: "faq", label: "FAQ" },
            { sectionKey: "products", label: "Tombol WhatsApp" },
            { sectionKey: "secondary_links", label: "Tautan tambahan" },
            { sectionKey: "social_links", label: "Media sosial" },
          ],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Tambah blok" }));
    const library = screen.getByRole("dialog", { name: "Blok baru" });
    for (const name of [
      "Teks",
      "Tombol WhatsApp",
      "Tautan",
      "Logo",
      "Profil",
      "Banner",
      "Gambar",
      "Galeri",
      "FAQ",
      "Ulasan Google",
      "Form",
      "Pemisah",
      "Footer",
    ]) {
      expect(within(library).getByRole("button", { name })).toBeVisible();
    }
    expect(within(library).queryByText(/Judul daftar/)).toBeNull();
    expect(
      within(library).getByRole("button", { name: "Ulasan Google" }),
    ).toBeEnabled();
    expect(
      within(library).getByRole("button", { name: "Ulasan Google" }),
    ).toHaveAccessibleDescription(/Belum aktif/);

    fireEvent.click(within(library).getByRole("button", { name: "FAQ" }));

    expect(
      screen.queryByRole("dialog", { name: "Blok baru" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("FAQ");
  });

  it("opens WhatsApp button management from the block library", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "assignment-1" },
            },
          ],
          links: [{ id: "link-1", label: "Katalog" }],
          sourceSummary: [],
        }}
        dataTools={{
          ...emptyDataTools,
          cta: <AddCincinFromSource />,
          links: <button type="button">Atur tautan & sosial</button>,
        }}
        preview={null}
      />,
    );

    addFromLibrary("Tombol WhatsApp");
    expect(
      screen.getByRole("heading", { name: "Atur tombol WhatsApp" }),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Tambahkan Cincin ke kanvas" }),
    );
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Cincin");

    addFromLibrary("Tautan");
    expect(
      screen.getByRole("heading", { name: "Atur tautan & sosial" }),
    ).toBeVisible();
  });

  it("marks a section block whose data is empty as not shown yet", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "gallery",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "gallery", label: "Galeri Produk" }],
          products: [],
          links: [],
          sourceSummary: [
            {
              id: "gallery",
              label: "Galeri produk",
              detail: "0 aktif",
              ready: false,
            },
          ],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(
      "Belum tampil: belum ada foto galeri aktif.",
    );
    expect(
      screen.getByText("1 blok belum tampil di halaman publik."),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Perbaiki Galeri Produk" }),
    ).toBeVisible();
  });

  it("names an inactive button or link by its own name", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7d16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "product_cta",
            assignmentId: "6b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            width: "full",
            isVisible: true,
          },
          {
            id: "7e16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "link",
            linkId: "6c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [],
          links: [],
          inactiveNames: {
            "6b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4": "Anting",
            "6c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4": "Katalog lengkap",
          },
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    const [cta, link] = screen.getAllByRole("listitem");
    expect(cta).toHaveTextContent("Anting");
    expect(cta).toHaveTextContent("Tombol WhatsApp tidak aktif.");
    expect(cta).not.toHaveTextContent("CTA produk");
    expect(link).toHaveTextContent("Katalog lengkap");
    expect(link).toHaveTextContent("Tautan tidak aktif.");
    expect(
      screen.getByRole("button", { name: "Perbaiki Anting" }),
    ).toBeVisible();
  });

  it("places a button created in the drawer on the canvas once its data arrives", async () => {
    actions.savePageBuilder.mockResolvedValue({ ok: true, message: "" });
    const footer = {
      id: "9c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
      type: "section" as const,
      sectionKey: "footer" as const,
      width: "full" as const,
      isVisible: true,
    };
    const catalog = (withGelang: boolean) => ({
      sections: [{ sectionKey: "footer", label: "Footer" }],
      products: withGelang
        ? [
            {
              id: "product-2",
              name: "Gelang",
              assignment: { id: "5b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ]
        : [],
      links: [],
      sourceSummary: [],
    });
    const props = {
      branchId: "branch-1",
      branchName: "KGJ Pusat",
      initialBlocks: [footer],
      dataTools: { ...emptyDataTools, cta: <CreateGelangFromSource /> },
      preview: null,
    };
    const { rerender } = render(
      <BranchPageBuilder {...props} catalog={catalog(false)} />,
    );

    addFromLibrary("Tombol WhatsApp");
    fireEvent.click(screen.getByRole("button", { name: "Buat tombol Gelang" }));

    rerender(<BranchPageBuilder {...props} catalog={catalog(true)} />);

    expect(
      screen.getByRole("heading", { name: "Atur tombol WhatsApp" }),
    ).toBeVisible();
    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              type: "product_cta",
              assignmentId: "5b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            }),
            expect.objectContaining({ sectionKey: "footer" }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Gelang");
    expect(items[1]).toHaveTextContent("Footer");
  });

  it("returns to the selected canvas block after adding data from its manager", async () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "assignment-1" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={{ ...emptyDataTools, cta: <AddCincinFromSource /> }}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Semua data halaman" }));
    fireEvent.click(screen.getByRole("button", { name: /^Tombol WhatsApp/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Tambahkan Cincin ke kanvas" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Cincin/ })).toHaveFocus(),
    );
  });

  it("selects an existing data section instead of adding a duplicate", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [{ sectionKey: "faq", label: "Tanya jawab" }],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("FAQ");
    addFromLibrary("FAQ");

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Tanya jawab sudah ada di kanvas.")).toBeVisible();
  });

  it("routes form setup to CTA management when this branch has no active CTA", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={{
          ...emptyDataTools,
          cta: <button type="button">Atur tombol WhatsApp</button>,
        }}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Tambah blok" }));
    const formTile = within(
      screen.getByRole("dialog", { name: "Blok baru" }),
    ).getByRole("button", { name: "Form" });
    expect(formTile).toHaveAccessibleDescription(/Perlu Tombol WhatsApp aktif/);
    fireEvent.click(formTile);

    expect(
      screen.getByRole("heading", { name: "Atur tombol WhatsApp" }),
    ).toBeVisible();
    expect(screen.queryByText("Konsultasi")).not.toBeInTheDocument();
  });

  it("returns focus to the block library trigger after CTA management is closed", async () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={{
          ...emptyDataTools,
          cta: <button type="button">Atur tombol WhatsApp</button>,
        }}
        preview={null}
      />,
    );

    addFromLibrary("Form");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Tambah blok" })).toHaveFocus(),
    );
  });

  it("names the initial CTA chosen for a new form", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
      revision: 1,
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Form");

    expect(
      screen.getByText(
        "Tombol saat ini: Cincin. Ubah jika form ditujukan ke tombol lain.",
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "Tampilan" }));
    expect(screen.getByLabelText("Tampilkan judul form")).toBeChecked();
    expect(screen.getByLabelText("Tampilkan deskripsi")).toBeChecked();

    const buttonSettings = screen.getByRole("group", {
      name: "Tombol form",
    });
    fireEvent.click(
      within(buttonSettings).getByRole("button", { name: "Tengah" }),
    );
    fireEvent.click(
      within(buttonSettings).getByRole("button", { name: "Penuh" }),
    );
    fireEvent.click(
      within(buttonSettings).getByRole("button", { name: "Lembut" }),
    );

    fireEvent.click(screen.getByLabelText("Tampilkan judul form"));
    fireEvent.click(screen.getByLabelText("Tampilkan deskripsi"));

    expect(screen.getByLabelText("Tampilkan judul form")).not.toBeChecked();
    expect(screen.getByLabelText("Tampilkan deskripsi")).not.toBeChecked();
    expect(screen.getByLabelText("Judul form")).toHaveValue("Konsultasi");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue(
      "Isi data Anda, lalu lanjut ke WhatsApp.",
    );
    expect(screen.getByText("Judul disembunyikan")).toBeVisible();
    expect(screen.getByText("Deskripsi disembunyikan")).toBeVisible();
    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenLastCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              type: "form",
              showTitle: false,
              showDescription: false,
              submitButtonAlign: "center",
              submitButtonWidth: "full",
              submitButtonStyle: "soft",
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
  });

  it("keeps advanced Form settings in one configuration dialog", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
      revision: 1,
    });

    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Form");
    expect(screen.queryByLabelText("Tujuan data")).not.toBeInTheDocument();
    openFormConfiguration();

    const dialog = screen.getByRole("dialog", { name: "Konfigurasi Form" });
    expect(
      within(dialog).getByRole("group", {
        name: "Identitas pada daftar respons",
      }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("group", { name: "Tracking Form" }),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Sumber Meta Form")).toBeDisabled();
    for (const stage of [
      "Event Meta saat mulai mengisi",
      "Event Meta setelah respons tersimpan",
      "Event Meta saat popup berhasil tampil",
      "Event Meta saat menuju WhatsApp",
    ]) {
      expect(
        within(within(dialog).getByLabelText(stage)).getByRole("option", {
          name: "Contact",
        }),
      ).toBeInTheDocument();
      expect(
        within(within(dialog).getByLabelText(stage)).getByRole("option", {
          name: "Schedule",
        }),
      ).toBeInTheDocument();
    }
    expect(
      within(within(dialog).getByLabelText("Email")).getByRole("option", {
        name: "Nama",
      }),
    ).toBeInTheDocument();
    fireEvent.change(
      within(dialog).getByLabelText("Event Meta saat mulai mengisi"),
      { target: { value: "Schedule" } },
    );
    expect(
      within(dialog).getByLabelText("Event Meta saat mulai mengisi"),
    ).toHaveValue("Schedule");
    fireEvent.change(
      within(dialog).getByLabelText("Event Meta saat popup berhasil tampil"),
      { target: { value: "Purchase" } },
    );
    expect(
      within(dialog).getByText(/Purchase digunakan untuk pembelian nyata/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Nama depan")).toHaveValue("");
    fireEvent.change(within(dialog).getByLabelText("Nama depan"), {
      target: { value: "nama" },
    });
    expect(within(dialog).getByLabelText("Nama depan")).toHaveValue("nama");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Tutup dialog" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    openFormConfiguration();
    const reopenedDialog = screen.getByRole("dialog", {
      name: "Konfigurasi Form",
    });
    fireEvent.change(within(reopenedDialog).getByLabelText("Tujuan data"), {
      target: { value: "google_sheets" },
    });
    expect(
      within(reopenedDialog).getByLabelText("ID Spreadsheet"),
    ).toBeVisible();
    expect(within(reopenedDialog).getByLabelText("Nama tab")).toBeVisible();

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenLastCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              type: "form",
              submissionDestination: "google_sheets",
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
    expect(
      screen.getByRole("dialog", { name: "Konfigurasi Form" }),
    ).toBeVisible();
    expect(
      within(reopenedDialog).getByLabelText("ID Spreadsheet"),
    ).toBeVisible();
  });

  it("restores the Meta mode shown after undo", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialBlocks={[]}
        canManageFormMeta
        catalog={{
          sections: [],
          products: [
            {
              id: "p",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    addFromLibrary("Form");
    openFormConfiguration();
    let dialog = screen.getByRole("dialog", { name: "Konfigurasi Form" });
    expect(
      within(dialog).getByLabelText(
        "Buka WhatsApp otomatis setelah respons tersimpan",
      ),
    ).not.toBeChecked();
    fireEvent.change(within(dialog).getByLabelText("Sumber Meta Form"), {
      target: { value: "disabled" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Tutup dialog" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Batalkan" }));
    openFormConfiguration();
    dialog = screen.getByRole("dialog", { name: "Konfigurasi Form" });
    expect(within(dialog).getByLabelText("Sumber Meta Form")).toHaveValue(
      "inherit",
    );
  });

  it("prepares form headers after selecting a sheet tab", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
      revision: 1,
    });
    global.fetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ok: true,
            sheets: [{ title: "Sheet1", columnCount: 26 }],
          }),
          { status: 200 },
        ),
      ),
    );
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        googleSheetsConfigured
        googleSheetsServiceAccountEmail="forms@example.test"
        initialBlocks={[]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Form");
    openFormConfiguration();
    const dialog = screen.getByRole("dialog", { name: "Konfigurasi Form" });
    fireEvent.change(within(dialog).getByLabelText("Tujuan data"), {
      target: { value: "google_sheets" },
    });
    expect(within(dialog).getByText("forms@example.test")).toBeVisible();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Salin email" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("forms@example.test"),
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Email berhasil disalin.",
    );
    fireEvent.change(within(dialog).getByLabelText("ID Spreadsheet"), {
      target: { value: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Periksa koneksi & pilih tab",
      }),
    );

    expect(
      await within(dialog).findByRole("option", { name: "Sheet1" }),
    ).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText("Nama tab"), {
      target: { value: "Sheet1" },
    });
    expect(
      within(dialog).getByText("Konfigurasi Google Sheets belum diverifikasi"),
    ).toBeVisible();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Siapkan kolom Form" }),
    );
    expect(
      await within(dialog).findByText("Kolom Form telah disiapkan"),
    ).toBeVisible();
    expect(within(dialog).getByText("Kolom Form otomatis")).toBeVisible();
    expect(
      within(dialog).queryByLabelText("Kolom Google Sheets untuk Nama"),
    ).toBeNull();
  });

  it("explains how to repair an existing form whose CTA is no longer active", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "00000000-0000-0000-0000-000000000000",
            fields: [
              {
                id: "field-1",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={{
          ...emptyDataTools,
          cta: <button type="button">Atur tombol WhatsApp</button>,
        }}
        preview={null}
      />,
    );

    expect(
      screen.getByText("Tombol WhatsApp tujuan belum tersedia."),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Atur tombol WhatsApp" }),
    );
    expect(
      screen.getByRole("heading", { name: "Atur tombol WhatsApp" }),
    ).toBeVisible();
  });

  it("asks Marketing to choose a replacement when a form CTA is no longer active", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "00000000-0000-0000-0000-000000000000",
            fields: [
              {
                id: "field-1",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "assignment-1" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getByLabelText("Tombol WhatsApp tujuan")).toHaveValue("");
    expect(
      screen.getByRole("option", { name: "Pilih tombol WhatsApp tujuan" }),
    ).toBeVisible();
  });

  it("turns one Text block into a heading or paragraph without heading levels", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
      revision: 1,
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Koleksi pernikahan",
            textAlign: "center",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    const style = screen.getByRole("group", { name: "Gaya teks" });
    expect(
      within(style).getByRole("button", { name: "Paragraf" }),
    ).toHaveAttribute("aria-pressed", "true");
    openInspectorTab("Tampilan");
    expect(screen.getByLabelText("Ukuran teks")).toBeVisible();
    openInspectorTab("Isi");

    fireEvent.click(
      within(screen.getByRole("group", { name: "Gaya teks" })).getByRole(
        "button",
        { name: "Judul" },
      ),
    );

    expect(screen.queryByLabelText("Level judul")).not.toBeInTheDocument();
    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenLastCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
              type: "heading",
              text: "Koleksi pernikahan",
              level: "h2",
              textAlign: "center",
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );

    fireEvent.click(
      within(screen.getByRole("group", { name: "Gaya teks" })).getByRole(
        "button",
        { name: "Paragraf" },
      ),
    );
    expect(screen.queryByRole("button", { name: "HTML kustom" })).toBeNull();
    openInspectorTab("Tampilan");
    expect(screen.getByLabelText("Ukuran teks")).toBeVisible();
  });

  it("offers width only to return a legacy half-width block to full width", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Penuh",
            width: "full",
            isVisible: true,
          },
          {
            id: "block-2",
            type: "rich_text",
            text: "Setengah",
            width: "half",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.queryByLabelText(/Lebar/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Teks.*Setengah/ }));
    fireEvent.change(screen.getByLabelText(/Lebar/), {
      target: { value: "full" },
    });

    expect(screen.queryByLabelText(/Lebar/)).not.toBeInTheDocument();
  });

  it("edits a WhatsApp button's content in place and its look in the Tampilan tab", async () => {
    actions.savePageBuilder.mockResolvedValue({ ok: true, message: "" });
    const assignmentId = "7a16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7b16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "product_cta",
            assignmentId,
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: assignmentId },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        blockEditors={{
          products: { [assignmentId]: <p>Form tombol Cincin</p> },
        }}
        preview={null}
      />,
    );

    expect(screen.getByRole("tab", { name: "Isi" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Form tombol Cincin")).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Tampilan" }));
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).queryByText("Form tombol Cincin")).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Garis" }));
    fireEvent.click(within(panel).getByLabelText("Tampilkan deskripsi"));
    fireEvent.click(within(panel).getByRole("button", { name: "Kiri" }));

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              buttonStyle: "outline",
              showDescription: false,
              textAlign: "left",
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
  });

  it("adds a new block above the footer so the footer stays last", async () => {
    actions.savePageBuilder.mockResolvedValue({ ok: true, message: "" });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
          {
            id: "9c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "footer",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "footer", label: "Footer" }],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Pemisah");

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({ type: "rich_text" }),
            expect.objectContaining({ type: "spacer" }),
            expect.objectContaining({ sectionKey: "footer" }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
  });

  it("shows each block's chosen look on the edit canvas", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "gallery",
            width: "full",
            isVisible: true,
            appearance: { galleryLayout: "grid", galleryInitialCount: 4 },
          },
          {
            id: "8c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "faq",
            width: "full",
            isVisible: true,
            appearance: { faqStyle: "line", faqOpenFirst: true },
          },
          {
            id: "9c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "footer",
            width: "full",
            isVisible: true,
          },
          {
            id: "ac16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "image",
            path: "branches/branch-1/cincin.webp",
            alt: "Cincin emas",
            caption: "Koleksi cincin kawin",
            aspectRatio: "1:1",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [
            { sectionKey: "gallery", label: "Galeri Produk" },
            { sectionKey: "faq", label: "FAQ" },
            { sectionKey: "footer", label: "Footer" },
          ],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /^Galeri Produk.*Grid · 4 foto awal/,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: /^FAQ.*Garis · pertanyaan pertama terbuka/,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: /^Footer.*Kiri-kanan · tautan privasi tampil/,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Rasio 1:1.*Koleksi cincin kawin/ }),
    ).toBeVisible();
  });

  it("sets a data section's own look without leaving the builder", async () => {
    actions.savePageBuilder.mockResolvedValue({ ok: true, message: "" });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7c16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "gallery",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "gallery", label: "Galeri Produk" }],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Tampilan" }));
    const panel = screen.getByRole("tabpanel");
    fireEvent.click(within(panel).getByRole("button", { name: "Grid" }));
    fireEvent.change(
      within(panel).getByLabelText("Foto yang langsung tampil"),
      {
        target: { value: "4" },
      },
    );
    expect(within(panel).getByLabelText("Geser otomatis di HP")).toBeDisabled();

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              appearance: { galleryLayout: "grid", galleryInitialCount: 4 },
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
  });

  it("brings a phone user to the settings of the block they pick and back", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query.includes("max-width"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      render(
        <BranchPageBuilder
          branchId="branch-1"
          branchName="KGJ Pusat"
          initialBlocks={[
            {
              id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
              type: "rich_text",
              text: "Halo",
              width: "full",
              isVisible: true,
            },
            {
              id: "7f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
              type: "rich_text",
              text: "Koleksi baru",
              width: "full",
              isVisible: true,
            },
          ]}
          catalog={{
            sections: [],
            products: [],
            links: [],
            sourceSummary: [],
          }}
          dataTools={emptyDataTools}
          preview={null}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: /Koleksi baru/ }));
      expect(
        screen.getByRole("heading", { name: "Pengaturan blok" }),
      ).toHaveFocus();

      fireEvent.click(
        screen.getByRole("button", { name: "Kembali ke kanvas" }),
      );
      expect(
        screen.getByRole("button", { name: /Koleksi baru/ }),
      ).toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("opens the profile and link content of a block right in its settings", () => {
    const linkId = "7d16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "7e16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "brand_header",
            width: "full",
            isVisible: true,
          },
          {
            id: "7f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "link",
            linkId,
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "brand_header", label: "Profil" }],
          products: [],
          links: [{ id: linkId, label: "Katalog" }],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        blockEditors={{
          profile: <p>Form profil cabang</p>,
          links: { [linkId]: <p>Form tautan Katalog</p> },
        }}
        preview={null}
      />,
    );

    expect(screen.getByText("Form profil cabang")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^Katalog/ }));
    expect(screen.getByText("Form tautan Katalog")).toBeVisible();
    expect(screen.queryByText("Form profil cabang")).toBeNull();
  });

  it("lets Marketing style a section title on its canvas block", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Perubahan tersimpan otomatis.",
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "faq",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "faq", label: "FAQ", publicTitle: "FAQ" }],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getByLabelText("Mode judul bagian")).toHaveValue("inherit");
    fireEvent.change(screen.getByLabelText("Mode judul bagian"), {
      target: { value: "custom" },
    });
    expect(screen.getByLabelText("Mode judul bagian")).toHaveValue("custom");
    const sectionTitle = await screen.findByLabelText("Teks judul bagian");
    fireEvent.change(sectionTitle, {
      target: { value: "Tanya jawab" },
    });
    openInspectorTab("Tampilan");
    fireEvent.change(screen.getByLabelText("Level judul bagian"), {
      target: { value: "h3" },
    });
    fireEvent.change(screen.getByLabelText("Ukuran judul bagian"), {
      target: { value: "20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tengah" }));

    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [
            expect.objectContaining({
              title: expect.objectContaining({
                mode: "custom",
                text: "Tanya jawab",
                level: "h3",
                fontSize: 20,
                textAlign: "center",
              }),
            }),
          ],
          null,
        ),
      { timeout: 1_500 },
    );
    openInspectorTab("Isi");
    expect(screen.getByLabelText("Teks judul bagian")).toHaveValue(
      "Tanya jawab",
    );
  });

  it("explains a custom section title and validates it beside the field", async () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "section",
            sectionKey: "faq",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [{ sectionKey: "faq", label: "FAQ", publicTitle: "FAQ" }],
          products: [],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.change(screen.getByLabelText("Mode judul bagian"), {
      target: { value: "custom" },
    });
    expect(screen.getByLabelText("Mode judul bagian")).toHaveValue("custom");
    const title = await screen.findByLabelText("Teks judul bagian");
    expect(
      screen.getByText(
        "Judul kustom tidak mengikuti perubahan judul di Sumber Data Halaman.",
      ),
    ).toBeVisible();

    fireEvent.change(title, { target: { value: "" } });

    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Judul kustom tidak boleh kosong.")).toBeVisible();
  });

  it("keeps legacy HTML available for reference but not editable", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "legacy-html",
            type: "html",
            html: "<p>Konten lama</p>",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getByLabelText("Kode HTML lama")).toHaveAttribute("readonly");
  });

  it("reorders blocks with a touch drag handle", () => {
    const { container } = render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
          {
            id: "block-2",
            type: "spacer",
            size: "md",
            showDivider: false,
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    const items = screen.getAllByRole("listitem");
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => items[1],
    });
    const handle = container.querySelector("[data-builder-drag-handle]");

    fireEvent.pointerDown(handle!, { pointerId: 1, pointerType: "touch" });
    fireEvent.pointerMove(handle!, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 10,
      clientY: 80,
    });
    fireEvent.pointerUp(handle!, { pointerId: 1, pointerType: "touch" });

    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(
      "Pemisah & jarak",
    );
  });

  it("edits a legacy spacer with a precise vertical gap and divider", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Draft builder tersimpan.",
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "spacer",
            size: "lg",
            showDivider: false,
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.getByText("64 px")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Isi jarak dalam piksel"), {
      target: { value: "37" },
    });
    fireEvent.click(screen.getByLabelText("Tampilkan garis pemisah"));

    expect(screen.getByText("37 px")).toBeVisible();
    expect(
      screen.getByText("Perubahan akan tersimpan dan tayang"),
    ).toBeVisible();
    await waitFor(
      () =>
        expect(actions.savePageBuilder).toHaveBeenCalledWith(
          "branch-1",
          [expect.objectContaining({ spacingPx: 37, showDivider: true })],
          null,
        ),
      { timeout: 1_500 },
    );
  });

  it("lets a deleted block be restored before automatic saving", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
    expect(screen.getByText("Blok dihapus dari draft.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Urungkan" }));

    expect(screen.getByLabelText("Teks")).toHaveValue("Halo");
  });

  it("shows a recovery message after automatic saving fails", async () => {
    actions.savePageBuilder.mockRejectedValue(new Error("offline"));

    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    addFromLibrary("Teks");

    expect(
      await screen.findByRole("button", { name: "Coba lagi" }),
    ).toBeVisible();
  });

  it("groups a continuous text edit into one undo step", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    const text = screen.getByLabelText("Teks");
    fireEvent.change(text, { target: { value: "Halo satu" } });
    fireEvent.change(text, { target: { value: "Halo dua" } });
    fireEvent.click(screen.getByRole("button", { name: "Batalkan" }));

    expect(text).toHaveValue("Halo");
  });

  it("warns before the browser discards an unsaved draft", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.change(screen.getByLabelText("Teks"), {
      target: { value: "Berubah" },
    });
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it("asks before an internal link leaves an unsaved draft", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={<Link href="/admin/branches">Keluar builder</Link>}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pratinjau" }));

    fireEvent.change(screen.getByLabelText("Teks"), {
      target: { value: "Berubah" },
    });
    const navigation = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    screen
      .getByRole("link", { name: "Keluar builder" })
      .dispatchEvent(navigation);

    expect(confirm).toHaveBeenCalledWith(
      "Perubahan belum tersimpan otomatis. Tetap keluar?",
    );
    expect(navigation.defaultPrevented).toBe(true);
  });

  it("asks before logout discards an unsaved draft", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "block-1",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.change(screen.getByLabelText("Teks"), {
      target: { value: "Berubah" },
    });
    const logout = new Event("kgj:admin-before-logout", { cancelable: true });
    window.dispatchEvent(logout);

    expect(confirm).toHaveBeenCalledWith(
      "Perubahan belum tersimpan otomatis. Tetap keluar?",
    );
    expect(logout.defaultPrevented).toBe(true);
  });

  it("shows a complete form-only page as live and asks for a privacy URL", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        privacyUrl={null}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            fields: [
              {
                id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.queryByText(/belum tampil di halaman publik/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Terbitkan perubahan" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /form dapat menyimpan data pengunjung\. tambahkan URL kebijakan privasi di/i,
      ),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Standar & Template KGJ" }),
    ).toHaveAttribute("href", "/admin/settings");
  });

  it("does not warn about privacy for a hidden form", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        privacyUrl={null}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            fields: [
              {
                id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                name: "nama",
                label: "Nama lengkap",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: false,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(
      screen.queryByText(/form dapat menyimpan data pengunjung/i),
    ).not.toBeInTheDocument();
  });

  it("does not count a block Marketing hid as missing from the public page", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: false,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.queryByText(/belum tampil di halaman publik/)).toBeNull();
  });

  it("keeps saving a block whose data is inactive and says it is hidden", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Tersimpan dan tayang.",
      revision: 1,
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "product_cta",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(
      screen.getByText("1 blok belum tampil di halaman publik."),
    ).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tombol WhatsApp tidak aktif. Atur data terkait.",
    );

    fireEvent.click(screen.getByLabelText("Tampilkan blok"));

    await waitFor(() => expect(actions.savePageBuilder).toHaveBeenCalled());
  });

  it("identifies an unfinished image and opens its block settings", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialRevision={1}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Halo",
            width: "full",
            isVisible: true,
          },
          {
            id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "image",
            path: "",
            alt: "",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    expect(screen.getByText("Tersimpan dan tayang")).toBeVisible();
    expect(
      screen.getByText(/Unggah gambar agar blok tampil di halaman publik/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Perbaiki Gambar" }));
    expect(screen.getByText("Sedang mengatur: Gambar")).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Pengaturan blok" }),
    ).toHaveFocus();
  });

  it("opens the Form settings when Google Sheets needs setup", async () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialRevision={1}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            submissionDestination: "google_sheets",
            fields: [
              {
                id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                name: "nama",
                label: "Nama",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Perbaiki Konsultasi" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Konfigurasi Form" }),
    ).toBeVisible();
  });

  it("explains which Form field needs a label", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="Pusat"
        initialRevision={1}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "form",
            title: "Konsultasi",
            description: "",
            submitLabel: "Kirim",
            privacyNotice: "Data disimpan KGJ.",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            fields: [
              {
                id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                name: "nama",
                label: "",
                type: "text",
                placeholder: "",
                help: "",
                required: true,
                options: [],
              },
            ],
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );
    expect(screen.getByText(/Isi nama pertanyaan Form/)).toBeVisible();
  });

  it("reports no hidden block when a visible WhatsApp CTA is complete", () => {
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "product_cta",
            assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            width: "full",
            isVisible: true,
          },
        ]}
        catalog={{
          sections: [],
          products: [
            {
              id: "product-1",
              name: "Cincin",
              assignment: { id: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4" },
            },
          ],
          links: [],
          sourceSummary: [],
        }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    expect(screen.queryByText(/belum tampil di halaman publik/)).toBeNull();
  });

  it("publishes an old draft only after Marketing chooses to", async () => {
    actions.savePageBuilder.mockResolvedValue({
      ok: true,
      message: "Tersimpan dan tayang.",
      revision: 3,
    });
    const blocks = [
      {
        id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "rich_text" as const,
        text: "Draft lama",
        width: "full" as const,
        isVisible: true,
      },
    ];
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialRevision={2}
        initialBlocks={blocks}
        hasUnpublishedDraft
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    const notice = screen.getByRole("region", { name: "Draft lama" });
    expect(notice).toHaveTextContent(
      "Halaman ini punya draft lama yang belum diterbitkan.",
    );
    expect(actions.savePageBuilder).not.toHaveBeenCalled();

    fireEvent.click(
      within(notice).getByRole("button", { name: "Terbitkan draft lama" }),
    );

    await waitFor(() =>
      expect(actions.savePageBuilder).toHaveBeenCalledWith(
        "branch-1",
        blocks,
        2,
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Draft lama" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("keeps the public version when Marketing discards an old draft", async () => {
    actions.discardUnpublishedBuilderDraft.mockResolvedValue({
      ok: false,
      conflict: true,
      message: "Halaman telah diubah oleh editor lain. Muat versi terbaru.",
    });
    render(
      <BranchPageBuilder
        branchId="branch-1"
        branchName="KGJ Pusat"
        initialRevision={2}
        initialBlocks={[
          {
            id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            type: "rich_text",
            text: "Draft lama",
            width: "full",
            isVisible: true,
          },
        ]}
        hasUnpublishedDraft
        catalog={{ sections: [], products: [], links: [], sourceSummary: [] }}
        dataTools={emptyDataTools}
        preview={null}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pakai versi publik" }));

    await waitFor(() =>
      expect(actions.discardUnpublishedBuilderDraft).toHaveBeenCalledWith(
        "branch-1",
        2,
      ),
    );
    expect(actions.savePageBuilder).not.toHaveBeenCalled();
  });
});
