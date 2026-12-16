import type { Metadata } from "next";
import { connection } from "next/server";

import { BranchDirectory } from "@/components/public/branch-directory";
import {
  loadActiveBranchDirectory,
  loadBranchMetadataSource,
  loadDefaultLinkBioSlug,
} from "@/modules/public-content/data";
import {
  branchDirectoryMetadata,
  buildBranchMetadata,
} from "@/modules/public-content/metadata";
import { renderBranchLinkBio } from "@/modules/public-content/render";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function queryString(params: Awaited<SearchParams>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) search.append(key, item);
    }
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const slug = await loadDefaultLinkBioSlug();
  const source = slug ? await loadBranchMetadataSource(slug) : null;
  return source ? buildBranchMetadata(source) : branchDirectoryMetadata;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();
  const slug = await loadDefaultLinkBioSlug();
  const page = slug ? await renderBranchLinkBio(slug) : null;
  if (page) return page;

  // Without a main branch page, visitors choose a branch instead of
  // landing on the CMS login.
  return (
    <BranchDirectory
      branches={await loadActiveBranchDirectory()}
      query={queryString(await searchParams)}
    />
  );
}
