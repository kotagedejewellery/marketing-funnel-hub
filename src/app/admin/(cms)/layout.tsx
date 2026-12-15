import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";

import { AccountMenu } from "@/components/admin/account-menu";
import {
  AdminToastProvider,
  RedirectSaveToast,
} from "@/components/admin/admin-toast";
import {
  AdminMobileNavigation,
  AdminSidebar,
} from "@/components/admin/navigation";
import { adminSidebarCookie } from "@/components/admin/sidebar-preference";
import { requireAdmin } from "@/modules/admin/access";
import { countFormResponsesNeedingSheetsReview } from "@/modules/form-submissions/management";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile = await requireAdmin();
  const [cookieStore, attentionCount] = await Promise.all([
    cookies(),
    countFormResponsesNeedingSheetsReview(),
  ]);
  const collapsed = cookieStore.get(adminSidebarCookie)?.value === "collapsed";
  const displayName = profile.displayName || "Admin";

  return (
    <div
      data-admin-shell
      data-sidebar={collapsed ? "collapsed" : "expanded"}
      className="kgj-admin group/shell min-h-dvh pb-10 text-foreground transition-[padding] duration-200 ease-out motion-reduce:transition-none lg:pl-[17rem] lg:data-[sidebar=collapsed]:pl-24"
    >
      <AdminToastProvider>
        <Suspense fallback={null}>
          <RedirectSaveToast />
        </Suspense>
        <a
          href="#admin-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:bg-card focus:p-3 focus:outline-2"
        >
          Lewati navigasi
        </a>
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background px-4 py-2 sm:px-6 lg:hidden">
          <AdminMobileNavigation
            role={profile.role}
            attentionCount={attentionCount}
          />
          <p className="min-w-0 flex-1 truncate font-serif text-base font-bold">
            Kotagede Jewellery{" "}
            <span className="font-sans text-sm font-semibold text-muted-foreground">
              CMS
            </span>
          </p>
          <AccountMenu
            displayName={displayName}
            role={profile.role}
            variant="bar"
          />
        </header>
        <aside className="fixed inset-y-0 left-4 z-20 hidden w-60 transition-[width] duration-200 ease-out group-data-[sidebar=collapsed]/shell:w-16 motion-reduce:transition-none lg:block">
          <AdminSidebar
            role={profile.role}
            displayName={displayName}
            attentionCount={attentionCount}
            initiallyCollapsed={collapsed}
          />
        </aside>
        <main
          id="admin-content"
          className="mx-auto w-full max-w-[80rem] min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10"
        >
          {children}
        </main>
      </AdminToastProvider>
    </div>
  );
}
