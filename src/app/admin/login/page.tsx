import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/login-form";
import { getAdminAccess } from "@/modules/admin/access";

export const metadata: Metadata = { title: "Masuk" };

export default async function AdminLoginPage() {
  const access = await getAdminAccess();
  if (access.status === "authorized") redirect("/admin");

  return (
    <main className="kgj-admin grid min-h-dvh grid-rows-[auto_1fr] text-foreground lg:grid-cols-2 lg:grid-rows-none">
      <section className="flex flex-col justify-between border-b border-border bg-secondary px-6 py-8 sm:px-10 lg:border-r lg:border-b-0 lg:px-16 lg:py-12">
        <p className="font-serif text-xl font-bold">
          Kotagede Jewellery{" "}
          <span className="font-sans text-sm font-semibold text-muted-foreground">
            CMS Link Bio
          </span>
        </p>
        <div className="hidden max-w-lg py-12 lg:block">
          <p className="font-serif text-5xl leading-tight font-bold tracking-[-0.02em] text-balance">
            Kelola cerita, produk, dan tujuan konsultasi dalam satu tempat.
          </p>
        </div>
        <p className="hidden text-sm text-muted-foreground lg:block">
          Akses khusus tim pengelola KGJ.
        </p>
      </section>
      <section className="flex items-center justify-center px-5 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-md">
          <h1 className="font-serif text-4xl leading-tight font-bold tracking-[-0.02em] sm:text-5xl">
            Selamat datang kembali.
          </h1>
          <p className="mt-4 leading-7 text-muted-foreground">
            Masuk menggunakan akun admin yang telah disiapkan oleh pengelola.
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
