import Link from "next/link";

import { BranchForm } from "@/components/admin/branch-form";
import { BranchDeleteControl } from "@/components/admin/branch-delete-control";
import { BranchPublicUrl } from "@/components/admin/branch-public-url";
import { FormDialog } from "@/components/admin/form-dialog";
import { PageOrderControls } from "@/components/admin/page-order-controls";
import { serverEnv } from "@/lib/env/server";
import { getAllBranches } from "@/modules/admin/branches/data";

export default async function LinkBioPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const { create } = await searchParams;
  const branches = await getAllBranches();

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl">Halaman Link Bio</h1>
          <p className="mt-3 text-muted-foreground">
            Satu Link Bio untuk setiap cabang. Pilih cabang untuk mengatur
            konten dan melihat pratinjaunya. Naik/Turun hanya mengatur urutan
            daftar ini di CMS.
          </p>
        </div>
        <FormDialog
          key={create === "1" ? "create-open" : "create-closed"}
          title="Tambah Halaman Link Bio"
          triggerLabel="Tambah Halaman Link Bio"
          primary
          initiallyOpen={create === "1"}
        >
          <BranchForm branch={null} />
        </FormDialog>
      </div>
      <ul className="mt-8 grid gap-4 xl:grid-cols-2">
        {branches.map((branch, index) => (
          <li key={branch.id} className="rounded-2xl bg-card p-6 sm:p-8">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted-foreground">
              Halaman cabang · {branch.isActive ? "Aktif" : "Nonaktif"}
              {branch.isDefault && (
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-foreground">
                  Halaman utama (/)
                </span>
              )}
            </p>
            <h2 className="mt-2 font-serif text-2xl">{branch.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Konten halaman dan WhatsApp khusus cabang ini.
            </p>
            <BranchPublicUrl
              url={new URL(
                `/${branch.slug}`,
                serverEnv.NEXT_PUBLIC_SITE_URL,
              ).toString()}
              isActive={branch.isActive}
            />
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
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
                  Pratinjau
                </Link>
                <BranchDeleteControl
                  branchId={branch.id}
                  slug={branch.slug}
                  isActive={branch.isActive}
                  blockedReason={branch.deletionBlockReason}
                  canDeactivate={branch.canDeactivate}
                />
              </div>
              <PageOrderControls
                kind="branch"
                id={branch.id}
                index={index}
                count={branches.length}
              />
            </div>
          </li>
        ))}
      </ul>
      {branches.length === 0 && (
        <p className="mt-5 text-sm text-muted-foreground">
          Belum ada Halaman Link Bio. Tambahkan halaman untuk membuat cabang,
          URL publik, dan kontennya.
        </p>
      )}
    </div>
  );
}
