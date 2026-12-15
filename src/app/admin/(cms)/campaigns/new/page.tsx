import { redirect } from "next/navigation";

// Global links and campaigns are no longer shown publicly; each branch
// manages its own in the Link Bio builder. Stored rows are kept.
export default function FormerNewCampaignPage() {
  redirect("/admin/link-bio");
}
