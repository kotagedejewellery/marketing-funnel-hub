import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { loadBranchMetadataSource } from "@/modules/public-content/data";
import {
  buildBranchMetadata,
  missingBranchMetadata,
} from "@/modules/public-content/metadata";
import { renderBranchLinkBio } from "@/modules/public-content/render";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const runtime = "nodejs";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (slug.length > 120 || !slugPattern.test(slug))
    return missingBranchMetadata;
  const source = await loadBranchMetadataSource(slug);
  return source ? buildBranchMetadata(source) : missingBranchMetadata;
}

export default async function BranchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug.length > 120 || !slugPattern.test(slug)) {
    notFound();
  }

  const page = await renderBranchLinkBio(slug);
  if (!page) notFound();
  return page;
}
