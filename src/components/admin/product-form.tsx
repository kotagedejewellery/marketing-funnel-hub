"use client";

import { useActionState, useRef, useState } from "react";

import { FormFeedback } from "@/components/admin/admin-toast";
import { DestructiveConfirmDialog } from "@/components/admin/destructive-confirm-dialog";
import { saveProduct } from "@/modules/admin/products/actions";

type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  liveBranchCount: number;
};

const inputClass =
  "mt-2 min-h-11 w-full border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2";

export function ProductForm({ product }: { product: Product }) {
  const [state, action, pending] = useActionState(saveProduct, {
    message: "",
    errors: {},
    ok: false,
  });
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedDeactivation = useRef(false);
  const [confirmDeactivation, setConfirmDeactivation] = useState(false);

  return (
    <form
      ref={formRef}
      action={action}
      className="space-y-6"
      onSubmit={(event) => {
        const deactivates =
          product.isActive &&
          !new FormData(event.currentTarget).has("isActive");
        if (
          deactivates &&
          product.liveBranchCount > 0 &&
          !confirmedDeactivation.current
        ) {
          event.preventDefault();
          setConfirmDeactivation(true);
          return;
        }
        confirmedDeactivation.current = false;
        setConfirmDeactivation(false);
      }}
    >
      <input type="hidden" name="id" value={product.id} />
      <input type="hidden" name="sortOrder" value={product.sortOrder} />
      <div>
        <label htmlFor="name" className="font-medium">
          Nama produk / kebutuhan
        </label>
        <input
          id="name"
          name="name"
          defaultValue={product.name}
          className={inputClass}
          required
          maxLength={120}
        />
        <FieldError message={state.errors.name} />
      </div>
      <div>
        <label htmlFor="slug" className="font-medium">
          Slug tracking
        </label>
        <input
          id="slug"
          name="slug"
          defaultValue={product.slug}
          className={inputClass}
          required
          maxLength={120}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          placeholder="wedding-ring"
        />
        <p className="mt-2 text-sm text-muted-foreground">
          Slug dikirim sebagai kategori konten ke Meta. Mengubahnya memutus
          kesinambungan laporan Meta dan Analytics untuk semua cabang.
        </p>
        <FieldError message={state.errors.slug} />
      </div>
      <div>
        <label htmlFor="description" className="font-medium">
          Deskripsi publik
        </label>
        <textarea
          id="description"
          name="description"
          defaultValue={product.description ?? ""}
          className={inputClass}
          rows={4}
          maxLength={2000}
        />
        <FieldError message={state.errors.description} />
      </div>
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={product.isActive}
          className="size-5 accent-primary"
        />
        Aktif
      </label>
      <p className="text-sm leading-6 text-muted-foreground">
        Ini adalah jenis produk bersama. Perubahan nama atau deskripsi berlaku
        pada semua Link Bio yang masih memakai nilai bawaan. Menonaktifkannya
        akan menyembunyikan tombol tersebut dari seluruh cabang.
      </p>
      <DestructiveConfirmDialog
        open={confirmDeactivation}
        count={product.liveBranchCount}
        pending={pending}
        title={`Nonaktifkan ${product.name} di ${product.liveBranchCount} cabang?`}
        description="Tombol WhatsApp untuk jenis produk ini akan hilang dari semua Link Bio yang memakainya. Pengaturan tiap cabang tetap tersimpan."
        confirmLabel="Nonaktifkan produk"
        pendingLabel="Menyimpan..."
        onClose={() => setConfirmDeactivation(false)}
        onConfirm={() => {
          confirmedDeactivation.current = true;
          formRef.current?.requestSubmit();
        }}
      />
      <FormFeedback state={state} pending={pending} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="min-h-11 rounded-full bg-primary px-5 font-medium text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      >
        {pending ? "Menyimpan..." : "Simpan jenis produk"}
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
