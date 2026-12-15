import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDatabase: vi.fn() }));
vi.mock("@/lib/env/server", () => ({ serverEnv: {} }));
vi.mock("@/modules/admin/access", () => ({ requireAdmin: vi.fn() }));
vi.mock("./provider-data", () => ({ getProviderAnalytics: vi.fn() }));

import { withoutRareCities } from "./data";

describe("withoutRareCities", () => {
  it("blanks every city outside the allowed set and keeps the rest of the row", () => {
    const rows = [
      { id: "1", eventName: "PageView", city: "Yogyakarta" },
      { id: "2", eventName: "Contact", city: "Purworejo" },
      { id: "3", eventName: "PageView", city: null },
    ];

    expect(withoutRareCities(rows, new Set(["Yogyakarta"]))).toEqual([
      { id: "1", eventName: "PageView", city: "Yogyakarta" },
      { id: "2", eventName: "Contact", city: null },
      { id: "3", eventName: "PageView", city: null },
    ]);
  });
});
