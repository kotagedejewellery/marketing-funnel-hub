import type { Metadata } from "next";
import Link from "next/link";

import { SignOutButton } from "@/components/admin/sign-out-button";

// Reached only from requireTechnicalAdmin(): the visitor is a signed-in admin
// whose role does not include technical pages.
export const metadata: Metadata = { title: "Akses ditolak" };

export default function AdminDeniedPage() {
  return (
    <main className="kgj-admin flex min-h-dvh items-center justify-center px-5 py-12 text-foreground">
      <div className="w-full max-w-xl">
        <p className="mb-5 font-serif text-lg font-bold">
          Kotagede Jewellery{" "}
          <span className="font-sans text-sm font-semibold text-muted-foreground">
            CMS Link Bio
          </span>
        </p>
        <div className="rounded-2xl bg-card p-7 sm:p-10">
          <h1 className="font-serif text-4xl leading-tight font-bold tracking-[-0.02em] text-balance">
            Halaman ini khusus admin teknis
          </h1>
          <p className="mt-4 leading-7 text-muted-foreground">
            Akun Anda tetap aktif dan dapat mengelola Link Bio. Halaman yang
            Anda buka hanya tersedia untuk admin teknis. Hubungi admin teknis
            bila perlu perubahan di sini.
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
      </div>
    </main>
  );
}
