import type { Metadata } from "next";

const siteName = "Kotagede Jewellery";
const descriptionLimit = 160;
const fallbackDescription =
  "Jelajahi koleksi perhiasan Kotagede Jewellery dan hubungi cabang lewat WhatsApp.";

export type BranchMetadataSource = {
  name: string;
  profileName: string | null;
  headline: string | null;
  introduction: string | null;
  showProfileName: boolean;
  showHeadline: boolean;
  showIntroduction: boolean;
  logoUrl: string | null;
};

function snippet(text: string) {
  const plain = text.replace(/\s+/g, " ").trim();
  return plain.length <= descriptionLimit
    ? plain
    : `${plain.slice(0, descriptionLimit - 1).trimEnd()}…`;
}

// Share previews (WhatsApp, Instagram) use only text the page itself shows.
export function buildBranchMetadata(branch: BranchMetadataSource): Metadata {
  const displayName =
    (branch.showProfileName && branch.profileName?.trim()) || branch.name;
  const title = `${displayName} | ${siteName}`;
  const description = snippet(
    (branch.showHeadline && branch.headline?.trim()) ||
      (branch.showIntroduction && branch.introduction?.trim()) ||
      fallbackDescription,
  );
  return {
    title,
    description,
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName,
      title,
      description,
      ...(branch.logoUrl
        ? {
            images: [
              {
                url: branch.logoUrl,
                width: 800,
                height: 800,
                alt: `Logo ${displayName}`,
              },
            ],
          }
        : {}),
    },
  };
}

export const branchDirectoryMetadata: Metadata = {
  title: `Pilih cabang | ${siteName}`,
  description: "Pilih halaman cabang Kotagede Jewellery yang ingin dikunjungi.",
};

export const missingBranchMetadata: Metadata = {
  title: `Halaman tidak ditemukan | ${siteName}`,
};
