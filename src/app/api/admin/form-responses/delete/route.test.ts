import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteFormResponses: vi.fn(),
  getAdminForApi: vi.fn(),
}));

vi.mock("@/lib/env/server", () => ({
  serverEnv: { NEXT_PUBLIC_SITE_URL: "https://kgj.test" },
}));
vi.mock("@/modules/admin/access", () => ({
  getAdminForApi: mocks.getAdminForApi,
  adminSessionExpiredResponse: () =>
    Response.json({ ok: false }, { status: 401 }),
}));
vi.mock("@/modules/form-submissions/management", () => ({
  deleteFormResponses: mocks.deleteFormResponses,
  formResponseDeleteLimit: 50,
}));

import { POST } from "./route";

const ids = [
  "0c6b5a8d-c36b-43d6-a183-876aaea89eb1",
  "1c6b5a8d-c36b-43d6-a183-876aaea89eb1",
];

function request(body: unknown, origin = "https://kgj.test") {
  return new Request("https://kgj.test/api/admin/form-responses/delete", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/form-responses/delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminForApi.mockResolvedValue({ id: "admin-1" });
  });

  it("rejects a cross-site request before anything is deleted", async () => {
    const response = await POST(request({ ids }, "https://other.test"));

    expect(response.status).toBe(403);
    expect(mocks.deleteFormResponses).not.toHaveBeenCalled();
  });

  it("asks a signed-out admin to sign in again", async () => {
    mocks.getAdminForApi.mockResolvedValue(null);

    const response = await POST(request({ ids }));

    expect(response.status).toBe(401);
    expect(mocks.deleteFormResponses).not.toHaveBeenCalled();
  });

  it("refuses an empty or oversized selection", async () => {
    const tooMany = Array.from(
      { length: 51 },
      (_, index) =>
        `0c6b5a8d-c36b-43d6-a183-${String(index).padStart(12, "0")}`,
    );

    expect((await POST(request({ ids: [] }))).status).toBe(422);
    expect((await POST(request({ ids: tooMany }))).status).toBe(422);
    expect((await POST(request({ ids: ["bukan-id"] }))).status).toBe(422);
    expect(mocks.deleteFormResponses).not.toHaveBeenCalled();
  });

  it("deletes the selected responses and reports how many", async () => {
    mocks.deleteFormResponses.mockResolvedValue({ ok: true, deleted: 2 });

    const response = await POST(request({ ids }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, deleted: 2 });
    expect(mocks.deleteFormResponses).toHaveBeenCalledWith(ids);
  });

  it("deletes nothing when a selected response no longer exists", async () => {
    mocks.deleteFormResponses.mockResolvedValue({
      ok: false,
      code: "not_found",
    });

    const response = await POST(request({ ids }));

    expect(response.status).toBe(409);
  });
});
