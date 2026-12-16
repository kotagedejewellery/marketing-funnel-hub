import type { Metadata } from "next";
import { count, eq } from "drizzle-orm";

import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { getDatabase } from "@/lib/db/client";
import { branches, branchMetaTrackingConfigs, events } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env/server";
import { requireTechnicalAdmin } from "@/modules/admin/access";

const capiCategories = [
  { codes: ["authorization"], meaning: "Periksa token dan akses Meta." },
  {
    codes: ["rate_limit"],
    meaning: "Batas permintaan Meta tercapai; coba lagi nanti.",
  },
  {
    codes: ["service", "network"],
    meaning: "Gangguan layanan Meta atau jaringan.",
  },
  {
    codes: ["rejected"],
    meaning: "Meta menolak event; periksa pengaturan event.",
  },
  {
    codes: ["configuration", "not_configured"],
    meaning: "Periksa konfigurasi Meta pada blok Form.",
  },
  {
    codes: ["missing_context"],
    meaning: "Data pencocokan pengunjung tidak tersedia.",
  },
];

export const metadata: Metadata = { title: "Diagnostik" };

export default async function DiagnosticsPage() {
  await requireTechnicalAdmin();
  const db = getDatabase();
  const [[result], metaModes] = await Promise.all([
    db.select({ value: count() }).from(events),
    db
      .select({ mode: branchMetaTrackingConfigs.mode, value: count() })
      .from(branches)
      .leftJoin(
        branchMetaTrackingConfigs,
        eq(branchMetaTrackingConfigs.branchId, branches.id),
      )
      .where(eq(branches.isActive, true))
      .groupBy(branchMetaTrackingConfigs.mode),
  ]);
  const branchesInMode = (mode: "inherit" | "custom" | "disabled") =>
    metaModes
      .filter((row) => (row.mode ?? "inherit") === mode)
      .reduce((total, row) => total + row.value, 0);
  const trackingActive =
    serverEnv.NEXT_PUBLIC_APP_ENV === "local" ||
    serverEnv.TRACKING_ENABLED === "true";
  const metaActive =
    serverEnv.NEXT_PUBLIC_APP_ENV === "production" &&
    serverEnv.TRACKING_ENABLED === "true";
  const rows: {
    label: string;
    value: string;
    status?: { tone: "active" | "muted" | "accent"; label: string };
  }[] = [
    {
      label: "Environment",
      value: serverEnv.NEXT_PUBLIC_APP_ENV,
      status: { tone: "accent", label: serverEnv.NEXT_PUBLIC_APP_ENV },
    },
    {
      label: "Tracking internal",
      value: trackingActive
        ? "Event Link Bio dicatat di database KGJ."
        : "Event Link Bio tidak dicatat.",
      status: trackingActive
        ? { tone: "active", label: "Aktif" }
        : { tone: "muted", label: "Nonaktif" },
    },
    {
      label: "Event internal",
      value: `${(result?.value ?? 0).toLocaleString("id-ID")} event tersimpan`,
    },
    {
      label: "Meta",
      value: metaActive
        ? "Jalur kode aktif; verifikasi penyedia masih diperlukan."
        : "Tidak dikirim dari lokal.",
      status: metaActive
        ? { tone: "active", label: "Aktif" }
        : { tone: "muted", label: "Tidak dikirim" },
    },
    {
      label: "Meta per halaman aktif",
      value: `Ikuti global: ${branchesInMode("inherit")} · Khusus cabang: ${branchesInMode("custom")} · Nonaktif: ${branchesInMode("disabled")}`,
    },
  ];
  return (
    <div>
      <PageHeader
        title="Diagnostik"
        description="Ringkasan konfigurasi aplikasi tanpa menampilkan token atau kredensial. Status pengiriman penyedia tetap perlu diverifikasi di Meta Events Manager."
      />
      <section
        aria-labelledby="config-heading"
        className="rounded-2xl bg-card p-6 sm:p-7"
      >
        <h2 id="config-heading" className="font-serif text-2xl font-bold">
          Konfigurasi
        </h2>
        <dl className="mt-4 divide-y divide-border border-t border-border">
          {rows.map((row) => (
            <div
              key={row.label}
              className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr] sm:items-center"
            >
              <dt className="font-semibold">{row.label}</dt>
              <dd className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                {row.status && (
                  <StatusBadge tone={row.status.tone}>
                    {row.status.label}
                  </StatusBadge>
                )}
                {row.label !== "Environment" && <span>{row.value}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        aria-labelledby="capi-form-heading"
        className="mt-5 rounded-2xl bg-card p-6 sm:p-7"
      >
        <h2 id="capi-form-heading" className="font-serif text-2xl font-bold">
          Pengiriman Meta CAPI Form
        </h2>
        <p className="mt-3 max-w-[65ch] leading-7 text-muted-foreground">
          Kegagalan dicatat di log server sebagai “Meta CAPI form delivery
          failed” beserta ID Form dan kategori, tanpa jawaban atau kredensial.
          Halaman ini tidak menampilkan riwayat pengiriman; periksa log server
          dan Meta Events Manager untuk memastikan hasilnya.
        </p>
        <h3 className="mt-6 text-sm font-semibold">Arti kategori di log</h3>
        <dl className="mt-2 divide-y divide-border border-y border-border text-sm">
          {capiCategories.map((category) => (
            <div
              key={category.codes.join()}
              className="grid gap-1 py-3 sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-4"
            >
              <dt className="flex flex-wrap gap-1.5">
                {category.codes.map((code) => (
                  <code
                    key={code}
                    className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs"
                  >
                    {code}
                  </code>
                ))}
              </dt>
              <dd className="text-muted-foreground">{category.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
