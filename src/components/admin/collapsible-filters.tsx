"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * Filters stay open from `lg`; below it they fold behind one button that
 * names the current selection, so the numbers come first on a phone.
 */
export function CollapsibleFilters({
  summary,
  className = "rounded-2xl bg-[var(--kgj-accent-soft)] p-5 sm:p-6",
  children,
}: {
  summary: string;
  /** Surface classes; pass a plain value when the filters sit inside a card. */
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <section className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Ubah filter: ${summary}`}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 lg:hidden"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Ubah filter</span>
          <span className="block text-sm text-muted-foreground">{summary}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-5 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div id={panelId} className={open ? "mt-4 lg:mt-0" : "hidden lg:block"}>
        {children}
      </div>
    </section>
  );
}
