"use client";

import { useActionState } from "react";

import { FormFeedback } from "@/components/admin/admin-toast";
import { saveBranchPage } from "@/modules/admin/branches/page-actions";

const inputClass =
  "mt-2 min-h-11 w-full border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2";

export function BranchPageForm({
  branch,
}: {
  branch: {
    id: string;
    profileName: string | null;
    headline: string | null;
    introduction: string | null;
    showProfileName: boolean | null;
    showHeadline: boolean | null;
    showIntroduction: boolean | null;
  };
}) {
  const [state, action, pending] = useActionState(saveBranchPage, {
    message: "",
    errors: {},
    ok: false,
  });

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="branchId" value={branch.id} />
      <p className="text-sm text-muted-foreground">
        Profil ini milik halaman cabang. Pilih sembunyikan untuk tidak
        menampilkan elemen tersebut pada halaman publik.
      </p>
      <fieldset className="space-y-6">
        <legend className="font-serif text-xl">Tampilan publik</legend>
        <div>
          <label htmlFor="branchProfileName" className="font-medium">
            Nama tampilan Link Bio (opsional)
          </label>
          <input
            id="branchProfileName"
            name="profileName"
            defaultValue={branch.profileName ?? ""}
            maxLength={160}
            className={inputClass}
          />
          <p className="mt-2 text-sm text-muted-foreground">
            Kosongkan untuk memakai nama cabang.
          </p>
          <FieldError message={state.errors.profileName} />
          <VisibilitySelect
            id="branchProfileNameVisibility"
            name="profileNameVisibility"
            label="Tampilkan nama Link Bio"
            value={branch.showProfileName}
          />
        </div>
        <div>
          <label htmlFor="branchHeadline" className="font-medium">
            Judul profil
          </label>
          <input
            id="branchHeadline"
            name="headline"
            defaultValue={branch.headline ?? ""}
            maxLength={160}
            className={inputClass}
          />
          <FieldError message={state.errors.headline} />
          <VisibilitySelect
            id="branchHeadlineVisibility"
            name="headlineVisibility"
            label="Tampilkan judul profil"
            value={branch.showHeadline}
          />
        </div>
        <div>
          <label htmlFor="branchIntroduction" className="font-medium">
            Deskripsi singkat
          </label>
          <textarea
            id="branchIntroduction"
            name="introduction"
            defaultValue={branch.introduction ?? ""}
            maxLength={1000}
            rows={4}
            className={inputClass}
          />
          <FieldError message={state.errors.introduction} />
          <VisibilitySelect
            id="branchIntroductionVisibility"
            name="introductionVisibility"
            label="Tampilkan deskripsi singkat"
            value={branch.showIntroduction}
          />
        </div>
      </fieldset>
      <FormFeedback state={state} pending={pending} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="min-h-11 rounded-full bg-primary px-5 font-medium text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      >
        {pending ? "Menyimpan..." : "Simpan profil cabang"}
      </button>
    </form>
  );
}

function VisibilitySelect({
  id,
  label,
  name,
  value,
}: {
  id: string;
  label: string;
  name: string;
  value: boolean | null;
}) {
  return (
    <label htmlFor={id} className="mt-4 block text-sm font-medium">
      {label}
      <select
        id={id}
        name={name}
        defaultValue={value === false ? "hide" : "show"}
        className={inputClass}
      >
        <option value="show">Tampilkan</option>
        <option value="hide">Sembunyikan</option>
      </select>
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {message}
    </p>
  ) : null;
}
