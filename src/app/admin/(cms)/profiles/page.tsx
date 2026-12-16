import type { Metadata } from "next";
import { asc } from "drizzle-orm";

import { ProfileForm } from "@/components/admin/profile-form";
import { FormDialog } from "@/components/admin/form-dialog";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { getDatabase } from "@/lib/db/client";
import { adminProfiles } from "@/lib/db/schema";
import { requireTechnicalAdmin } from "@/modules/admin/access";

export const metadata: Metadata = { title: "Profil admin" };

export default async function ProfilesPage() {
  await requireTechnicalAdmin();
  const profiles = await getDatabase()
    .select({
      id: adminProfiles.id,
      email: adminProfiles.email,
      displayName: adminProfiles.displayName,
      role: adminProfiles.role,
      isActive: adminProfiles.isActive,
    })
    .from(adminProfiles)
    .orderBy(asc(adminProfiles.createdAt));

  return (
    <div>
      <PageHeader
        title="Profil admin"
        description="Kelola akun CMS internal. Menonaktifkan profil langsung menghentikan akses akun tanpa menghapus histori konten."
        actions={
          <FormDialog
            title="Buat profil admin"
            triggerLabel="Tambah profil admin"
            primary
          >
            <p className="mb-6 text-sm leading-6 text-muted-foreground">
              Tetapkan email, peran, dan kata sandi untuk akun CMS baru.
            </p>
            <ProfileForm profile={null} />
          </FormDialog>
        }
      />

      <section
        aria-labelledby="existing-profiles-heading"
        className="rounded-2xl bg-card p-6 sm:p-7"
      >
        <h2
          id="existing-profiles-heading"
          className="font-serif text-2xl font-bold"
        >
          {profiles.length} profil
        </h2>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="sr-only md:not-sr-only">
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-3 pr-4 font-semibold">
                Nama
              </th>
              <th scope="col" className="py-3 pr-4 font-semibold">
                Email
              </th>
              <th scope="col" className="py-3 pr-4 font-semibold">
                Peran
              </th>
              <th scope="col" className="py-3 pr-4 font-semibold">
                Status
              </th>
              <th scope="col" className="py-3 font-semibold">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {profiles.map((profile) => (
              <tr
                key={profile.id}
                className="grid gap-1 py-4 md:table-row md:py-0"
              >
                <th
                  scope="row"
                  className="font-semibold break-words md:py-3 md:pr-4"
                >
                  {profile.displayName || "Tanpa nama tampilan"}
                </th>
                <td className="break-all text-muted-foreground md:py-3 md:pr-4">
                  {profile.email}
                </td>
                <td className="md:py-3 md:pr-4">
                  {profile.role === "technical_admin"
                    ? "Admin teknis"
                    : "Admin"}
                </td>
                <td className="md:py-3 md:pr-4">
                  <StatusBadge tone={profile.isActive ? "active" : "muted"}>
                    {profile.isActive ? "Aktif" : "Nonaktif"}
                  </StatusBadge>
                </td>
                <td className="pt-2 md:py-3 md:text-right">
                  <FormDialog
                    title={`Edit ${profile.displayName || "profil admin"}`}
                    triggerLabel="Edit profil"
                  >
                    <ProfileForm profile={profile} />
                  </FormDialog>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
