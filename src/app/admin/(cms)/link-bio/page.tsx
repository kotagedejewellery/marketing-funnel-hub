import type { Metadata } from "next";
import Link from "next/link";

import {
  BranchDeleteControl,
  BranchReactivateButton,
} from "@/components/admin/branch-delete-control";
import { BranchForm } from "@/components/admin/branch-form";
import { BranchPublicUrl } from "@/components/admin/branch-public-url";
import { FormDialog } from "@/components/admin/form-dialog";
import { PageHeader } from "@/components/admin/page-header";
import { PageOrderControls } from "@/components/admin/page-order-controls";
import { RowActionsMenu } from "@/components/admin/row-actions-menu";
import { StatusBadge } from "@/components/admin/status-badge";
import { serverEnv } from "@/lib/env/server";
import { getAllBranches } from "@/modules/admin/branches/data";

/** Search appears once the list is longer than a screen of rows. */
const searchThreshold = 6;

export const metadata: Metadata = { title: "Halaman Link Bio" };

export default async function LinkBioPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string; q?: string }>;
}) {
  const { create, q } = await searchParams;
  const branches = await getAllBranches();
  const query = (typeof q === "string" ? q : "").trim();
  const needle = query.toLocaleLowerCase("id-ID");
  const visible = needle
    ? branches.filter((branch) =>
        `${branch.name} ${branch.slug}`
          .toLocaleLowerCase("id-ID")
          .includes(needle),
      )
    : branches;
  const activeCount = branches.filter((branch) => branch.isActive).length;

  return (
    <div>
      <PageHeader
        title="Halaman Link Bio"
        description="Satu halaman untuk setiap cabang. Pilih Kelola halaman untuk menyusun konten, galeri, dan tombol WhatsApp-nya."
        actions={
          <FormDialog
            key={create === "1" ? "create-open" : "create-closed"}
            title="Tambah Halaman Link Bio"
            triggerLabel="Tambah Halaman Link Bio"
            primary
            initiallyOpen={create === "1"}
          >
            <BranchForm branch={null} />
          </FormDialog>
        }
      />

      {branches.length === 0 ? (
        <section className="rounded-2xl bg-card p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-bold">
            Belum ada Halaman Link Bio
          </h2>
          <p className="mt-2 max-w-[65ch] leading-7 text-muted-foreground">
            Tambahkan halaman untuk membuat cabang, URL publik, dan kontennya.
          </p>
        </section>
      ) : (
        <section aria-labelledby="pages-heading">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <h2 id="pages-heading" className="font-semibold">
              {branches.length} halaman · {activeCount} aktif
            </h2>
            {branches.length > searchThreshold && (
              <form method="get" role="search" className="flex gap-2">
                <label className="sr-only" htmlFor="page-search">
                  Cari halaman
                </label>
                <input
                  id="page-search"
                  name="q"
                  defaultValue={query}
                  placeholder="Cari nama atau URL"
                  className="min-h-11 w-56 rounded-full border border-border bg-card px-4 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Cari
                </button>
              </form>
            )}
          </div>

          {visible.length === 0 ? (
            <p className="rounded-2xl bg-card p-6 text-muted-foreground">
              Tidak ada halaman yang cocok dengan “{query}”.{" "}
              <Link
                href="/admin/link-bio"
                className="font-semibold text-foreground underline underline-offset-4"
              >
                Tampilkan semua
              </Link>
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-2xl bg-card">
              {visible.map((branch) => (
                <li
                  key={branch.id}
                  className="grid gap-x-6 gap-y-3 px-5 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
                >
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/branches/${branch.id}/link-bio`}
                        className="font-serif text-xl font-bold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        {branch.name}
                      </Link>
                      <StatusBadge tone={branch.isActive ? "active" : "muted"}>
                        {branch.isActive ? "Aktif" : "Nonaktif"}
                      </StatusBadge>
                      {branch.isDefault && (
                        <StatusBadge tone="accent">
                          Halaman utama (/)
                        </StatusBadge>
                      )}
                    </h3>
                    <BranchPublicUrl
                      url={new URL(
                        `/${branch.slug}`,
                        serverEnv.NEXT_PUBLIC_SITE_URL,
                      ).toString()}
                      isActive={branch.isActive}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Link
                      href={`/admin/branches/${branch.id}/link-bio`}
                      className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      Kelola halaman
                    </Link>
                    <Link
                      href={`/admin/preview/link-bio/${branch.id}`}
                      target="_blank"
                      className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                    >
                      Pratinjau<span className="sr-only"> (tab baru)</span>
                    </Link>
                    {!branch.isActive && (
                      <BranchReactivateButton branchId={branch.id} />
                    )}
                    <RowActionsMenu label={`Aksi lain untuk ${branch.name}`}>
                      {!needle && (
                        <div className="mb-4 border-b border-border pb-4">
                          <p className="text-sm font-semibold">
                            Urutan di daftar CMS
                          </p>
                          <p className="mt-0.5 mb-2 text-xs text-muted-foreground">
                            Tidak mengubah halaman publik.
                          </p>
                          <PageOrderControls
                            kind="branch"
                            id={branch.id}
                            index={branches.indexOf(branch)}
                            count={branches.length}
                          />
                        </div>
                      )}
                      <BranchDeleteControl
                        branchId={branch.id}
                        slug={branch.slug}
                        blockedReason={branch.deletionBlockReason}
                        canDeactivate={branch.canDeactivate}
                      />
                    </RowActionsMenu>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
