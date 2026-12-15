"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { AccountMenu } from "@/components/admin/account-menu";
import { adminSidebarCookie } from "@/components/admin/sidebar-preference";

type NavItem = {
  href: string;
  label: string;
  icon: string;
  technicalOnly?: boolean;
  /** Shows the count of responses whose Google Sheets copy needs review. */
  attention?: boolean;
};

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Kelola",
    items: [
      {
        href: "/admin",
        label: "Dashboard",
        icon: "M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z",
      },
      {
        href: "/admin/link-bio",
        label: "Halaman Link Bio",
        icon: "M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z M12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
      },
      {
        href: "/admin/form-responses",
        label: "Respons Form",
        icon: "M6 3h9l3 3v15H6z M15 3v4h4 M9 12h6 M9 16h6",
        attention: true,
      },
    ],
  },
  {
    label: "Pantau",
    items: [
      {
        href: "/admin/tracking",
        label: "Analytics",
        icon: "M3 13h4l3-7 4 12 3-5h4",
      },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      {
        href: "/admin/settings",
        label: "Standar & Template KGJ",
        icon: "M4 6h16 M4 12h16 M4 18h16 M9 4v4 M15 10v4 M9 16v4",
      },
      {
        href: "/admin/profiles",
        label: "Profil admin",
        icon: "M8 10a3 3 0 1 0 0-6a3 3 0 1 0 0 6 M16 10a3 3 0 1 0 0-6a3 3 0 1 0 0 6 M2 20v-2a6 6 0 0 1 12 0v2z M14 14a6 6 0 0 1 8 6h-6",
        technicalOnly: true,
      },
      {
        href: "/admin/diagnostics",
        label: "Diagnostik",
        icon: "M4 4h16v16H4z M7 12h3l2-4 2 8 2-4h1",
        technicalOnly: true,
      },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return (
    pathname === href ||
    (href !== "/admin" && pathname.startsWith(`${href}/`)) ||
    (href === "/admin/link-bio" &&
      pathname.startsWith("/admin/branches/") &&
      pathname.endsWith("/link-bio"))
  );
}

function Icon({
  path,
  className = "size-5",
}: {
  path: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={path} />
    </svg>
  );
}

const externalIcon =
  "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5";

function attentionText(count: number) {
  return `${count} respons perlu ditinjau`;
}

function NavLinks({
  role,
  collapsed,
  attentionCount,
  onNavigate,
}: {
  role: string;
  collapsed: boolean;
  attentionCount: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return groups.map((group) => {
    const items = group.items.filter(
      (item) => !item.technicalOnly || role === "technical_admin",
    );
    if (!items.length) return null;
    return (
      <div key={group.label} className="mt-4 first:mt-0">
        {collapsed ? (
          <span
            aria-hidden="true"
            className="mx-auto mb-2 block h-px w-6 bg-white/20"
          />
        ) : (
          <p className="px-3 pb-1.5 text-xs font-semibold text-[var(--kgj-on-dark-muted)]/75">
            {group.label}
          </p>
        )}
        <ul className="grid gap-1">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            const count = item.attention ? attentionCount : 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  aria-label={
                    collapsed
                      ? count
                        ? `${item.label}, ${attentionText(count)}`
                        : item.label
                      : undefined
                  }
                  className={`group relative flex min-h-11 items-center rounded-xl text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kgj-accent-soft)] motion-reduce:transition-none ${collapsed ? "mx-auto size-11 justify-center" : "gap-3 px-3"} ${active ? "bg-card text-[var(--kgj-dark)] shadow-[0_8px_20px_-14px_rgba(0,0,0,0.8)]" : "text-[var(--kgj-on-dark-muted)] hover:bg-white/10 hover:text-[var(--primary-foreground)]"}`}
                >
                  <Icon path={item.icon} />
                  {collapsed ? (
                    <>
                      {count > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[var(--kgj-accent-soft)] ring-2 ring-[var(--kgj-dark)]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-[calc(100%+0.75rem)] z-30 -translate-y-1/2 rounded-lg bg-[var(--kgj-dark)] px-3 py-2 text-xs font-semibold whitespace-nowrap text-[var(--primary-foreground)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                      >
                        {item.label}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      {count > 0 && (
                        <>
                          <span
                            aria-hidden="true"
                            className="rounded-full bg-[var(--kgj-accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--kgj-dark)] tabular-nums"
                          >
                            {count}
                          </span>
                          <span className="sr-only">
                            , {attentionText(count)}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  });
}

function PublicPageLink({ collapsed }: { collapsed: boolean }) {
  return (
    <a
      href="/"
      target="_blank"
      rel="noopener"
      aria-label={collapsed ? "Lihat Link Bio utama (tab baru)" : undefined}
      className={`group relative flex min-h-11 items-center rounded-xl text-sm font-semibold text-[var(--kgj-on-dark-muted)] transition-colors hover:bg-white/10 hover:text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kgj-accent-soft)] motion-reduce:transition-none ${collapsed ? "mx-auto size-11 justify-center" : "gap-3 px-3"}`}
    >
      <Icon path={externalIcon} />
      {collapsed ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-[calc(100%+0.75rem)] z-30 -translate-y-1/2 rounded-lg bg-[var(--kgj-dark)] px-3 py-2 text-xs font-semibold whitespace-nowrap text-[var(--primary-foreground)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        >
          Lihat Link Bio
        </span>
      ) : (
        <span>
          Lihat Link Bio<span className="sr-only"> utama (tab baru)</span>
        </span>
      )}
    </a>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return collapsed ? (
    <p className="text-center font-serif text-sm font-bold text-[var(--primary-foreground)]">
      KGJ
    </p>
  ) : (
    <p className="px-3 font-serif text-lg leading-tight font-bold text-[var(--primary-foreground)]">
      Kotagede Jewellery{" "}
      <span className="block font-sans text-xs font-semibold text-[var(--kgj-on-dark-muted)]/75">
        CMS Link Bio
      </span>
    </p>
  );
}

/** The desktop sidebar: labelled groups, collapsible to the icon rail. */
export function AdminSidebar({
  role,
  displayName,
  attentionCount,
  initiallyCollapsed,
}: {
  role: string;
  displayName: string;
  attentionCount: number;
  initiallyCollapsed: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    const value = next ? "collapsed" : "expanded";
    document.cookie = `${adminSidebarCookie}=${value}; path=/admin; max-age=31536000; samesite=lax`;
    document
      .querySelector<HTMLElement>("[data-admin-shell]")
      ?.setAttribute("data-sidebar", value);
  }

  return (
    <div className="kgj-admin-rail relative flex h-full flex-col bg-[var(--kgj-dark)] px-2.5 pt-10 pb-8 shadow-[0_20px_45px_-32px_rgba(40,33,28,0.7)]">
      <span
        aria-hidden="true"
        className="absolute top-0 left-1/2 z-20 size-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-0 left-1/2 z-20 size-11 -translate-x-1/2 translate-y-1/2 rounded-full bg-background"
      />
      <Brand collapsed={collapsed} />
      <nav
        id="admin-sidebar-navigation"
        aria-label="Navigasi admin"
        className="mt-7 min-h-0 flex-1"
      >
        <NavLinks
          role={role}
          collapsed={collapsed}
          attentionCount={attentionCount}
        />
      </nav>
      <div className="grid gap-1 border-t border-white/15 pt-3">
        <PublicPageLink collapsed={collapsed} />
        <AccountMenu
          displayName={displayName}
          role={role}
          variant={collapsed ? "rail" : "sidebar"}
        />
        <button
          type="button"
          onClick={toggle}
          aria-controls="admin-sidebar-navigation"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Lebarkan navigasi" : undefined}
          className={`flex min-h-11 items-center rounded-xl text-sm font-semibold text-[var(--kgj-on-dark-muted)] transition-colors hover:bg-white/10 hover:text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kgj-accent-soft)] motion-reduce:transition-none ${collapsed ? "mx-auto size-11 justify-center" : "gap-3 px-3"}`}
        >
          <Icon
            path={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"}
            className="size-5"
          />
          {!collapsed && <span>Ciutkan navigasi</span>}
        </button>
      </div>
    </div>
  );
}

/** The small-screen menu: a native modal drawer holding the same groups. */
export function AdminMobileNavigation({
  role,
  attentionCount,
}: {
  role: string;
  attentionCount: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const close = () => dialogRef.current?.close();

  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
        aria-label={
          attentionCount
            ? `Buka menu, ${attentionText(attentionCount)}`
            : "Buka menu"
        }
        className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--kgj-dark)] text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Icon path="M4 7h16 M4 12h16 M4 17h16" />
        {attentionCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2 rounded-full bg-[var(--kgj-accent-soft)] ring-2 ring-[var(--kgj-dark)]"
          />
        )}
      </button>
      <dialog
        ref={dialogRef}
        aria-label="Menu admin"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="kgj-admin-drawer m-0 h-dvh max-h-dvh w-[min(20rem,86vw)] max-w-none overflow-y-auto bg-[var(--kgj-dark)] p-0 text-[var(--kgj-on-dark-muted)] backdrop:bg-[rgba(40,33,28,0.5)]"
      >
        <div className="flex min-h-full flex-col px-3 py-5">
          <div className="flex items-start justify-between gap-3">
            <Brand collapsed={false} />
            <button
              type="button"
              onClick={close}
              aria-label="Tutup menu"
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kgj-accent-soft)]"
            >
              <Icon path="M6 6l12 12 M18 6L6 18" />
            </button>
          </div>
          <nav aria-label="Navigasi admin" className="mt-6 flex-1">
            <NavLinks
              role={role}
              collapsed={false}
              attentionCount={attentionCount}
              onNavigate={close}
            />
          </nav>
          <div className="border-t border-white/15 pt-3">
            <PublicPageLink collapsed={false} />
          </div>
        </div>
      </dialog>
    </>
  );
}
