import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  getAdminForApi: vi.fn(),
  prepareFormSheet: vi.fn(),
}));
vi.mock("@/lib/env/server", () => ({
  serverEnv: { NEXT_PUBLIC_SITE_URL: "https://kgj.test" },
}));
vi.mock("@/modules/admin/access", () => ({
  getAdminForApi: mocks.getAdminForApi,
  adminSessionExpiredResponse: () =>
    Response.json({ ok: false }, { status: 401 }),
}));
vi.mock("@/modules/form-submissions/sheet-setup", () => ({
  prepareFormSheet: mocks.prepareFormSheet,
}));
import { POST } from "./route";

const payload = {
  spreadsheetId: "12345678901234567890",
  sheetName: "Form",
  fingerprint: "fingerprint",
  headers: [{ column: "A", label: "Nama" }],
  retiredColumns: [],
};

describe("POST Google Sheets setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminForApi.mockResolvedValue({ id: "admin-1" });
  });
  it("rejects another origin before accessing the sheet", async () => {
    const response = await POST(
      new Request("https://kgj.test/api/admin/forms/google-sheets/setup", {
        method: "POST",
        headers: { origin: "https://elsewhere.test" },
        body: JSON.stringify(payload),
      }),
    );
    expect(response.status).toBe(403);
    expect(mocks.prepareFormSheet).not.toHaveBeenCalled();
  });
  it("requires an admin before preparing headers", async () => {
    mocks.getAdminForApi.mockResolvedValueOnce(null);
    const response = await POST(
      new Request("https://kgj.test/api/admin/forms/google-sheets/setup", {
        method: "POST",
        headers: { origin: "https://kgj.test" },
        body: JSON.stringify(payload),
      }),
    );
    expect(response.status).toBe(401);
    expect(mocks.prepareFormSheet).not.toHaveBeenCalled();
  });
  it("reports a sanitized conflict", async () => {
    mocks.prepareFormSheet.mockResolvedValue({
      ok: false,
      code: "header_conflict",
    });
    const response = await POST(
      new Request("https://kgj.test/api/admin/forms/google-sheets/setup", {
        method: "POST",
        headers: { origin: "https://kgj.test" },
        body: JSON.stringify(payload),
      }),
    );
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      code: "header_conflict",
    });
  });
});
