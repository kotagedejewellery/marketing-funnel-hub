import "server-only";

import { and, count, desc, eq, ne } from "drizzle-orm";

import { getDatabase } from "@/lib/db/client";
import {
  auditLogs,
  branches,
  productBranches,
  products,
  siteSettings,
} from "@/lib/db/schema";

import { requireAdmin } from "./access";

type RecentChange = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: Date;
};

/**
 * Builder autosave writes one audit row per save; consecutive rows for the
 * same action on the same record are shown once, newest first.
 */
export function collapseRepeatedChanges<T extends RecentChange>(
  rows: T[],
  limit: number,
) {
  const collapsed: T[] = [];
  for (const [index, row] of rows.entries()) {
    const previous = rows[index - 1];
    if (
      previous &&
      previous.action === row.action &&
      previous.entityType === row.entityType &&
      previous.entityId === row.entityId
    )
      continue;
    collapsed.push(row);
    if (collapsed.length === limit) break;
  }
  return collapsed;
}

export async function getAdminDashboard() {
  await requireAdmin();
  const db = getDatabase();
  const [site, buttonCount, branchCount, recentChanges] = await Promise.all([
    db.select({ siteName: siteSettings.siteName }).from(siteSettings).limit(1),
    db
      .select({ value: count() })
      .from(productBranches)
      .innerJoin(products, eq(productBranches.productId, products.id))
      .innerJoin(branches, eq(productBranches.branchId, branches.id))
      .where(
        and(
          eq(productBranches.isActive, true),
          eq(products.isActive, true),
          eq(branches.isActive, true),
        ),
      ),
    db
      .select({ value: count() })
      .from(branches)
      .where(eq(branches.isActive, true)),
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      // Opening a form response is an access record, not a content change.
      .where(ne(auditLogs.action, "view"))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50),
  ]);

  return {
    siteName: site[0]?.siteName ?? null,
    activeWhatsappButtons: buttonCount[0]?.value ?? 0,
    activeBranches: branchCount[0]?.value ?? 0,
    recentChanges: collapseRepeatedChanges(recentChanges, 5),
  };
}
