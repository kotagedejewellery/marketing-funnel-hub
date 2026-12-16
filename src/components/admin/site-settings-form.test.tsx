import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/admin/content/actions", () => ({
  saveSiteSettings: vi.fn(),
}));

import { SiteSettingsForm } from "./site-settings-form";

const settings = {
  defaultLinkBioBranchId: null,
  siteName: "Kotagede Jewellery",
  showProfileName: true,
  headline: null,
  showHeadline: true,
  introduction: null,
  showIntroduction: true,
  privacyUrl: "https://kotagedejewellery.com/privacy-policy",
  defaultWhatsappMessage: "Halo {product} di {branch}",
  defaultCtaLabel: "Hubungi via WhatsApp",
};

describe("SiteSettingsForm", () => {
  it("shows only the all-pages settings in the live dialog", () => {
    const { container } = render(
      <SiteSettingsForm scope="live" settings={settings} activeBranches={[]} />,
    );

    expect(screen.getByLabelText("Halaman utama Link Bio")).toBeVisible();
    expect(screen.getByLabelText("URL kebijakan privasi KGJ")).toBeVisible();
    expect(screen.queryByLabelText("Nama merek")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Pesan WhatsApp standar"),
    ).not.toBeInTheDocument();
    expect(container.querySelector('input[name="scope"]')).toHaveValue("live");
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan semua halaman" }),
    ).toBeVisible();
  });

  it("shows only the template in the new-page dialog", () => {
    const { container } = render(
      <SiteSettingsForm
        scope="template"
        settings={settings}
        activeBranches={[]}
      />,
    );

    expect(screen.getByLabelText("Nama merek")).toBeVisible();
    expect(screen.getByLabelText("Pesan WhatsApp standar")).toBeVisible();
    expect(
      screen.queryByLabelText("Halaman utama Link Bio"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("URL kebijakan privasi KGJ"),
    ).not.toBeInTheDocument();
    expect(container.querySelector('input[name="scope"]')).toHaveValue(
      "template",
    );
    expect(
      screen.getByRole("button", { name: "Simpan template" }),
    ).toBeVisible();
  });
});
