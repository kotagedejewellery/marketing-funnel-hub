import { count, eq } from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import { branches, branchMetaTrackingConfigs, events } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env/server";
import { requireTechnicalAdmin } from "@/modules/admin/access";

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
  const rows = [
    ["Environment", serverEnv.NEXT_PUBLIC_APP_ENV],
    [
      "Tracking internal",
      serverEnv.NEXT_PUBLIC_APP_ENV === "local" ||
      serverEnv.TRACKING_ENABLED === "true"
        ? "Aktif"
        : "Nonaktif",
    ],
    ["Event internal", String(result?.value ?? 0)],
    [
      "Meta",
      serverEnv.NEXT_PUBLIC_APP_ENV === "production" &&
      serverEnv.TRACKING_ENABLED === "true"
        ? "Jalur kode aktif; verifikasi penyedia masih diperlukan"
        : "Tidak dikirim dari lokal",
    ],
    [
      "Meta per halaman aktif",
      `Ikuti global: ${branchesInMode("inherit")} · Khusus cabang: ${branchesInMode("custom")} · Nonaktif: ${branchesInMode("disabled")}`,
    ],
  ];
  return (
    <div>
      <h1 className="font-serif text-4xl sm:text-5xl">Diagnostik</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Ringkasan konfigurasi aplikasi tanpa menampilkan token atau kredensial.
        Status pengiriman penyedia tetap perlu diverifikasi di Meta Events
        Manager.
      </p>
      <dl className="mt-8 divide-y divide-border border-y border-border">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium">{label}</dt>
            <dd className="text-muted-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-8 max-w-2xl">
        <h2 className="text-xl font-semibold">Pengiriman Meta CAPI Form</h2>
        <p className="mt-3 text-muted-foreground">
          Kegagalan dicatat di log server sebagai “Meta CAPI form delivery
          failed” beserta ID Form dan kategori, tanpa jawaban atau kredensial.
          Halaman ini tidak menampilkan riwayat pengiriman; periksa log server
          dan Meta Events Manager untuk memastikan hasilnya.
        </p>
        <p className="mt-3 text-muted-foreground">
          Kategori authorization: periksa token dan akses; rate_limit: batas
          Meta; service atau network: gangguan layanan atau jaringan; rejected:
          periksa pengaturan event; configuration atau not_configured: periksa
          konfigurasi Meta Form; missing_context: data pencocokan tidak
          tersedia.
        </p>
      </section>
    </div>
  );
}
