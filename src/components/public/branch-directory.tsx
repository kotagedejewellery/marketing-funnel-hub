import { PublicImage } from "./public-image";

export type DirectoryBranch = {
  slug: string;
  name: string;
  headline: string | null;
  logoUrl: string | null;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}

// Shown at the deployment root while no main branch page is chosen.
export function BranchDirectory({
  branches,
  query,
}: {
  branches: DirectoryBranch[];
  /** The visitor's query string, kept so campaign parameters reach the branch. */
  query: string;
}) {
  return (
    <main className="kgj-public relative min-h-dvh w-full text-foreground">
      <div className="kgj-public-content px-4 pt-10 pb-12 sm:px-6 sm:pt-14">
        <h1 className="text-center font-serif text-3xl leading-tight font-bold tracking-[-0.025em] text-balance sm:text-4xl">
          Pilih cabang Kotagede Jewellery
        </h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-muted-foreground">
          Setiap cabang punya koleksi dan WhatsApp sendiri.
        </p>
        {branches.length === 0 ? (
          <p className="mt-10 rounded-2xl bg-card px-5 py-6 text-center text-sm leading-6 text-muted-foreground">
            Belum ada halaman cabang yang aktif. Silakan kembali lagi nanti.
          </p>
        ) : (
          <ul className="mt-10 space-y-3">
            {branches.map((branch) => {
              const fallback = (
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--kgj-dark)] text-sm font-bold text-[var(--kgj-accent-soft)]"
                >
                  {initials(branch.name)}
                </span>
              );
              return (
                <li key={branch.slug}>
                  <a
                    href={`/${branch.slug}${query}`}
                    className="flex min-h-20 items-center gap-4 rounded-2xl bg-card px-5 py-4 transition-colors hover:bg-[var(--kgj-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {branch.logoUrl ? (
                      <PublicImage
                        src={branch.logoUrl}
                        alt=""
                        width={96}
                        height={96}
                        sizes="48px"
                        className="size-12 shrink-0 rounded-full bg-background object-contain p-1"
                        unoptimized={
                          process.env.NEXT_PUBLIC_APP_ENV === "local" ||
                          branch.logoUrl.toLowerCase().endsWith(".svg")
                        }
                        fallback={fallback}
                      />
                    ) : (
                      fallback
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold break-words">
                        {branch.name}
                      </span>
                      {branch.headline && (
                        <span className="mt-0.5 block text-sm leading-5 break-words text-muted-foreground">
                          {branch.headline}
                        </span>
                      )}
                    </span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-5 shrink-0 text-muted-foreground"
                    >
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
