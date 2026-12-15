import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/admin/link-bio" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { AdminSidebar } from "./navigation";

beforeEach(() => {
  navigation.pathname = "/admin/link-bio";
});

function renderSidebar(role: string, attentionCount = 0, collapsed = false) {
  return render(
    <div data-admin-shell data-sidebar={collapsed ? "collapsed" : "expanded"}>
      <AdminSidebar
        role={role}
        displayName="Admin KGJ"
        attentionCount={attentionCount}
        initiallyCollapsed={collapsed}
      />
    </div>,
  );
}

describe("AdminSidebar", () => {
  it("groups destinations and keeps technical pages from a regular admin", () => {
    renderSidebar("admin");
    const nav = screen.getByRole("navigation", { name: "Navigasi admin" });

    expect(within(nav).getByText("Kelola")).toBeVisible();
    expect(within(nav).getByText("Pantau")).toBeVisible();
    expect(
      within(nav).getByRole("link", { name: "Halaman Link Bio" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(nav).queryByRole("link", { name: "Profil admin" })).toBe(
      null,
    );
    expect(within(nav).queryByRole("link", { name: "Diagnostik" })).toBe(null);
  });

  it("shows technical pages and the Sheets review count to a technical admin", () => {
    renderSidebar("technical_admin", 3);
    const nav = screen.getByRole("navigation", { name: "Navigasi admin" });

    expect(within(nav).getByRole("link", { name: "Diagnostik" })).toBeVisible();
    expect(
      within(nav).getByRole("link", {
        name: "Respons Form, 3 respons perlu ditinjau",
      }),
    ).toHaveAttribute("href", "/admin/form-responses");
  });

  it("collapses to the icon rail and remembers the choice", () => {
    const cookieWrites = vi.spyOn(document, "cookie", "set");
    renderSidebar("admin", 2);

    fireEvent.click(screen.getByRole("button", { name: "Ciutkan navigasi" }));

    expect(
      screen.getByRole("button", { name: "Lebarkan navigasi" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("link", {
        name: "Respons Form, 2 respons perlu ditinjau",
      }),
    ).toBeVisible();
    expect(cookieWrites).toHaveBeenCalledWith(
      expect.stringMatching(/^kgj_admin_sidebar=collapsed; path=\/admin;/),
    );
    expect(document.querySelector("[data-admin-shell]")).toHaveAttribute(
      "data-sidebar",
      "collapsed",
    );
  });
});
