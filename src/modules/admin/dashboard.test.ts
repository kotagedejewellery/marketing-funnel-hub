import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDatabase: vi.fn() }));
vi.mock("./access", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/modules/form-submissions/management", () => ({
  countFormResponsesNeedingSheetsReview: vi.fn(),
}));
vi.mock("./tracking/data", () => ({
  eventNames: [],
  resolveAnalyticsDateRange: vi.fn(),
}));

import { collapseRepeatedChanges } from "./dashboard";

function change(id: string, entityType: string, entityId: string | null) {
  return {
    id,
    action: "update",
    entityType,
    entityId,
    createdAt: new Date("2026-12-14T09:00:00Z"),
  };
}

describe("collapseRepeatedChanges", () => {
  it("shows a run of builder autosaves for one branch as a single change", () => {
    const rows = [
      change("1", "branch_page_builder", "branch-a"),
      change("2", "branch_page_builder", "branch-a"),
      change("3", "branch_page_builder", "branch-a"),
      change("4", "faqs", "faq-1"),
      change("5", "branch_page_builder", "branch-a"),
      change("6", "branch_page_builder", "branch-b"),
      change("7", "links", "link-1"),
      change("8", "campaigns", "campaign-1"),
    ];

    expect(collapseRepeatedChanges(rows, 5).map((row) => row.id)).toEqual([
      "1",
      "4",
      "5",
      "6",
      "7",
    ]);
  });
});
