import { beforeEach, describe, expect, it, vi } from "vitest";

import { events, formSubmissions } from "@/lib/db/schema";

const touchedTables = vi.hoisted(() => [] as unknown[]);

vi.mock("@/lib/env/server", () => ({
  serverEnv: { CRON_SECRET: "rahasia-cron" },
}));
vi.mock("@/lib/db/client", () => {
  const selectChain = {
    from(table: unknown) {
      touchedTables.push(table);
      return selectChain;
    },
    where: () => selectChain,
    orderBy: () => selectChain,
    limit: async () => [{ id: "event-lama" }],
  };
  return {
    getDatabase: () => ({
      select: () => selectChain,
      delete(table: unknown) {
        touchedTables.push(table);
        return {
          where: () => ({ returning: async () => [{ id: "event-lama" }] }),
        };
      },
    }),
  };
});

import { GET } from "./route";

describe("GET /api/cron/events-retention", () => {
  beforeEach(() => {
    touchedTables.length = 0;
  });

  it("cleans old anonymous events but never touches form responses", async () => {
    const response = await GET(
      new Request("https://kgj.test/api/cron/events-retention", {
        headers: { authorization: "Bearer rahasia-cron" },
      }),
    );

    expect(await response.json()).toEqual({ ok: true, deleted: 1 });
    expect(touchedTables).toContain(events);
    expect(touchedTables).not.toContain(formSubmissions);
  });

  it("rejects a caller without the cron secret", async () => {
    const response = await GET(
      new Request("https://kgj.test/api/cron/events-retention"),
    );

    expect(response.status).toBe(401);
    expect(touchedTables).toHaveLength(0);
  });
});
