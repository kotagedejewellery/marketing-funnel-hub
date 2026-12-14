import { describe, expect, it } from "vitest";

import { branchPageSchema } from "./page-validation";
import { branchSchema } from "./validation";

describe("branch input", () => {
  it("requires country-code digits for WhatsApp", () => {
    const input = {
      id: "",
      name: "Surabaya",
      slug: "surabaya",
      whatsappNumber: "628123456789",
      ctaLabel: "",
      isActive: true,
      sortOrder: "0",
    };
    expect(branchSchema.safeParse(input).success).toBe(true);
    expect(
      branchSchema.safeParse({ ...input, whatsappNumber: "+62 8123456789" })
        .success,
    ).toBe(false);
    expect(branchSchema.safeParse({ ...input, slug: "admin" }).success).toBe(
      false,
    );
    expect(branchSchema.safeParse({ ...input, slug: "api" }).success).toBe(
      false,
    );
  });

  it("saves a branch profile that shows or hides each item, without a template option", () => {
    const input = {
      branchId: "00000000-0000-4000-8000-000000000001",
      profileName: "",
      headline: "",
      introduction: "",
      profileNameVisibility: "show",
      headlineVisibility: "show",
      introductionVisibility: "hide",
    };
    const result = branchPageSchema.safeParse(input);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      branchId: input.branchId,
      profileName: null,
      headline: null,
      introduction: null,
      showProfileName: true,
      showHeadline: true,
      showIntroduction: false,
    });
    expect(
      branchPageSchema.safeParse({ ...input, profileNameVisibility: "inherit" })
        .success,
    ).toBe(false);
  });
});
