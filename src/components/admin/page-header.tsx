import type { ReactNode } from "react";
import Link from "next/link";

/**
 * The shared CMS page heading: an optional trail back to the parent page, one
 * H1, a short purpose line, and the page's main actions on the right.
 */
export function PageHeader({
  title,
  description,
  actions,
  trail,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  trail?: { href: string; label: string }[];
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-3xl">
        {trail && trail.length > 0 && (
          <nav aria-label="Lokasi halaman" className="mb-3">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              {trail.map((item) => (
                <li key={item.href} className="flex items-center gap-1.5">
                  <Link
                    href={item.href}
                    className="inline-flex min-h-6 items-center rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {item.label}
                  </Link>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-4"
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="font-serif text-4xl leading-tight font-bold tracking-[-0.02em] text-balance sm:text-[2.75rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-[65ch] leading-7 text-pretty text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      )}
    </header>
  );
}
