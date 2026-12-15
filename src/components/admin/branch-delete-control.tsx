"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { FormFeedback } from "@/components/admin/admin-toast";
import { DestructiveConfirmDialog } from "@/components/admin/destructive-confirm-dialog";
import {
  activateBranch,
  deactivateBranch,
  deleteBranch,
} from "@/modules/admin/branches/actions";

/** Puts an inactive page back online; shown directly in its list row. */
export function BranchReactivateButton({ branchId }: { branchId: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(activateBranch, {
    message: "",
    errors: {},
  });

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [router, state.ok]);

  return (
    <form action={action}>
      <input type="hidden" name="id" value={branchId} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-50"
      >
        {pending ? "Mengaktifkan..." : "Aktifkan kembali"}
      </button>
      <FormFeedback state={state} pending={pending} />
    </form>
  );
}

/** Deactivates a live page or permanently deletes an unused test page. */
export function BranchDeleteControl({
  branchId,
  slug,
  blockedReason,
  canDeactivate,
}: {
  branchId: string;
  slug: string;
  blockedReason: string | null;
  canDeactivate: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const deactivateFormRef = useRef<HTMLFormElement>(null);
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [state, action, pending] = useActionState(deleteBranch, {
    message: "",
    errors: {},
  });
  const [deactivateState, deactivateAction, deactivating] = useActionState(
    deactivateBranch,
    { message: "", errors: {} },
  );

  useEffect(() => {
    if (!state.ok && !deactivateState.ok) return;
    router.refresh();
  }, [deactivateState.ok, router, state.ok]);

  if (blockedReason) {
    return (
      <div>
        <p className="text-xs leading-5 text-muted-foreground">
          Hapus tidak tersedia: {blockedReason}
        </p>
        {canDeactivate ? (
          <form
            ref={deactivateFormRef}
            action={deactivateAction}
            className="mt-2"
          >
            <input type="hidden" name="id" value={branchId} />
            <button
              type="button"
              onClick={() => setConfirmDeactivate(true)}
              disabled={deactivating}
              className="min-h-11 rounded-full px-2 text-sm font-semibold text-destructive hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-50"
            >
              Nonaktifkan halaman
            </button>
            <DestructiveConfirmDialog
              open={confirmDeactivate && !deactivateState.ok}
              count={1}
              pending={deactivating}
              title={`Nonaktifkan halaman ${slug}?`}
              description={`Pengunjung /${slug} tidak lagi melihat Link Bio dan tombol WhatsApp cabang ini, termasuk dari tautan iklan yang sudah tersebar. Data tetap tersimpan dan halaman dapat diaktifkan kembali.`}
              confirmLabel="Nonaktifkan"
              pendingLabel="Menonaktifkan..."
              onClose={() => setConfirmDeactivate(false)}
              onConfirm={() => deactivateFormRef.current?.requestSubmit()}
            />
            <FormFeedback state={deactivateState} pending={deactivating} />
          </form>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <form id={formId} ref={formRef} action={action}>
        <input type="hidden" name="id" value={branchId} />
      </form>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-full px-2 text-sm font-semibold text-destructive hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Hapus halaman uji
      </button>
      <DestructiveConfirmDialog
        open={open && !state.ok}
        count={1}
        pending={pending}
        title={`Hapus halaman uji ${slug}?`}
        description="Blok builder, CTA, galeri, tautan, FAQ, kampanye, ulasan, dan pengaturan Meta khusus cabang akan dihapus permanen."
        confirmLabel="Hapus halaman uji"
        confirmationValue={slug}
        confirmationInputName="confirmationSlug"
        confirmationFormId={formId}
        onClose={() => setOpen(false)}
        onConfirm={() => formRef.current?.requestSubmit()}
      />
      <FormFeedback state={state} pending={pending} />
    </div>
  );
}
