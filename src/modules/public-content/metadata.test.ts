import { describe, expect, it } from "vitest";

import { buildBranchMetadata } from "./metadata";

describe("buildBranchMetadata", () => {
  it("names the branch and previews its logo when the link is shared", () => {
    expect(
      buildBranchMetadata({
        name: "Kotagede Pusat",
        profileName: "KGJ Kotagede Pusat",
        headline: "Perhiasan emas & perak custom",
        introduction: "Workshop sejak 1975.",
        showProfileName: true,
        showHeadline: true,
        showIntroduction: true,
        logoUrl: "https://media.example.com/branches/logo.webp",
      }),
    ).toEqual({
      title: "KGJ Kotagede Pusat | Kotagede Jewellery",
      description: "Perhiasan emas & perak custom",
      openGraph: {
        type: "website",
        locale: "id_ID",
        siteName: "Kotagede Jewellery",
        title: "KGJ Kotagede Pusat | Kotagede Jewellery",
        description: "Perhiasan emas & perak custom",
        images: [
          {
            url: "https://media.example.com/branches/logo.webp",
            width: 800,
            height: 800,
            alt: "Logo KGJ Kotagede Pusat",
          },
        ],
      },
    });
  });

  it("uses only text the page shows and falls back to the branch name", () => {
    const metadata = buildBranchMetadata({
      name: "Kotagede Pusat",
      profileName: "KGJ Kotagede Pusat",
      headline: "Disembunyikan",
      introduction: "Workshop sejak 1975 di Kotagede, Yogyakarta.",
      showProfileName: false,
      showHeadline: false,
      showIntroduction: true,
      logoUrl: null,
    });

    expect(metadata.title).toBe("Kotagede Pusat | Kotagede Jewellery");
    expect(metadata.description).toBe(
      "Workshop sejak 1975 di Kotagede, Yogyakarta.",
    );
    expect(metadata.openGraph).not.toHaveProperty("images");
  });

  it("keeps a long description within a search snippet", () => {
    const metadata = buildBranchMetadata({
      name: "Kotagede Pusat",
      profileName: null,
      headline: null,
      introduction: "Perhiasan ".repeat(40),
      showProfileName: true,
      showHeadline: true,
      showIntroduction: true,
      logoUrl: null,
    });

    expect(String(metadata.description).length).toBeLessThanOrEqual(160);
    expect(String(metadata.description).endsWith("…")).toBe(true);
  });
});
