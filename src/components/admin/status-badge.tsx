import type { ReactNode } from "react";

const tones = {
  /** Live and working: a filled dot on ivory. */
  active: "bg-card text-foreground ring-1 ring-border",
  /** Switched off or not yet in use. */
  muted: "bg-secondary text-muted-foreground",
  /** A fact worth noticing, such as the page served at `/`. */
  accent: "bg-[var(--kgj-accent-soft)] text-[var(--kgj-dark)]",
  /** Something an admin should act on. */
  attention: "bg-[#f6ddd6] text-[#7a2a17]",
} as const;

/** One status vocabulary for the CMS: a small pill with an optional dot. */
export function StatusBadge({
  tone,
  children,
  dot = tone === "active",
}: {
  tone: keyof typeof tones;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none font-bold whitespace-nowrap ${tones[tone]}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`size-1.5 rounded-full ${tone === "active" ? "bg-[#2f6b3f]" : "bg-current"}`}
        />
      )}
      {children}
    </span>
  );
}
