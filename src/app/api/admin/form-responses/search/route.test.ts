import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAdminProfile: vi.fn(),
  searchFormResponsesByContact: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env/server", () => ({
  serverEnv: { NEXT_PUBLIC_SITE_URL: "https://kgj.example" },
}));
vi.mock("@/modules/admin/auth", () => ({
  getCurrentAdminProfile: mocks.getCurrentAdminProfile,
}));
vi.mock("@/modules/form-submissions/management", () => ({
  searchFormResponsesByContact: mocks.searchFormResponsesByContact,
}));

import { POST } from "./route";

function request(origin = "https://kgj.example") {
  return new Request("https://kgj.example/api/admin/form-responses/search", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ contact: "0812345678" }),
  });
}

describe("POST /api/admin/form-responses/search", () => {
  beforeEach(() => vi.clearAllMocks());

  it("answers 401 with a sign-in message when the admin session has ended", async () => {
    mocks.getCurrentAdminProfile.mockResolvedValue(null);

    const response = await POST(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "SESSION_EXPIRED" },
    });
    expect(mocks.searchFormResponsesByContact).not.toHaveBeenCalled();
  });

  it("rejects a request from another origin", async () => {
    mocks.getCurrentAdminProfile.mockResolvedValue({ id: "admin-1" });

    const response = await POST(request("https://evil.example"));

    expect(response.status).toBe(403);
    expect(mocks.searchFormResponsesByContact).not.toHaveBeenCalled();
  });

  it("searches for a signed-in admin", async () => {
    mocks.getCurrentAdminProfile.mockResolvedValue({ id: "admin-1" });
    mocks.searchFormResponsesByContact.mockResolvedValue([]);

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.searchFormResponsesByContact).toHaveBeenCalledWith(
      "0812345678",
    );
  });
});
