import "server-only";

import { requireTechnicalAdmin } from "@/modules/admin/access";
import { loadStoredBranchMetaSecrets } from "@/modules/tracking/branch-meta-config";

export async function getBranchMetaTrackingSecretsForTechnicalAdmin(
  branchId: string,
) {
  await requireTechnicalAdmin();
  return loadStoredBranchMetaSecrets(branchId);
}
