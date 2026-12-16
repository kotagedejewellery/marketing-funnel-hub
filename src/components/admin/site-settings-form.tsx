"use client";

import { useActionState } from "react";

import { FormFeedback } from "@/components/admin/admin-toast";
import { saveSiteSettings } from "@/modules/admin/content/actions";

type Settings = {
  defaultLinkBioBranchId: string | null;
  siteName: string;
  showProfileName: boolean;
  headline: string | null;
  showHeadline: boolean;
  introduction: string | null;
  showIntroduction: boolean;
  privacyUrl: string | null;
  defaultWhatsappMessage: string;
  defaultCtaLabel: string;
};

type ActiveBranch = { id: string; name: string; slug: string };

const inputClass =
  "mt-2 min-h-12 w-full rounded-sm border border-border bg-background px-4 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kgj-accent)]";

export function SiteSettingsForm({
  scope,
  settings,
  activeBranches,
}: {
  /** live: every Link Bio at once. template: copied to new pages only. */
  scope: "live" | "template";
  settings: Settings;
  activeBranches: ActiveBranch[];
}) {
  const [state, action, pending] = useActionState(saveSiteSettings, {
    message: "",
    errors: {},
    ok: false,
  });

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="scope" value={scope} />
      {scope === "template" ? (
        <>
          <p className="text-sm leading-6 text-muted-foreground">
            Disalin satu kali saat cabang dibuat. Halaman cabang yang sudah ada
            tidak berubah.
          </p>
          <div className="mt-7 grid gap-6 lg:grid-cols-2">
            <div>
              <label htmlFor="siteName" className="font-medium">
                Nama merek
              </label>
              <input
                id="siteName"
                name="siteName"
                defaultValue={settings.siteName}
                className={inputClass}
                required
                maxLength={120}
              />
              <FieldError message={state.errors.siteName} />
            </div>
            <div>
              <label htmlFor="headline" className="font-medium">
                Headline standar
              </label>
              <input
                id="headline"
                name="headline"
                defaultValue={settings.headline ?? ""}
                className={inputClass}
                maxLength={160}
              />
              <FieldError message={state.errors.headline} />
            </div>
          </div>
          <fieldset className="mt-6 space-y-3 border-t border-border pt-6">
            <legend className="font-serif text-xl">
              Tampilan profil standar
            </legend>
            <p className="text-sm leading-6 text-muted-foreground">
              Disalin ke cabang baru; setelah itu setiap cabang mengatur tampil
              atau sembunyi sendiri.
            </p>
            <ProfileVisibilityCheckbox
              id="showProfileName"
              name="showProfileName"
              label="Tampilkan nama Link Bio"
              defaultChecked={settings.showProfileName}
            />
            <ProfileVisibilityCheckbox
              id="showHeadline"
              name="showHeadline"
              label="Tampilkan judul profil"
              defaultChecked={settings.showHeadline}
            />
            <ProfileVisibilityCheckbox
              id="showIntroduction"
              name="showIntroduction"
              label="Tampilkan deskripsi singkat"
              defaultChecked={settings.showIntroduction}
            />
          </fieldset>
          <div className="mt-6 space-y-6">
            <div>
              <label htmlFor="introduction" className="font-medium">
                Deskripsi standar
              </label>
              <textarea
                id="introduction"
                name="introduction"
                defaultValue={settings.introduction ?? ""}
                className={inputClass}
                rows={4}
                maxLength={1000}
              />
              <FieldError message={state.errors.introduction} />
            </div>
          </div>
          <div className="mt-8 border-t border-border pt-8">
            <h3 className="font-serif text-2xl font-bold">Standar WhatsApp</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Label CTA disalin ke cabang baru. Pesan standar dipakai setiap
              kali tombol WhatsApp baru dibuat, termasuk di cabang yang sudah
              ada; tombol yang sudah ada tidak berubah.
            </p>
          </div>
          <div className="mt-6 space-y-6">
            <div>
              <label htmlFor="defaultWhatsappMessage" className="font-medium">
                Pesan WhatsApp standar
              </label>
              <textarea
                id="defaultWhatsappMessage"
                name="defaultWhatsappMessage"
                defaultValue={settings.defaultWhatsappMessage}
                className={inputClass}
                rows={3}
                maxLength={500}
                required
              />
              <p className="mt-2 text-sm text-muted-foreground">
                Variabel: {"{product}"} dan {"{branch}"}.
              </p>
              <FieldError message={state.errors.defaultWhatsappMessage} />
            </div>
            <div>
              <label htmlFor="defaultCtaLabel" className="font-medium">
                Label CTA standar
              </label>
              <input
                id="defaultCtaLabel"
                name="defaultCtaLabel"
                defaultValue={settings.defaultCtaLabel}
                className={inputClass}
                maxLength={80}
                required
              />
              <FieldError message={state.errors.defaultCtaLabel} />
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm leading-6 text-muted-foreground">
            Perubahan langsung tampil di semua Link Bio, termasuk yang sudah
            ada.
          </p>
          <div className="mt-6 space-y-6">
            <div>
              <label htmlFor="defaultLinkBioBranchId" className="font-medium">
                Halaman utama Link Bio
              </label>
              <select
                id="defaultLinkBioBranchId"
                name="defaultLinkBioBranchId"
                defaultValue={settings.defaultLinkBioBranchId ?? ""}
                className={inputClass}
              >
                <option value="">Belum ditentukan</option>
                {activeBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} (/{branch.slug})
                  </option>
                ))}
              </select>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Alamat utama Link Bio (/) menampilkan halaman cabang ini.
                Kontennya tetap dikelola pada halaman cabang tersebut.
              </p>
              <FieldError message={state.errors.defaultLinkBioBranchId} />
            </div>
            <div>
              <label htmlFor="privacyUrl" className="font-medium">
                URL kebijakan privasi KGJ
              </label>
              <input
                id="privacyUrl"
                name="privacyUrl"
                type="url"
                defaultValue={settings.privacyUrl ?? ""}
                className={inputClass}
                maxLength={2048}
                placeholder="https://..."
              />
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Tampil di footer semua Link Bio dan pengingat Form.
              </p>
              <FieldError message={state.errors.privacyUrl} />
            </div>
          </div>
        </>
      )}
      <FormFeedback state={state} pending={pending} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="mt-6 min-h-12 cursor-pointer rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:bg-[var(--kgj-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-50"
      >
        {pending
          ? "Menyimpan..."
          : scope === "live"
            ? "Simpan pengaturan semua halaman"
            : "Simpan template"}
      </button>
    </form>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function ProfileVisibilityCheckbox({
  id,
  name,
  label,
  defaultChecked,
}: {
  id: string;
  name: string;
  label: string;
  defaultChecked: boolean;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3">
      <input
        id={id}
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
        className="size-5 accent-primary"
      />
      <span className="font-medium">{label}</span>
    </label>
  );
}
