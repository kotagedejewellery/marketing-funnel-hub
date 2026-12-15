"use client";

import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/** Space kept between the panel and the screen edge. */
const screenMargin = 16;

/**
 * A "⋯" disclosure for a list row's rarely used actions. Content stays open
 * while a confirmation dialog inside it is in use, so the dialog is not torn
 * down mid-confirmation.
 */
export function RowActionsMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelLeft, setPanelLeft] = useState<number | null>(null);

  // Hang the panel to the trigger's left when that fits, else to its right,
  // and never past either screen edge.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !panelRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const width = panelRef.current.getBoundingClientRect().width;
    let left = trigger.right - width;
    if (left < screenMargin) left = trigger.left;
    left = Math.max(
      screenMargin,
      Math.min(left, window.innerWidth - screenMargin - width),
    );
    setPanelLeft(left - trigger.left);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        (event.target instanceof Element && event.target.closest("dialog"))
      )
        return;
      setOpen(false);
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex size-11 items-center justify-center rounded-full border border-border hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:bg-secondary"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="size-5"
        >
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </svg>
      </button>
      {open && (
        <div
          ref={panelRef}
          role="group"
          aria-label={label}
          style={panelLeft === null ? undefined : { left: panelLeft }}
          className="absolute top-[calc(100%+0.5rem)] left-0 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-4 shadow-[0_24px_60px_-28px_rgba(40,33,28,0.55)]"
        >
          {children}
        </div>
      )}
    </div>
  );
}
