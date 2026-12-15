import Link from "next/link";

import { SignOutButton } from "@/components/admin/sign-out-button";

// Reached only from requireTechnicalAdmin(): the visitor is a signed-in admin
// whose role does not include technical pages.
export default function AdminDeniedPage() {
  return (
    <main className="kgj-admin flex min-h-dvh items-center justify-center px-5 py-12 text-foreground">
      <div className="w-full max-w-xl border border-border bg-card p-7 sm:p-10">
        <p className="text-xs font-semibold tracking-[0.18em] text-[var(--kgj-accent)] uppercase">
          Kotagede Jewellery / Admin CMS
        </p>
        <h1 className="mt-5 font-serif text-4xl leading-tight">
          Halaman ini khusus admin teknis
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          Akun Anda tetap aktif dan dapat mengelola Link Bio. Halaman yang Anda
          buka hanya tersedia untuk admin teknis. Hubungi admin teknis bila
          perlu perubahan di sini.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-border pt-6">
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Kembali ke Dashboard
          </Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
