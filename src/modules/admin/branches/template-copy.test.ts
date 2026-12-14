import { describe, expect, it } from "vitest";

import { branchValuesFromTemplate } from "./template-copy";

const template = {
  siteName: "KGJ",
  headline: "Perhiasan emas",
  introduction: "Pilih model, lalu chat cabang.",
  showProfileName: true,
  showHeadline: false,
  showIntroduction: true,
  logoPath: "brand/logo.webp",
  defaultCtaLabel: "Hubungi via WhatsApp",
};

describe("branchValuesFromTemplate", () => {
  it("gives a new branch its own copy of the template profile and CTA label", () => {
    expect(branchValuesFromTemplate(template, "Purworejo", null)).toEqual({
      profileName: "KGJ Purworejo",
      headline: "Perhiasan emas",
      introduction: "Pilih model, lalu chat cabang.",
      showProfileName: true,
      showHeadline: false,
      showIntroduction: true,
      logoPath: "brand/logo.webp",
      ctaLabel: "Hubungi via WhatsApp",
    });
  });

  it("keeps a CTA label the branch form already provides", () => {
    expect(
      branchValuesFromTemplate(template, "KGJ Kotagede", "Chat Kotagede"),
    ).toMatchObject({ profileName: "KGJ Kotagede", ctaLabel: "Chat Kotagede" });
  });
});
