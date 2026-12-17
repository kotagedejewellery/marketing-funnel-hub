"use client";

import { useEffect, useState } from "react";

export function PagePreview({
  pageId,
  title,
  embedded = false,
}: {
  pageId: string;
  title: string;
  embedded?: boolean;
}) {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const refresh = () => setRevision(Date.now());
    window.addEventListener("kgj:admin-saved", refresh);
    return () => window.removeEventListener("kgj:admin-saved", refresh);
  }, []);

  const previewPath = `/admin/preview/link-bio/${pageId}?revision=${revision}`;

  return (
    <section
      className={`${embedded ? "sm:rounded-2xl sm:bg-card sm:p-5 2xl:sticky 2xl:top-6" : "rounded-2xl bg-card p-5 xl:sticky xl:top-6"} 2xl:self-start`}
      aria-label={`Pratinjau ${title}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold">Pratinjau Builder</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Menampilkan halaman yang sedang tayang · tanpa tracking. Blok yang
            belum lengkap tidak ditampilkan.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setRevision(Date.now())}
            className="min-h-10 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Muat ulang
          </button>
          <a
            href={previewPath}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Buka lebih besar<span className="sr-only"> (tab baru)</span>
          </a>
        </div>
      </div>
      {/* On a phone the admin screen is already a phone: the embedded frame
          drops its device border and spans the canvas, whose padding is p-5. */}
      <div
        className={`${embedded ? "-mx-5 border-y-4 sm:mx-auto sm:w-full sm:max-w-[390px] sm:rounded-[1.75rem] sm:border-8" : "mx-auto w-full max-w-[390px] rounded-[1.75rem] border-8"} mt-5 overflow-hidden border-[var(--kgj-dark)] bg-background shadow-[0_20px_45px_-32px_rgba(40,33,28,0.7)]`}
      >
        <iframe
          key={revision}
          title={`Pratinjau Link Bio ${title}`}
          src={previewPath}
          className="h-[min(70dvh,720px)] w-full bg-background"
        />
      </div>
    </section>
  );
}
