import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { compareWeeks } from "@/components/admin/week-comparison";
import { getAdminDashboard } from "@/modules/admin/dashboard";

const actionLabels: Record<string, string> = {
  create: "Dibuat",
  update: "Diperbarui",
  activate: "Diaktifkan",
  deactivate: "Dinonaktifkan",
  assign: "Ditambahkan",
  unassign: "Dilepas",
  delete: "Dihapus",
  export: "Diekspor",
  import: "Diimpor",
  retry: "Dicoba ulang",
  backfill: "Identitas diterapkan",
};

const entityLabels: Record<string, string> = {
  site_settings: "Standar & Template KGJ",
  content_sections: "Section halaman",
  campaigns: "Kampanye",
  products: "Jenis produk",
  branches: "Halaman cabang",
  branchs: "Halaman cabang",
  branch_page: "Profil halaman cabang",
  branch_page_builder: "Builder Link Bio",
  product_branches: "Tombol WhatsApp",
  links: "Tautan",
  faqs: "FAQ",
  gallery_items: "Galeri",
  branch_google_reviews: "Ulasan Google",
  branch_review_sources: "Sumber ulasan",
  branch_meta_tracking_configs: "Meta Pixel & CAPI",
  form_meta_tracking: "Meta Form",
  form_submissions: "Respons Form",
  form_submission_delivery: "Pengiriman Google Sheets",
  form_submission_identity: "Identitas respons",
  analytics_events: "Analytics",
  admin_profiles: "Profil admin",
};

const numberFormat = new Intl.NumberFormat("id-ID");
const percentFormat = new Intl.NumberFormat("id-ID", {
  style: "percent",
  maximumFractionDigits: 1,
});
const timeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  const dashboard = await getAdminDashboard();
  const { current, previous } = dashboard.week;
  const conversion = current.PageView
    ? current.Contact / current.PageView
    : null;
  const previousConversion = previous.PageView
    ? previous.Contact / previous.PageView
    : null;
  const metrics = [
    {
      label: "Link Bio dibuka",
      value: numberFormat.format(current.PageView),
      note: compareWeeks(current.PageView, previous.PageView),
    },
    {
      label: "Klik WhatsApp",
      value: numberFormat.format(current.Contact),
      note: compareWeeks(current.Contact, previous.Contact),
    },
    {
      label: "Rasio klik WhatsApp",
      value: conversion === null ? "—" : percentFormat.format(conversion),
      note:
        conversion === null
          ? "Belum ada kunjungan"
          : previousConversion === null
            ? "Belum ada kunjungan pada 7 hari sebelumnya"
            : `${percentFormat.format(previousConversion)} pada 7 hari sebelumnya`,
    },
    {
      label: "Respons Form",
      value: numberFormat.format(current.responses),
      note: compareWeeks(current.responses, previous.responses),
    },
  ];
  const attention = [
    dashboard.attention.sheetsReview > 0 && {
      href: "/admin/form-responses?sheetsStatus=needs_review",
      title: `${numberFormat.format(dashboard.attention.sheetsReview)} respons belum tersalin ke Google Sheets`,
      detail: "Respons aman di KGJ. Tinjau lalu coba kirim ulang.",
    },
    dashboard.attention.homePageMissing && {
      href: "/admin/settings",
      title: "Halaman utama (/) belum ditentukan",
      detail: "Pilih halaman cabang aktif yang tampil di alamat utama.",
    },
    dashboard.attention.inactivePages > 0 && {
      href: "/admin/link-bio",
      title: `${numberFormat.format(dashboard.attention.inactivePages)} halaman nonaktif`,
      detail: "Halaman ini tidak tampil untuk pengunjung.",
    },
  ].filter((item) => item !== false);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Selamat datang, ${dashboard.adminName}. Ringkasan Link Bio KGJ untuk 7 hari terakhir.`}
        actions={
          <Link
            href="/admin/link-bio"
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--kgj-dark)] px-5 text-sm font-bold text-[var(--primary-foreground)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
          >
            Kelola halaman Link Bio
          </Link>
        }
      />

      <section
        aria-labelledby="week-heading"
        className="rounded-2xl bg-card p-6 sm:p-7"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="week-heading" className="font-serif text-2xl font-bold">
            7 hari terakhir
          </h2>
          <p className="text-sm text-muted-foreground">
            {dashboard.week.label} · WIB ·{" "}
            <Link
              href="/admin/tracking?range=7"
              className="font-semibold text-[var(--kgj-accent)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Buka Analytics
            </Link>
          </p>
        </div>
        <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="border-l border-border pl-4">
              <dt className="text-sm font-semibold text-muted-foreground">
                {metric.label}
              </dt>
              <dd className="mt-2 font-serif text-3xl font-bold tabular-nums">
                {metric.value}
              </dd>
              <dd className="mt-1 text-sm text-muted-foreground">
                {metric.note}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)] xl:items-start">
        <div className="contents xl:order-2 xl:flex xl:flex-col xl:gap-5">
          <section
            aria-labelledby="attention-heading"
            className="order-1 rounded-2xl bg-[var(--kgj-accent-soft)] p-6 sm:p-7"
          >
            <h2
              id="attention-heading"
              className="font-serif text-2xl font-bold"
            >
              Perlu perhatian
            </h2>
            {attention.length === 0 ? (
              <p className="mt-3 leading-7 text-[var(--kgj-dark)]">
                Semua berjalan normal. Tidak ada respons tertahan atau halaman
                yang perlu dicek.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--kgj-dark)]/15">
                {attention.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="group flex items-start justify-between gap-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <span>
                        <span className="block font-semibold text-[var(--kgj-dark)] group-hover:underline group-hover:underline-offset-4">
                          {item.title}
                        </span>
                        <span className="mt-1 block text-sm text-[var(--kgj-dark)]/80">
                          {item.detail}
                        </span>
                      </span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="mt-0.5 size-5 shrink-0 text-[var(--kgj-dark)]"
                      >
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section
            aria-labelledby="recent-changes"
            className="order-3 rounded-2xl bg-card p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="recent-changes" className="font-serif text-2xl font-bold">
                Perubahan terbaru
              </h2>
              <p className="text-sm text-muted-foreground">
                Lima perubahan terakhir
              </p>
            </div>
            {dashboard.recentChanges.length === 0 ? (
              <p className="mt-4 leading-7 text-muted-foreground">
                Belum ada perubahan tercatat. Aktivitas pengelolaan akan muncul
                di sini.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border border-t border-border">
                {dashboard.recentChanges.map((change) => (
                  <li key={change.id} className="grid gap-1 py-3.5 text-sm">
                    <p className="min-w-0">
                      <span className="font-semibold">
                        {actionLabels[change.action] ?? "Perubahan"} ·{" "}
                        {entityLabels[change.entityType] ?? "Data lain"}
                      </span>
                      {change.branchId && change.branchName && (
                        <>
                          {" · "}
                          <Link
                            href={`/admin/branches/${change.branchId}/link-bio`}
                            className="font-semibold text-[var(--kgj-accent)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            {change.branchName}
                          </Link>
                        </>
                      )}
                      {change.adminName && (
                        <span className="text-muted-foreground">
                          {" "}
                          oleh {change.adminName}
                        </span>
                      )}
                    </p>
                    <time
                      dateTime={change.createdAt.toISOString()}
                      className="text-muted-foreground tabular-nums"
                    >
                      {timeFormat.format(change.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section
          aria-labelledby="pages-heading"
          className="order-2 min-w-0 rounded-2xl bg-card p-6 sm:p-7 xl:order-1"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="pages-heading" className="font-serif text-2xl font-bold">
              Halaman Link Bio
            </h2>
            <p className="text-sm text-muted-foreground">
              {numberFormat.format(dashboard.activeWhatsappButtons)} tombol
              WhatsApp aktif
            </p>
          </div>
          {dashboard.pages.length === 0 ? (
            <p className="mt-4 leading-7 text-muted-foreground">
              Belum ada halaman.{" "}
              <Link
                href="/admin/link-bio?create=1"
                className="font-semibold text-[var(--kgj-accent)] underline underline-offset-4"
              >
                Tambah halaman Link Bio
              </Link>
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {dashboard.pages.map((page) => (
                <li
                  key={page.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/branches/${page.id}/link-bio`}
                        className="font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        {page.name}
                      </Link>
                      <StatusBadge tone={page.isActive ? "active" : "muted"}>
                        {page.isActive ? "Aktif" : "Nonaktif"}
                      </StatusBadge>
                      {page.isDefault && (
                        <StatusBadge tone="accent">Halaman utama</StatusBadge>
                      )}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      /{page.slug}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    <span className="font-semibold text-foreground">
                      {numberFormat.format(page.opens)}
                    </span>{" "}
                    dibuka ·{" "}
                    <span className="font-semibold text-foreground">
                      {numberFormat.format(page.contacts)}
                    </span>{" "}
                    klik WhatsApp
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
