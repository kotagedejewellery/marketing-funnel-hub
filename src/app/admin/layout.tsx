import type { Metadata } from "next";
import type { ReactNode } from "react";

// Every admin route names itself in the tab and stays out of search results.
export const metadata: Metadata = {
  title: { template: "%s · CMS KGJ", default: "CMS KGJ" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return children;
}
