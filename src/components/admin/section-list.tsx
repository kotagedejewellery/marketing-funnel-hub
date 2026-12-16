"use client";

import { useActionState, useState, type ReactNode } from "react";

import { FormFeedback } from "@/components/admin/admin-toast";
import { changeContentSection } from "@/modules/admin/content/actions";
import { sectionSupportsPublicTitle } from "@/modules/admin/branches/page-validation";

type Section = {
  id: string;
  sectionKey: string;
  label: string;
  publicTitle: string | null;
  isActive: boolean;
  spacingAfter: string;
  showDivider: boolean;
};

const sectionSupportsLayout = (sectionKey: string) => sectionKey !== "footer";

// New branch pages start without these list-title blocks (see
// initialPageBuilderBlocks), so their titles only reach older pages.
const legacyListTitleKeys = new Set([
  "products",
  "secondary_links",
  "social_links",
]);

const pillClass =
  "min-h-11 cursor-pointer rounded-full border border-border bg-card px-3 text-sm sm:px-4 font-semibold hover:border-[var(--kgj-accent)] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40";

export function SectionList({ sections }: { sections: Section[] }) {
  const [state, action, pending] = useActionState(changeContentSection, {
    message: "",
    errors: {},
    ok: false,
  });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section
      className="overflow-hidden rounded-2xl bg-card"
      aria-labelledby="section-order-heading"
    >
      <div className="border-b border-border px-5 py-5 sm:px-6">
        <h2
          id="section-order-heading"
          className="font-serif text-2xl font-bold"
        >
          Template susunan section
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Disalin ke halaman cabang baru. Halaman yang sudah ada tidak berubah.
        </p>
      </div>
      <FormFeedback state={state} pending={pending} />
      {sections.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">
          Belum ada bagian yang dapat diatur.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {sections.map((section, index) => {
            const hasTitle = sectionSupportsPublicTitle(section.sectionKey);
            const isLegacyListTitle = legacyListTitleKeys.has(
              section.sectionKey,
            );
            const hasLayout = sectionSupportsLayout(section.sectionKey);
            const isOpen = openId === section.id;
            const labelId = `section-${section.id}`;
            const panelId = `section-settings-${section.id}`;
            return (
              <li
                key={section.id}
                aria-labelledby={labelId}
                className="px-5 py-4 sm:px-6"
              >
                <form action={action}>
                  <input type="hidden" name="id" value={section.id} />
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <div className="flex min-w-0 items-center gap-4">
                      <span
                        aria-hidden="true"
                        className="w-7 shrink-0 text-sm tabular-nums text-muted-foreground"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p id={labelId} className="font-semibold">
                          {section.label}
                        </p>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {section.isActive ? "Tampil" : "Disembunyikan"}
                          {hasTitle && section.publicTitle
                            ? ` · Judul: ${section.publicTitle}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ActionButton
                        operation="up"
                        pending={pending}
                        disabled={
                          pending ||
                          section.sectionKey === "profile_logo" ||
                          index === 0 ||
                          sections[index - 1]?.sectionKey === "profile_logo"
                        }
                      >
                        Naik
                      </ActionButton>
                      <ActionButton
                        operation="down"
                        pending={pending}
                        disabled={
                          pending ||
                          section.sectionKey === "profile_logo" ||
                          index === sections.length - 1 ||
                          sections[index + 1]?.sectionKey === "profile_logo"
                        }
                      >
                        Turun
                      </ActionButton>
                      <ActionButton
                        operation={section.isActive ? "deactivate" : "activate"}
                        disabled={pending}
                        pending={pending}
                      >
                        {section.isActive ? "Sembunyikan" : "Tampilkan"}
                      </ActionButton>
                      {(hasTitle || hasLayout) && (
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => setOpenId(isOpen ? null : section.id)}
                          className={`${pillClass} ${isOpen ? "border-[var(--kgj-dark)] bg-secondary" : ""}`}
                        >
                          Atur
                        </button>
                      )}
                    </div>
                  </div>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="mt-4 grid gap-4 rounded-xl bg-secondary p-4 sm:ml-11 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end"
                    >
                      {hasTitle ? (
                        <div>
                          <label className="block text-sm font-semibold">
                            <span>Judul publik {section.label}</span>
                            <input
                              name="publicTitle"
                              defaultValue={section.publicTitle ?? ""}
                              maxLength={160}
                              placeholder="Kosongkan untuk tanpa judul"
                              aria-describedby={
                                isLegacyListTitle
                                  ? `${panelId}-legacy`
                                  : undefined
                              }
                              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-3 font-normal"
                            />
                          </label>
                          {isLegacyListTitle && (
                            <p
                              id={`${panelId}-legacy`}
                              className="mt-1 text-xs leading-5 text-muted-foreground"
                            >
                              Hanya berlaku untuk halaman lama. Halaman cabang
                              baru tidak memakai judul daftar ini.
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="hidden sm:block" />
                      )}
                      {hasLayout && (
                        <>
                          <label className="block text-sm font-semibold">
                            <span>Jarak setelah</span>
                            <select
                              name="spacingAfter"
                              defaultValue={section.spacingAfter}
                              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-3 font-normal"
                            >
                              <option value="compact">Rapat</option>
                              <option value="normal">Normal</option>
                              <option value="relaxed">Lega</option>
                            </select>
                          </label>
                          <label className="flex min-h-11 items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              name="showDivider"
                              defaultChecked={section.showDivider}
                              className="size-4 accent-primary"
                            />
                            Garis pemisah
                          </label>
                        </>
                      )}
                      <button
                        type="submit"
                        name="operation"
                        value="settings"
                        disabled={pending}
                        aria-busy={pending || undefined}
                        className="min-h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Simpan
                      </button>
                    </div>
                  )}
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ActionButton({
  operation,
  disabled,
  pending,
  children,
}: {
  operation: "up" | "down" | "activate" | "deactivate";
  disabled: boolean;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      name="operation"
      value={operation}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={pillClass}
    >
      {children}
    </button>
  );
}
