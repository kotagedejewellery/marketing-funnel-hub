import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  send: vi.fn(),
  config: vi.fn(),
  cookies: vi.fn(),
  branchConfig: vi.fn(),
  decrypt: vi.fn(),
  tracking: vi.fn(() => ({ attribution: {} })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.db }));
vi.mock("@/lib/env/server", () => ({
  serverEnv: {
    NEXT_PUBLIC_SITE_URL: "https://kgj.test",
    NEXT_PUBLIC_APP_ENV: "production",
    TRACKING_ENABLED: "true",
  },
}));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/modules/tracking/branch-meta-config", () => ({
  loadFormMetaTrackingConfig: mocks.config,
  loadServerMetaTrackingConfig: mocks.branchConfig,
}));
vi.mock("@/modules/tracking/meta-capi", () => ({
  sendFormMetaCapi: mocks.send,
}));
vi.mock("@/modules/tracking/journey", () => ({
  attributionCookieName: "a",
  externalIdCookieName: "e",
  sessionCookieName: "s",
  getTrackingContext: mocks.tracking,
}));
vi.mock("@/modules/form-submissions/crypto", () => ({
  hashFormContinuationToken: () => "hash",
  decryptFormValues: mocks.decrypt,
}));
vi.mock("@/modules/form-submissions/rate-limit", () => ({
  canSubmitForm: () => true,
}));
import { POST } from "./route";

const formId = "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
const branchId = "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
const eventId = "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
const context = { params: Promise.resolve({ slug: "pusat", formId }) };
function request(body: string) {
  return new Request("https://kgj.test/api/forms/pusat/x/tracking", {
    method: "POST",
    headers: { origin: "https://kgj.test", "content-type": "application/json" },
    body,
  });
}
function database(rows: unknown[][]) {
  return {
    select: () => {
      const query = {
        from: () => query,
        innerJoin: () => query,
        where: () => query,
        limit: () => Promise.resolve(rows.shift() ?? []),
      };
      return query;
    },
  };
}
describe("Form tracking route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue({ get: () => undefined });
    mocks.tracking.mockReturnValue({ attribution: {} });
    mocks.config.mockResolvedValue({
      pixelId: "123456",
      capiAccessToken: "token",
    });
    mocks.branchConfig.mockResolvedValue({
      pixelId: "123456",
      capiAccessToken: "branch-token",
    });
  });
  it("passes only opted-in response data to server-side matching", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            valuesEncrypted: "encrypted",
            formSchema: {
              metaMatching: { phoneField: "phone" },
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
      ]),
    );
    mocks.decrypt.mockReturnValue({ phone: "08123456789" });
    const response = await POST(
      request(
        JSON.stringify({
          eventId,
          trackingToken: "a".repeat(43),
          pixelId: "123456",
          fbpBrowserPresent: true,
        }),
      ),
      context,
    );
    expect(response.status).toBe(200);
    expect(mocks.send).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      { phoneField: "phone" },
      { phone: "08123456789" },
      { formId, decryptionFailed: false, fbpBrowserPresent: true },
    );
    expect(JSON.stringify(await response.json())).not.toContain("08123456789");
  });
  it("logs only a safe failure category without blocking the visitor", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            formSchema: {
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
      ]),
    );
    mocks.send.mockResolvedValueOnce("authorization");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await POST(
        request(
          JSON.stringify({
            eventId,
            trackingToken: "a".repeat(43),
            pixelId: "123456",
          }),
        ),
        context,
      );
      expect(response.status).toBe(200);
      expect(log).toHaveBeenCalledWith("Meta CAPI form delivery failed", {
        formId,
        provider: "meta_capi",
        category: "authorization",
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain("token");
    } finally {
      log.mockRestore();
    }
  });
  it("records a safe category when the snapshot or token does not match", async () => {
    mocks.db.mockReturnValue(database([[]]));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await POST(
        request(JSON.stringify({ eventId, trackingToken: "a".repeat(43) })),
        context,
      );
      expect(response.status).toBe(200);
      expect(log).toHaveBeenCalledWith("Meta CAPI form delivery failed", {
        formId,
        provider: "meta_capi",
        category: "snapshot_or_token_mismatch",
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain("a".repeat(43));
    } finally {
      log.mockRestore();
    }
  });
  it("records a missing tracking context without sending data", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            formSchema: {
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
      ]),
    );
    mocks.tracking.mockReturnValueOnce(null as never);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await POST(
        request(JSON.stringify({ eventId, trackingToken: "a".repeat(43) })),
        context,
      );
      expect(response.status).toBe(200);
      expect(mocks.send).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith("Meta CAPI form delivery failed", {
        formId,
        provider: "meta_capi",
        category: "tracking_context_missing",
      });
    } finally {
      log.mockRestore();
    }
  });
  it("rejects a streamed oversized body before querying the database", async () => {
    const result = await POST(request("x".repeat(4097)), context);
    expect(result.status).toBe(413);
    expect(mocks.db).not.toHaveBeenCalled();
  });
  it("uses the root URL only when the submission belongs to the default branch", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            formSchema: {
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
        [{ branchId }],
      ]),
    );
    await POST(
      request(
        JSON.stringify({
          eventId,
          trackingToken: "a".repeat(43),
          pixelId: "123456",
          pagePath: "/",
        }),
      ),
      context,
    );
    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({ pageUrl: "https://kgj.test/" }),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      undefined,
      undefined,
      { formId, decryptionFailed: false, fbpBrowserPresent: undefined },
    );
  });
  it("does not send CAPI if the browser Pixel differs from the saved configuration", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            formSchema: {
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
      ]),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await POST(
        request(
          JSON.stringify({
            eventId,
            trackingToken: "a".repeat(43),
            pixelId: "999999",
          }),
        ),
        context,
      );
      expect(mocks.send).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith("Meta CAPI form delivery failed", {
        formId,
        provider: "meta_capi",
        category: "pixel_mismatch",
      });
    } finally {
      log.mockRestore();
    }
  });
  it("continues sending CAPI for a valid pre-deployment browser request", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            formSchema: {
              metaTracking: {
                eventId,
                eventName: "Lead",
                productCategory: "cincin",
                branchName: "Pusat",
              },
            },
          },
        ],
      ]),
    );
    await POST(
      request(JSON.stringify({ eventId, trackingToken: "a".repeat(43) })),
      context,
    );
    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({ eventId, metaEventName: "Lead" }),
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ pixelId: "123456" }),
      undefined,
      undefined,
      { formId, decryptionFailed: false, fbpBrowserPresent: undefined },
    );
  });
  it("ignores a start event from an outdated published Form", async () => {
    mocks.db.mockReturnValue(
      database([
        [
          {
            branchId,
            branchName: "Pusat",
            blocks: [
              {
                id: formId,
                type: "form",
                width: "full",
                isVisible: true,
                title: "Form",
                description: "",
                submitLabel: "Kirim",
                privacyNotice: "Privasi",
                assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                startMetaEventName: "NewEvent",
                fields: [
                  {
                    id: "8f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
                    name: "nama",
                    label: "Nama",
                    type: "text",
                    placeholder: "",
                    help: "",
                    required: true,
                    options: [],
                  },
                ],
              },
            ],
          },
        ],
      ]),
    );
    await POST(
      request(
        JSON.stringify({
          stage: "start",
          eventId,
          eventName: "OldEvent",
          pixelId: "123456",
          assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        }),
      ),
      context,
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
