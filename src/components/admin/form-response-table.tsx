"use client";

import { type FormEvent, useRef, useState } from "react";
import Link from "next/link";
import { CollapsibleFilters } from "@/components/admin/collapsible-filters";
import { useRouter } from "next/navigation";

import { DestructiveConfirmDialog } from "@/components/admin/destructive-confirm-dialog";
import { PageHeader } from "@/components/admin/page-header";

type Filters = {
  branchId: string | null;
  formId: string | null;
  productBranchId: string | null;
  start: string | null;
  end: string | null;
  whatsappStatus: "continued" | "auto" | "pending" | null;
  sheetsStatus?: "needs_review" | null;
  cursor?: string | null;
  page?: number;
};

type Row = {
  id: string;
  branchId?: string;
  formBlockId?: string;
  submittedAt: Date;
  whatsappContinuedAt: Date | null;
  /** The Form opened WhatsApp by itself; not a recorded click. */
  whatsappAutoOpened?: boolean;
  formTitle: string;
  branchName: string;
  productName: string;
  hasIdentitySummary?: boolean;
  identity?: { name: string | null; contact: string | null } | null;
  identityConfiguration?:
    "needs_setup" | "needs_publish" | "ready" | "form_removed";
  googleSheetsStatus: string | null;
  googleSheetsErrorCode?: string | null;
  googleSheetsRetryable?: boolean;
};

type Detail = {
  title: string;
  decryptable: boolean;
  values: { label: string; value: string }[];
};

function formatDate(value: Date) {
  return `${new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(value)} WIB`;
}

function queryFor(filters: Filters, override: Partial<Filters> = {}) {
  const values = { ...filters, ...override };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) query.set(key, String(value));
  }
  return query.toString() ? `?${query}` : "";
}

function googleSheetsFailureReason(errorCode: Row["googleSheetsErrorCode"]) {
  return {
    authentication: "akun layanan tidak dapat diautentikasi",
    spreadsheet_access_denied: "akses Spreadsheet ditolak",
    sheets_api_disabled: "Google Sheets API belum aktif",
    spreadsheet_not_found: "Spreadsheet tidak ditemukan",
    sheet_range_invalid: "tab atau kolom Spreadsheet tidak ditemukan",
    sheet_setup_unavailable:
      "penyiapan belum selesai atau judul kolom berubah; periksa konfigurasi Form dan tab Spreadsheet",
    rate_limited: "Google membatasi pengiriman sementara",
    provider_unavailable: "layanan Google Sheets sedang bermasalah",
    configuration: "konfigurasi perlu diperiksa",
  }[errorCode ?? ""];
}

function googleSheetsStatus(
  status: Row["googleSheetsStatus"],
  errorCode: Row["googleSheetsErrorCode"],
) {
  if (status === "delivered") return "Google Sheets terkirim";
  if (status === "failed") {
    const reason = googleSheetsFailureReason(errorCode);
    return reason ? `Google Sheets gagal: ${reason}` : "Google Sheets gagal";
  }
  if (status === "pending") return "Google Sheets menunggu";
  if (status === "delivering") return "Google Sheets sedang dikirim";
  if (status === "unknown") return "Periksa Google Sheets: status tidak pasti";
  return null;
}

const sessionExpiredMessage =
  "Sesi berakhir. Muat ulang halaman lalu masuk lagi untuk melanjutkan.";

function dateOnly(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

function timeOnly(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

/** A `YYYY-MM-DD` filter date as Indonesian readers write it. */
function filterDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function rowSelectionLabel(row: Row) {
  return `Pilih respons ${row.identity?.name ?? formatDate(row.submittedAt)}`;
}

function canRetryGoogleSheets(row: Row) {
  return (
    row.googleSheetsRetryable ??
    ["pending", "failed"].includes(row.googleSheetsStatus ?? "")
  );
}

function formIdentityBuilderHref(row: Row) {
  if (!row.branchId || !row.formBlockId) return null;
  return `/admin/branches/${row.branchId}/link-bio?form=${row.formBlockId}`;
}

function formConfigurationBuilderHref(row: Row) {
  const href = formIdentityBuilderHref(row);
  return href ? `${href}&configure=form` : null;
}

function identityActionState(row: Row) {
  if (row.identity || row.hasIdentitySummary || !formIdentityBuilderHref(row))
    return null;
  return row.identityConfiguration ?? "needs_setup";
}

function IdentityAction({
  row,
  onBackfill,
  backfilling,
  unavailable,
  className = "",
}: {
  row: Row;
  onBackfill: (row: Row) => void;
  backfilling: boolean;
  unavailable: boolean;
  className?: string;
}) {
  const state = identityActionState(row);
  const href = formIdentityBuilderHref(row);
  if (!state || !href) return null;

  if (state === "form_removed") {
    return (
      <span
        className={`inline-flex min-h-11 items-center text-xs font-semibold text-muted-foreground ${className}`}
      >
        Form sudah dihapus
      </span>
    );
  }

  if (state === "ready" && unavailable) {
    return (
      <span
        className={`inline-flex min-h-11 items-center text-xs font-semibold text-muted-foreground ${className}`}
      >
        Respons lama sudah diproses
      </span>
    );
  }

  if (state === "ready") {
    return (
      <button
        type="button"
        onClick={() => onBackfill(row)}
        disabled={backfilling}
        className={`min-h-11 whitespace-nowrap rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary disabled:opacity-50 ${className}`}
      >
        {backfilling ? "Memperbarui..." : "Tampilkan pengisi di daftar"}
      </button>
    );
  }

  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 whitespace-nowrap items-center rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
    >
      {state === "needs_publish"
        ? "Selesaikan draft lama di Builder"
        : "Atur identitas Form"}
    </Link>
  );
}

export function FormResponseTable({
  filters,
  total,
  summary,
  nextCursor,
  rows,
  branches,
  forms,
  products,
  filterError,
}: {
  filters: Filters;
  total: number;
  summary: { submitted: number; continued: number; autoOpened?: number };
  nextCursor?: string | null;
  pageCount?: number;
  rows: Row[];
  branches: { id: string; name: string }[];
  forms: { id: string; title: string }[];
  products: { id: string; productName: string; branchName: string }[];
  filterError: boolean;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [deliveryMessage, setDeliveryMessage] = useState("");
  const [backfillingFormId, setBackfillingFormId] = useState<string | null>(
    null,
  );
  const [backfillCursors, setBackfillCursors] = useState<
    Record<string, string | null | undefined>
  >({});
  const [identityMessage, setIdentityMessage] = useState("");
  const [contactQuery, setContactQuery] = useState("");
  const [contactRows, setContactRows] = useState<Row[] | null>(null);
  const [contactMessage, setContactMessage] = useState("");
  const activeDetailId = useRef<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState("");

  async function openDetail(id: string) {
    setDetail(null);
    setDetailError("");
    setLoadingId(id);
    setDetailId(id);
    activeDetailId.current = id;
    dialogRef.current?.showModal();
    try {
      const response = await fetch(`/api/admin/form-responses/${id}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        if (activeDetailId.current === id)
          setDetailError(sessionExpiredMessage);
        return;
      }
      if (!response.ok) throw new Error();
      const next = (await response.json()) as Detail;
      if (activeDetailId.current === id) setDetail(next);
    } catch {
      if (activeDetailId.current === id)
        setDetailError(
          "Respons belum dapat dimuat. Tutup dialog lalu coba lagi.",
        );
    } finally {
      if (activeDetailId.current === id) setLoadingId(null);
    }
  }

  async function retryGoogleSheets(id: string) {
    setRetryingId(id);
    setDeliveryMessage("");
    try {
      const response = await fetch(
        `/api/admin/form-responses/${id}/google-sheets/retry`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      if (response.status === 401) {
        setDeliveryMessage(sessionExpiredMessage);
        return;
      }
      const result = (await response.json().catch(() => null)) as {
        code?: unknown;
      } | null;
      if (!response.ok) {
        const reason = googleSheetsFailureReason(
          typeof result?.code === "string" ? result.code : null,
        );
        setDeliveryMessage(
          reason
            ? `Google Sheets belum dapat dikirim ulang: ${reason}.`
            : "Google Sheets belum dapat dikirim ulang. Coba lagi.",
        );
        return;
      }
      setDeliveryMessage("Google Sheets berhasil dicoba ulang.");
      router.refresh();
    } catch {
      setDeliveryMessage("Google Sheets belum dapat dikirim ulang. Coba lagi.");
    } finally {
      setRetryingId(null);
    }
  }

  function requestDeleteFromDetail() {
    if (!detailId) return;
    const id = detailId;
    dialogRef.current?.close();
    setPendingDeleteIds([id]);
  }

  async function deleteResponses() {
    if (!pendingDeleteIds) return;
    const ids = pendingDeleteIds;
    setDeleting(true);
    setDeleteMessage("");
    try {
      const response = await fetch("/api/admin/form-responses/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (response.status === 401) {
        setDeleteMessage(sessionExpiredMessage);
        return;
      }
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        deleted?: number;
      } | null;
      if (!response.ok || !result?.ok) throw new Error();
      setDeleteMessage(
        `${result.deleted ?? ids.length} respons dihapus permanen.`,
      );
      setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
      setContactRows(
        (current) => current?.filter((row) => !ids.includes(row.id)) ?? null,
      );
      router.refresh();
    } catch {
      setDeleteMessage(
        "Respons belum dihapus. Muat ulang halaman lalu coba lagi.",
      );
    } finally {
      setDeleting(false);
      setPendingDeleteIds(null);
    }
  }

  async function backfillIdentity(row: Row) {
    const { branchId, formBlockId } = row;
    if (!branchId || !formBlockId) return;
    const cursor = backfillCursors[formBlockId];
    if (cursor === null) return;
    setBackfillingFormId(formBlockId);
    setIdentityMessage("");
    try {
      const response = await fetch(
        "/api/admin/form-responses/identity-backfill",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branchId,
            formId: formBlockId,
            ...(cursor ? { cursor } : {}),
          }),
        },
      );
      if (response.status === 401) {
        setIdentityMessage(sessionExpiredMessage);
        return;
      }
      const result = (await response.json()) as {
        ok?: boolean;
        code?: string;
        updated?: number;
        skipped?: number;
        nextCursor?: string | null;
      };
      if (
        response.status === 422 &&
        result.code === "identity_not_configured"
      ) {
        setIdentityMessage(
          "Atur Nama pengisi dan Kontak pengisi pada konfigurasi Form di Builder terlebih dahulu.",
        );
        return;
      }
      if (!response.ok || !result.ok) throw new Error();
      setBackfillCursors((current) => ({
        ...current,
        [formBlockId]: result.nextCursor ?? null,
      }));
      setIdentityMessage(
        result.nextCursor
          ? `Identitas diperbarui untuk ${result.updated ?? 0} respons. Jalankan lagi untuk batch berikutnya.`
          : `Identitas diperbarui untuk ${result.updated ?? 0} respons${result.skipped ? `; ${result.skipped} respons dilewati.` : "."}`,
      );
      router.refresh();
    } catch {
      setIdentityMessage("Identitas belum dapat diperbarui. Coba lagi.");
    } finally {
      setBackfillingFormId(null);
    }
  }

  async function searchContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setContactMessage("");
    setContactRows(null);
    try {
      const response = await fetch("/api/admin/form-responses/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact: contactQuery }),
      });
      if (response.status === 401) {
        setContactMessage(sessionExpiredMessage);
        return;
      }
      const result = (await response.json()) as { ok?: boolean; rows?: Row[] };
      if (!response.ok || !result.ok || !result.rows) throw new Error();
      setContactRows(result.rows);
      setContactMessage(`${result.rows.length} respons ditemukan.`);
    } catch {
      setContactMessage("Kontak belum dapat dicari. Coba lagi.");
    }
  }

  const visibleRows = contactRows ?? rows;
  const secondaryFilterCount = [
    filters.productBranchId,
    filters.whatsappStatus,
    filters.sheetsStatus,
  ].filter(Boolean).length;
  const activeFilters = [
    filters.branchId && {
      key: "branchId",
      label: "Cabang",
      value:
        branches.find((branch) => branch.id === filters.branchId)?.name ??
        "Cabang terpilih",
    },
    filters.formId && {
      key: "formId",
      label: "Form",
      value:
        forms.find((form) => form.id === filters.formId)?.title ??
        "Form terpilih",
    },
    filters.start && {
      key: "start",
      label: "Dari",
      value: filterDate(filters.start),
    },
    filters.end && {
      key: "end",
      label: "Sampai",
      value: filterDate(filters.end),
    },
    filters.productBranchId && {
      key: "productBranchId",
      label: "CTA WhatsApp",
      value: (() => {
        const product = products.find(
          (item) => item.id === filters.productBranchId,
        );
        return product
          ? `${product.productName} — ${product.branchName}`
          : "CTA terpilih";
      })(),
    },
    filters.whatsappStatus && {
      key: "whatsappStatus",
      label: "Status WhatsApp",
      value:
        filters.whatsappStatus === "continued"
          ? "Lanjut WhatsApp diklik"
          : filters.whatsappStatus === "auto"
            ? "Dibuka otomatis"
            : "Belum dilanjutkan",
    },
    filters.sheetsStatus && {
      key: "sheetsStatus",
      label: "Google Sheets",
      value: "Perlu ditinjau",
    },
  ].filter((filter): filter is { key: string; label: string; value: string } =>
    Boolean(filter),
  );
  const hasIdentityGuidance = visibleRows.some((row) => {
    const state = identityActionState(row);
    return state === "needs_setup" || state === "needs_publish";
  });
  const hasGoogleSheetsDelivery = visibleRows.some(
    (row) => row.googleSheetsStatus !== null,
  );
  const visibleIds = visibleRows.map((row) => row.id);
  const selectedVisibleIds = selectedIds.filter((id) =>
    visibleIds.includes(id),
  );
  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    );
  }

  function selectionCheckbox(row: Row) {
    return (
      <input
        type="checkbox"
        checked={selectedIds.includes(row.id)}
        onChange={(event) => toggleSelected(row.id, event.target.checked)}
        aria-label={rowSelectionLabel(row)}
        className="size-4 shrink-0 accent-primary"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Respons Form"
        description={
          <>
            Daftar hanya menampilkan nama dan kontak yang disamarkan. Pilih{" "}
            <strong className="text-foreground">Lihat data pengisi</strong>{" "}
            untuk jawaban lengkap.
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="text-sm tabular-nums xl:text-right">
              <p className="font-semibold">{total} respons cocok</p>
              <p className="mt-1 text-muted-foreground">
                {summary.continued} dari {summary.submitted} lanjut WhatsApp
                {summary.autoOpened
                  ? ` · ${summary.autoOpened} dibuka otomatis`
                  : null}
              </p>
            </div>
            {filterError ? (
              <span className="text-sm text-muted-foreground">
                Perbaiki filter sebelum export.
              </span>
            ) : total === 0 ? (
              <span className="text-sm text-muted-foreground">
                Belum ada respons untuk diekspor.
              </span>
            ) : (
              <a
                href={`/api/admin/forms/export${queryFor(filters, { cursor: null })}`}
                className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-5 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Export CSV (maks. 1.000)
              </a>
            )}
          </div>
        }
      />
      <section
        className="rounded-2xl bg-card p-6 sm:p-8"
        aria-label="Daftar respons"
      >
        {hasIdentityGuidance && (
          <p className="mt-4 mb-5 max-w-3xl text-sm leading-6 text-muted-foreground">
            <strong className="text-foreground">
              Nama customer belum tampil di daftar.
            </strong>{" "}
            Gunakan aksi identitas Form pada respons terkait. Setelah pengaturan
            tersimpan, tampilkan pengisi untuk respons lama bila diperlukan.
          </p>
        )}
        {identityMessage && (
          <p className="mt-4 mb-5 text-sm" role="status">
            {identityMessage}
          </p>
        )}

        <form onSubmit={searchContact} className="flex flex-wrap gap-3">
          <label className="min-w-[16rem] flex-1 text-sm font-semibold">
            Cari nomor atau email pengisi
            <input
              value={contactQuery}
              onChange={(event) => setContactQuery(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
            />
          </label>
          <button
            type="submit"
            className="mt-6 min-h-11 rounded-full border border-border px-5 text-sm font-bold hover:bg-secondary"
          >
            Cari kontak
          </button>
          {contactRows && (
            <button
              type="button"
              onClick={() => {
                setContactRows(null);
                setContactMessage("");
                setContactQuery("");
              }}
              className="mt-6 min-h-11 px-3 text-sm font-semibold underline underline-offset-4"
            >
              Kembali ke daftar
            </button>
          )}
        </form>
        {contactMessage && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {contactMessage}
          </p>
        )}

        <form method="get" className="mt-6 border-t border-border pt-5">
          <CollapsibleFilters
            className=""
            summary={
              activeFilters
                .map((filter) => `${filter.label} ${filter.value}`)
                .join(" · ") || "Semua respons"
            }
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] xl:items-end">
              <FilterSelect
                name="branchId"
                label="Cabang"
                value={filters.branchId ?? ""}
                options={branches.map((branch) => ({
                  value: branch.id,
                  label: branch.name,
                }))}
                allLabel="Semua cabang"
              />
              <FilterSelect
                name="formId"
                label="Form"
                value={filters.formId ?? ""}
                options={forms.map((form) => ({
                  value: form.id,
                  label: form.title,
                }))}
                allLabel="Semua form"
              />
              <label className="block text-sm font-semibold">
                Dari tanggal
                <input
                  type="date"
                  name="start"
                  defaultValue={filters.start ?? ""}
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Sampai tanggal
                <input
                  type="date"
                  name="end"
                  defaultValue={filters.end ?? ""}
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
                />
              </label>
              <button
                type="submit"
                className="min-h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 sm:col-span-2 sm:justify-self-start xl:col-span-1"
              >
                Terapkan filter
              </button>
            </div>
            <details open={secondaryFilterCount > 0} className="group mt-4">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-1 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
                {secondaryFilterCount
                  ? `Filter lainnya (${secondaryFilterCount} aktif)`
                  : "Filter lainnya"}
              </summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
                <FilterSelect
                  name="productBranchId"
                  label="CTA WhatsApp"
                  value={filters.productBranchId ?? ""}
                  options={products.map((product) => ({
                    value: product.id,
                    label: `${product.productName} — ${product.branchName}`,
                  }))}
                  allLabel="Semua CTA"
                />
                <FilterSelect
                  name="whatsappStatus"
                  label="Status WhatsApp"
                  value={filters.whatsappStatus ?? ""}
                  options={[
                    { value: "continued", label: "Lanjut WhatsApp diklik" },
                    { value: "auto", label: "Dibuka otomatis" },
                    { value: "pending", label: "Belum dilanjutkan" },
                  ]}
                  allLabel="Semua status"
                />
                <FilterSelect
                  name="sheetsStatus"
                  label="Google Sheets"
                  value={filters.sheetsStatus ?? ""}
                  options={[{ value: "needs_review", label: "Perlu ditinjau" }]}
                  allLabel="Semua pengiriman"
                />
              </div>
            </details>
          </CollapsibleFilters>
          {activeFilters.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {activeFilters.map((filter) => (
                <Link
                  key={filter.key}
                  href={
                    queryFor(filters, { [filter.key]: null, cursor: null }) ||
                    "?"
                  }
                  aria-label={`Hapus filter ${filter.label}: ${filter.value}`}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full bg-secondary py-1 pr-2 pl-3 text-sm hover:bg-[var(--kgj-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span>
                    <span className="text-muted-foreground">
                      {filter.label}:
                    </span>{" "}
                    <span className="font-semibold">{filter.value}</span>
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="size-3.5"
                  >
                    <path d="M6 6l12 12 M18 6L6 18" />
                  </svg>
                </Link>
              ))}
              <Link
                href="/admin/form-responses"
                className="inline-flex min-h-9 items-center px-2 text-sm font-semibold underline underline-offset-4"
              >
                Reset filter
              </Link>
            </div>
          )}
        </form>
        {filterError && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Filter tidak valid. Menampilkan seluruh respons; periksa kembali
            rentang tanggal atau tautannya.
          </p>
        )}
        {deliveryMessage && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            {deliveryMessage}
          </p>
        )}
        {deleteMessage && (
          <p role="status" className="mt-4 text-sm">
            {deleteMessage}
          </p>
        )}

        {visibleRows.length ? (
          <>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="inline-flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={(event) =>
                    setSelectedIds(event.target.checked ? visibleIds : [])
                  }
                  className="size-4 accent-primary"
                />
                Pilih semua respons di halaman ini
              </label>
              {selectedVisibleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingDeleteIds(selectedVisibleIds)}
                  disabled={deleting}
                  className="min-h-11 rounded-full border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                >
                  Hapus terpilih ({selectedVisibleIds.length})
                </button>
              )}
            </div>
            <div className="mt-4 space-y-3 xl:hidden">
              {visibleRows.map((row) => (
                <article key={row.id} className="border border-border p-4">
                  <div className="mb-3 flex min-h-11 items-center">
                    {selectionCheckbox(row)}
                  </div>
                  <dl className="space-y-2 text-sm sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-3 sm:space-y-0">
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Waktu
                      </dt>
                      <dd className="mt-1 tabular-nums">
                        {new Intl.DateTimeFormat("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Jakarta",
                        }).format(row.submittedAt)}{" "}
                        WIB
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Pengisi
                      </dt>
                      <dd className="mt-1">
                        <span className="font-semibold">
                          {row.identity?.name ?? "Identitas belum ditetapkan"}
                        </span>
                        {row.identity?.contact && (
                          <span className="block text-muted-foreground">
                            {row.identity.contact}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Cabang / CTA WhatsApp
                      </dt>
                      <dd className="mt-1">
                        {row.branchName} · {row.productName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Form
                      </dt>
                      <dd className="mt-1 font-semibold">{row.formTitle}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        WhatsApp
                      </dt>
                      <dd className="mt-1 tabular-nums">
                        {row.whatsappContinuedAt
                          ? `Lanjut diklik ${formatDate(row.whatsappContinuedAt)}`
                          : row.whatsappAutoOpened
                            ? "Dibuka otomatis"
                            : "Belum dilanjutkan"}
                      </dd>
                    </div>
                    {googleSheetsStatus(
                      row.googleSheetsStatus,
                      row.googleSheetsErrorCode,
                    ) && (
                      <div>
                        <dt className="text-xs font-semibold text-muted-foreground">
                          Google Sheets
                        </dt>
                        <dd className="mt-1">
                          {googleSheetsStatus(
                            row.googleSheetsStatus,
                            row.googleSheetsErrorCode,
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openDetail(row.id)}
                      disabled={loadingId === row.id}
                      className="min-h-11 whitespace-nowrap rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-[var(--kgj-accent)] disabled:opacity-50"
                    >
                      {loadingId === row.id
                        ? "Memuat..."
                        : "Lihat data pengisi"}
                    </button>
                    <IdentityAction
                      row={row}
                      onBackfill={backfillIdentity}
                      backfilling={backfillingFormId === row.formBlockId}
                      unavailable={
                        backfillCursors[row.formBlockId ?? ""] === null
                      }
                    />
                    {canRetryGoogleSheets(row) && (
                      <button
                        type="button"
                        onClick={() => retryGoogleSheets(row.id)}
                        disabled={retryingId === row.id}
                        className="min-h-11 rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary disabled:opacity-50"
                      >
                        {retryingId === row.id
                          ? "Mengirim ulang..."
                          : "Kirim ulang Google Sheets"}
                      </button>
                    )}
                    {(row.googleSheetsErrorCode === "sheet_range_invalid" ||
                      row.googleSheetsErrorCode ===
                        "sheet_setup_unavailable") &&
                      formConfigurationBuilderHref(row) && (
                        <Link
                          href={formConfigurationBuilderHref(row)!}
                          className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary"
                        >
                          Perbaiki konfigurasi Form
                        </Link>
                      )}
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-4 hidden border border-border xl:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary text-sm font-semibold text-muted-foreground">
                  <tr>
                    <th className="w-px py-3 pl-4 pr-0">
                      <span className="sr-only">Pilih</span>
                    </th>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Pengisi</th>
                    <th className="px-4 py-3">Form & cabang</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleRows.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="w-px py-4 pl-4 pr-0">
                        <div className="flex min-h-5 items-center">
                          {selectionCheckbox(row)}
                        </div>
                      </td>
                      <td className="px-4 py-4 tabular-nums">
                        <p className="whitespace-nowrap">
                          {dateOnly(row.submittedAt)}
                        </p>
                        <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">
                          {timeOnly(row.submittedAt)} WIB
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-semibold">
                          {row.identity?.name ?? "Identitas belum ditetapkan"}
                        </p>
                        {row.identity?.contact && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.identity.contact}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium">{row.formTitle}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {row.branchName} · {row.productName}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="tabular-nums">
                          {row.whatsappContinuedAt
                            ? `Lanjut diklik ${formatDate(row.whatsappContinuedAt)}`
                            : row.whatsappAutoOpened
                              ? "Dibuka otomatis"
                              : "Belum dilanjutkan"}
                        </p>
                        {hasGoogleSheetsDelivery && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {googleSheetsStatus(
                              row.googleSheetsStatus,
                              row.googleSheetsErrorCode,
                            ) ?? "Google Sheets tidak digunakan"}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-end gap-2">
                          <button
                            type="button"
                            onClick={() => openDetail(row.id)}
                            disabled={loadingId === row.id}
                            className="min-h-11 whitespace-nowrap rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-[var(--kgj-accent)] disabled:opacity-50"
                          >
                            {loadingId === row.id
                              ? "Memuat..."
                              : "Lihat data pengisi"}
                          </button>
                          {canRetryGoogleSheets(row) && (
                            <button
                              type="button"
                              onClick={() => retryGoogleSheets(row.id)}
                              disabled={retryingId === row.id}
                              className="min-h-11 whitespace-nowrap rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary disabled:opacity-50"
                            >
                              {retryingId === row.id
                                ? "Mengirim ulang..."
                                : "Kirim ulang Sheets"}
                            </button>
                          )}
                          {(row.googleSheetsErrorCode ===
                            "sheet_range_invalid" ||
                            row.googleSheetsErrorCode ===
                              "sheet_setup_unavailable") &&
                            formConfigurationBuilderHref(row) && (
                              <Link
                                href={formConfigurationBuilderHref(row)!}
                                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border px-4 text-xs font-bold hover:bg-secondary"
                              >
                                Perbaiki konfigurasi Form
                              </Link>
                            )}
                          <IdentityAction
                            row={row}
                            onBackfill={backfillIdentity}
                            backfilling={backfillingFormId === row.formBlockId}
                            unavailable={
                              backfillCursors[row.formBlockId ?? ""] === null
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="mt-6 border-y border-border py-8">
            <h2 className="font-serif text-2xl font-bold">
              {contactRows
                ? "Tidak ada respons dengan kontak ini"
                : "Tidak ada respons yang cocok"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {contactRows
                ? "Periksa penulisan nomor atau email. Pencarian memakai kontak yang dipetakan sebagai identitas pengisi."
                : "Ubah filter atau tunggu respons baru masuk."}
            </p>
          </div>
        )}

        {!contactRows && (filters.cursor || nextCursor) && (
          <nav
            aria-label="Halaman respons form"
            className="mt-5 flex items-center justify-between gap-4 text-sm"
          >
            {filters.cursor && (
              <a
                href={queryFor(filters, { cursor: null }) || "?"}
                className="font-semibold underline underline-offset-4"
              >
                Halaman pertama
              </a>
            )}
            {nextCursor && (
              <a
                href={queryFor(filters, { cursor: nextCursor })}
                className="ml-auto font-semibold underline underline-offset-4"
              >
                Berikutnya
              </a>
            )}
          </nav>
        )}

        <dialog
          ref={dialogRef}
          aria-labelledby="response-detail-title"
          onClose={() => {
            activeDetailId.current = null;
            setDetailId(null);
            setDetail(null);
            setDetailError("");
            setLoadingId(null);
          }}
          className="kgj-admin-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border-0 bg-card p-0 text-foreground shadow-[0_24px_80px_-24px_rgba(40,33,28,0.5)] backdrop:bg-[rgba(40,33,28,0.6)]"
        >
          <div className="sticky top-0 flex items-center justify-between gap-4 border-b border-border bg-card px-6 py-4">
            <h2
              id="response-detail-title"
              className="font-serif text-2xl font-bold"
            >
              {detail?.title ?? "Respons form"}
            </h2>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="min-h-11 rounded-full bg-secondary px-4 text-sm font-bold"
            >
              Tutup
            </button>
          </div>
          <div className="px-6 py-6">
            {loadingId ? (
              <p role="status" className="text-sm text-muted-foreground">
                Memuat respons terenkripsi...
              </p>
            ) : detailError ? (
              <p role="alert" className="text-sm text-destructive">
                {detailError}
              </p>
            ) : detail?.decryptable ? (
              <dl className="space-y-4">
                {detail.values.map((value, index) => (
                  <div key={`${value.label}-${index}`}>
                    <dt className="text-sm font-semibold text-muted-foreground">
                      {value.label}
                    </dt>
                    <dd className="mt-1 break-words">{value.value || "—"}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-destructive">
                Respons tidak dapat didekripsi.
              </p>
            )}
            {!loadingId && !detailError && detail && (
              <div className="mt-8 border-t border-border pt-5">
                <button
                  type="button"
                  onClick={requestDeleteFromDetail}
                  className="min-h-11 rounded-full border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Hapus respons ini
                </button>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Untuk data uji, spam, atau permintaan hapus dari pengisi.
                </p>
              </div>
            )}
          </div>
        </dialog>
        <DestructiveConfirmDialog
          open={pendingDeleteIds !== null}
          count={pendingDeleteIds?.length ?? 0}
          pending={deleting}
          onClose={() => {
            if (!deleting) setPendingDeleteIds(null);
          }}
          onConfirm={deleteResponses}
          title={`Hapus permanen ${pendingDeleteIds?.length ?? 0} respons?`}
          description="Jawaban pengisi, status lanjut WhatsApp, dan status Google Sheets ikut terhapus dan tidak dapat dikembalikan. Baris yang sudah tersalin ke Google Sheets tetap ada; hapus manual di Spreadsheet bila perlu."
          confirmLabel={`Hapus ${pendingDeleteIds?.length ?? 0} respons`}
        />
      </section>
    </div>
  );
}

function FilterSelect({
  name,
  label,
  value,
  options,
  allLabel,
}: {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  allLabel: string;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select
        name={name}
        defaultValue={value}
        className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
