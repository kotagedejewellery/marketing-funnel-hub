import type { ComponentProps } from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { FormResponseTable } from "./form-response-table";

describe("FormResponseTable", () => {
  beforeEach(() => {
    router.refresh.mockReset();
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Konsultasi",
          decryptable: true,
          values: [{ label: "Nama lengkap", value: "Nadia" }],
        }),
      ),
    );
  });

  it("keeps answers out of the table until an admin requests detail", async () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identity: { name: "Nadia Putri", contact: "0812••••1234" },
            googleSheetsStatus: "failed",
            googleSheetsErrorCode: "spreadsheet_access_denied",
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(screen.queryByText("Nadia")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Google Sheets gagal: akses Spreadsheet ditolak"),
    ).not.toHaveLength(0);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Lihat data pengisi" })[0],
    );

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/admin/form-responses/0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
      { cache: "no-store" },
    );
    expect(await screen.findByText("Nadia")).toBeVisible();
  });

  it("shows the configured respondent summary without exposing a full contact", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identity: { name: "Nadia Putri", contact: "0812••••1234" },
            googleSheetsStatus: null,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(screen.getAllByText("Nadia Putri")).not.toHaveLength(0);
    expect(screen.getAllByText("0812••••1234")).not.toHaveLength(0);
    expect(screen.queryByText("081234567890")).not.toBeInTheDocument();
  });

  it("tells an automatic WhatsApp opening apart from a response that never continued", () => {
    const row = {
      submittedAt: new Date("2026-11-17T00:00:00Z"),
      whatsappContinuedAt: null,
      formTitle: "Konsultasi",
      branchName: "KGJ Pusat",
      productName: "Cincin",
      identity: null,
      googleSheetsStatus: null,
    };
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={2}
        summary={{ submitted: 2, continued: 0, autoOpened: 1 }}
        pageCount={1}
        rows={[
          {
            ...row,
            id: "1c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            whatsappAutoOpened: true,
          },
          {
            ...row,
            id: "2c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            whatsappAutoOpened: false,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(screen.getAllByText("Dibuka otomatis")).not.toHaveLength(0);
    expect(screen.getAllByText("Belum dilanjutkan")).not.toHaveLength(0);
    expect(
      screen.getByText("0 dari 2 lanjut WhatsApp · 1 dibuka otomatis"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Status WhatsApp")).getByRole("option", {
        name: "Dibuka otomatis",
      }),
    ).toHaveValue("auto");
  });

  it("offers an explicit identity backfill for a response without a summary", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          updated: 1,
          skipped: 0,
          nextCursor: "batch-dua",
        }),
        { status: 200 },
      ),
    );
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formBlockId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identityConfiguration: "ready",
            googleSheetsStatus: null,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(
      screen.queryByRole("link", { name: "Atur identitas Form" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Google Sheets" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Tampilkan pengisi di daftar" })[0],
    );

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/admin/form-responses/identity-backfill",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          }),
        }),
      ),
    );
    expect(
      await screen.findByText(
        "Identitas diperbarui untuk 1 respons. Jalankan lagi untuk batch berikutnya.",
      ),
    ).toBeVisible();
    expect(router.refresh).toHaveBeenCalled();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Tampilkan pengisi di daftar" })[0],
    );
    await waitFor(() =>
      expect(global.fetch).toHaveBeenLastCalledWith(
        "/api/admin/form-responses/identity-backfill",
        expect.objectContaining({
          body: JSON.stringify({
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            cursor: "batch-dua",
          }),
        }),
      ),
    );
  });

  it("guides identity setup before offering a backfill", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formBlockId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identityConfiguration: "needs_setup",
            googleSheetsStatus: null,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(
      screen.getAllByRole("link", { name: "Atur identitas Form" })[0],
    ).toHaveAttribute(
      "href",
      "/admin/branches/3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4/link-bio?form=5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
    );
    expect(
      screen.queryByRole("button", { name: "Tampilkan pengisi di daftar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Nama customer belum tampil di daftar."),
    ).toBeVisible();
  });

  it("asks an admin to resolve the old draft before offering a backfill", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formBlockId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identityConfiguration: "needs_publish",
            googleSheetsStatus: null,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(
      screen.getAllByRole("link", {
        name: "Selesaikan draft lama di Builder",
      })[0],
    ).toHaveAttribute(
      "href",
      "/admin/branches/3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4/link-bio?form=5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
    );
    expect(
      screen.queryByRole("button", { name: "Tampilkan pengisi di daftar" }),
    ).not.toBeInTheDocument();
  });

  it("lets the admin return to the first page after paging forward", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          cursor: "cursor-2",
          page: 1,
        }}
        total={0}
        summary={{ submitted: 0, continued: 0 }}
        pageCount={1}
        rows={[]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Halaman pertama" }),
    ).toHaveAttribute(
      "href",
      "?branchId=3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4&page=1",
    );
  });

  it("folds the filters behind one button that names the active filters", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={0}
        summary={{ submitted: 0, continued: 0 }}
        pageCount={1}
        rows={[]}
        branches={[
          { id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4", name: "KGJ Pusat" },
        ]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    const toggle = screen.getByRole("button", {
      name: "Ubah filter: Cabang KGJ Pusat",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("explains an empty contact search instead of suggesting filters", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true, rows: [] }), { status: 200 }),
      );
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={0}
        summary={{ submitted: 0, continued: 0 }}
        pageCount={1}
        rows={[]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    fireEvent.change(screen.getByLabelText("Cari nomor atau email pengisi"), {
      target: { value: "08123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cari kontak" }));

    expect(
      await screen.findByRole("heading", {
        name: "Tidak ada respons dengan kontak ini",
      }),
    ).toBeVisible();
    expect(
      screen.queryByText(/Ubah filter atau tunggu/),
    ).not.toBeInTheDocument();
  });

  it("tells the admin to sign in again when the session has ended", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: false }), { status: 401 }),
      );
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={0}
        summary={{ submitted: 0, continued: 0 }}
        pageCount={1}
        rows={[]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    fireEvent.change(screen.getByLabelText("Cari nomor atau email pengisi"), {
      target: { value: "08123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cari kontak" }));

    expect(
      await screen.findByText(
        "Sesi berakhir. Muat ulang halaman lalu masuk lagi untuk melanjutkan.",
      ),
    ).toBeVisible();
  });

  it("says the Form was removed instead of linking to a missing block", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            branchId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            formBlockId: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identityConfiguration: "form_removed",
            googleSheetsStatus: null,
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(screen.getAllByText("Form sudah dihapus")[0]).toBeVisible();
    expect(
      screen.queryByRole("link", { name: /identitas Form|draft lama/ }),
    ).not.toBeInTheDocument();
  });

  it("offers recovery for a pending Sheets delivery but not an uncertain one", () => {
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={2}
        summary={{ submitted: 2, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            googleSheetsStatus: "pending",
          },
          {
            id: "1c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            googleSheetsStatus: "unknown",
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    expect(screen.getAllByText("Google Sheets menunggu")).not.toHaveLength(0);
    expect(
      screen.getAllByText("Periksa Google Sheets: status tidak pasti"),
    ).not.toHaveLength(0);
    expect(
      screen.getAllByRole("button", { name: /Kirim ulang (Google )?Sheets/i }),
    ).toHaveLength(2);
  });

  it("explains a safe Google Sheets retry failure without exposing provider data", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ ok: false, code: "spreadsheet_access_denied" }),
          { status: 409 },
        ),
      );
    render(
      <FormResponseTable
        filters={{
          branchId: null,
          formId: null,
          productBranchId: null,
          start: null,
          end: null,
          whatsappStatus: null,
          page: 1,
        }}
        total={1}
        summary={{ submitted: 1, continued: 0 }}
        pageCount={1}
        rows={[
          {
            id: "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            googleSheetsStatus: "failed",
          },
        ]}
        branches={[]}
        forms={[]}
        products={[]}
        filterError={false}
      />,
    );

    fireEvent.click(
      screen.getAllByRole("button", {
        name: /Kirim ulang (Google )?Sheets/i,
      })[0],
    );

    expect(
      await screen.findByText(
        "Google Sheets belum dapat dikirim ulang: akses Spreadsheet ditolak.",
      ),
    ).toBeVisible();
  });

  describe("deleting test or unwanted responses", () => {
    const firstId = "0c6b5a8d-c36b-43d6-a183-876aaea89eb1";
    const secondId = "1c6b5a8d-c36b-43d6-a183-876aaea89eb1";

    function renderTwoResponses() {
      render(
        <FormResponseTable
          filters={{
            branchId: null,
            formId: null,
            productBranchId: null,
            start: null,
            end: null,
            whatsappStatus: null,
            page: 1,
          }}
          total={2}
          summary={{ submitted: 2, continued: 0 }}
          rows={[firstId, secondId].map((id, index) => ({
            id,
            submittedAt: new Date("2026-11-17T00:00:00Z"),
            whatsappContinuedAt: null,
            formTitle: "Konsultasi",
            branchName: "KGJ Pusat",
            productName: "Cincin",
            identity: { name: `Uji ${index + 1}`, contact: null },
            googleSheetsStatus: null,
          }))}
          branches={[]}
          forms={[]}
          products={[]}
          filterError={false}
        />,
      );
    }

    beforeEach(() => {
      HTMLDialogElement.prototype.close = function close() {
        this.removeAttribute("open");
        this.dispatchEvent(new Event("close"));
      };
    });

    it("deletes every selected response on this page only after confirmation", async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: true, deleted: 2 })),
        );
      renderTwoResponses();

      expect(
        screen.queryByRole("button", { name: /Hapus terpilih/ }),
      ).not.toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("checkbox", {
          name: "Pilih semua respons di halaman ini",
        }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Hapus terpilih (2)" }),
      );

      expect(
        await screen.findByRole("heading", {
          name: "Hapus permanen 2 respons?",
        }),
      ).toBeVisible();
      expect(global.fetch).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Hapus 2 respons" }));

      await waitFor(() =>
        expect(global.fetch).toHaveBeenCalledWith(
          "/api/admin/form-responses/delete",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: [firstId, secondId] }),
          },
        ),
      );
      expect(
        await screen.findByText("2 respons dihapus permanen."),
      ).toBeVisible();
      expect(router.refresh).toHaveBeenCalled();
    });

    it("cancels without deleting anything", async () => {
      renderTwoResponses();

      fireEvent.click(
        screen.getAllByRole("checkbox", { name: "Pilih respons Uji 1" })[0],
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Hapus terpilih (1)" }),
      );
      fireEvent.click(await screen.findByRole("button", { name: "Batal" }));

      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("deletes the response an admin is reading, for a customer's deletion request", async () => {
      renderTwoResponses();
      fireEvent.click(
        screen.getAllByRole("button", { name: "Lihat data pengisi" })[0],
      );
      await screen.findByText("Nadia");
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: true, deleted: 1 })),
        );

      fireEvent.click(
        screen.getByRole("button", { name: "Hapus respons ini" }),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Hapus 1 respons" }),
      );

      await waitFor(() =>
        expect(global.fetch).toHaveBeenCalledWith(
          "/api/admin/form-responses/delete",
          expect.objectContaining({
            body: JSON.stringify({ ids: [firstId] }),
          }),
        ),
      );
      expect(
        await screen.findByText("1 respons dihapus permanen."),
      ).toBeVisible();
    });

    it("keeps the responses and says so when deletion fails", async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false }), { status: 409 }),
        );
      renderTwoResponses();

      fireEvent.click(
        screen.getAllByRole("checkbox", { name: "Pilih respons Uji 2" })[0],
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Hapus terpilih (1)" }),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Hapus 1 respons" }),
      );

      expect(
        await screen.findByText(
          "Respons belum dihapus. Muat ulang halaman lalu coba lagi.",
        ),
      ).toBeVisible();
      expect(router.refresh).not.toHaveBeenCalled();
    });
  });

  describe("compact filters", () => {
    const branchId = "7c6b5a8d-c36b-43d6-a183-876aaea89eb1";
    const emptyFilters: ComponentProps<typeof FormResponseTable>["filters"] = {
      branchId: null,
      formId: null,
      productBranchId: null,
      start: null,
      end: null,
      whatsappStatus: null,
      sheetsStatus: null,
    };

    function renderFilters(filters: Partial<typeof emptyFilters>, total = 0) {
      return render(
        <FormResponseTable
          filters={{ ...emptyFilters, ...filters }}
          total={total}
          summary={{ submitted: 0, continued: 0 }}
          rows={[]}
          branches={[{ id: branchId, name: "Jakarta" }]}
          forms={[]}
          products={[]}
          filterError={false}
        />,
      );
    }

    it("keeps the less used filters folded until one of them is in use", () => {
      const { container, unmount } = renderFilters({});
      expect(container.querySelector("details")).not.toHaveAttribute("open");
      unmount();

      const active = renderFilters({ sheetsStatus: "needs_review" });
      expect(active.container.querySelector("details")).toHaveAttribute("open");
      expect(screen.getByText("Filter lainnya (1 aktif)")).toBeVisible();
    });

    it("lists each active filter with a way to remove just that one", () => {
      renderFilters({ branchId, start: "2026-12-01" });

      expect(
        screen.getByRole("link", { name: "Hapus filter Cabang: Jakarta" }),
      ).toHaveAttribute("href", "?start=2026-12-01");
      expect(
        screen.getByRole("link", { name: "Hapus filter Dari: 1 Des 2026" }),
      ).toHaveAttribute("href", `?branchId=${branchId}`);
    });

    it("exports with the same filters from the page header", () => {
      renderFilters({ branchId }, 3);

      expect(
        screen.getByRole("link", { name: "Export CSV (maks. 1.000)" }),
      ).toHaveAttribute("href", `/api/admin/forms/export?branchId=${branchId}`);
    });

    it("offers no export when no response matches", () => {
      renderFilters({ branchId });

      expect(
        screen.queryByRole("link", { name: /Export CSV/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("Belum ada respons untuk diekspor."),
      ).toBeVisible();
    });
  });
});
