import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env/server", () => ({
  serverEnv: {
    NEXT_PUBLIC_SITE_URL: "https://kgj.example",
    NEXT_PUBLIC_META_PIXEL_ID: "123456",
    META_CAPI_ACCESS_TOKEN: "test-token-not-for-network",
  },
}));

import {
  formMetaPayload,
  metaPayload,
  sendFormMetaCapi,
  sendMetaCapi,
} from "./meta-capi";

const event = {
  eventId: "a7cb942c-0e0d-465e-8d6a-04569990228b",
  eventName: "Contact" as const,
  eventTime: "2026-09-20T04:30:00.000Z",
  anonymousSessionId: "bdbe6f79-7725-414d-a105-169c9bb5c2fa",
  pageUrl: "https://kgj.example/",
  product: {
    id: "64fc62e9-2aac-40df-bc1c-0ce7b97e94c5",
    category: "wedding-ring",
  },
  branch: { id: "7200491e-ac86-4696-9948-cced9702dbd5", name: "Surabaya" },
  cta: "whatsapp" as const,
  attribution: {
    source: "instagram",
    campaign: "wedding_september",
    utmSource: "instagram",
    utmMedium: "paid_social",
    utmCampaign: "wedding_september",
    utmContent: "video_a",
    utmTerm: null,
  },
  metadata: {},
};
const resolved = {
  product: { id: event.product.id, slug: "wedding-ring" },
  branch: { id: event.branch.id, name: "Surabaya" },
  link: null,
  metaEventName: null,
};
const request = new Request("https://kgj.example/api/events", {
  headers: { "user-agent": "Test Browser", "x-forwarded-for": "203.0.113.1" },
});

describe("Meta CAPI adapter", () => {
  it("classifies provider failures without exposing the response or token", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("secret response", { status: 403 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await sendFormMetaCapi(
        {
          eventId: event.eventId,
          eventTime: event.eventTime,
          pageUrl: event.pageUrl,
          metaEventName: "Lead",
          productCategory: "ring",
          branchName: "Pusat",
          attribution: event.attribution,
        },
        request,
        { fbp: "fb.1.1700000000000.123" },
      );
      expect(result).toBe("authorization");
      expect(JSON.stringify(log.mock.calls)).not.toContain("secret response");
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        "test-token-not-for-network",
      );
    } finally {
      fetchMock.mockRestore();
      log.mockRestore();
    }
  });
  it("reuses the canonical event ID and maps authoritative product and branch context", () => {
    const payload = metaPayload(
      event,
      resolved,
      request,
      {
        fbp: "fb.1.1700000000000.123",
        externalId: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
      },
      "Contact",
    );
    expect(payload?.data[0]).toMatchObject({
      event_name: "Contact",
      event_id: event.eventId,
      action_source: "website",
      user_data: {
        fbp: "fb.1.1700000000000.123",
        external_id: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
        client_user_agent: "Test Browser",
      },
      custom_data: {
        content_category: "wedding-ring",
        branch: "Surabaya",
        cta: "whatsapp",
      },
    });
    expect(JSON.stringify(payload)).not.toContain(event.anonymousSessionId);
  });

  it("does not use an invalid external identifier", () => {
    const payload = metaPayload(
      event,
      resolved,
      request,
      { externalId: "not-a-uuid" },
      "Contact",
    );
    expect(payload?.data[0].user_data).not.toHaveProperty("external_id");
  });

  it("preserves a valid long Meta click identifier", () => {
    const fbc = `fb.1.1700000000000.${"a".repeat(300)}`;
    const payload = metaPayload(event, resolved, request, { fbc }, "Contact");
    expect(payload?.data[0].user_data.fbc).toBe(fbc);
  });

  it("builds a form provider payload without form-answer values", () => {
    const payload = formMetaPayload(
      {
        eventId: event.eventId,
        eventTime: event.eventTime,
        pageUrl: event.pageUrl,
        metaEventName: "Lead",
        productCategory: "wedding-ring",
        branchName: "Surabaya",
        attribution: event.attribution,
      },
      request,
      { fbp: "fb.1.1700000000000.123" },
    );

    expect(payload?.data[0]).toMatchObject({
      event_name: "Lead",
      event_id: event.eventId,
      custom_data: {
        content_category: "wedding-ring",
        branch: "Surabaya",
        cta: "form",
      },
    });
    expect(JSON.stringify(payload)).not.toContain("Nama pelanggan");
  });

  it("hashes only explicitly selected matching fields", () => {
    const formEvent = {
      eventId: event.eventId,
      eventTime: event.eventTime,
      pageUrl: event.pageUrl,
      metaEventName: "Lead",
      productCategory: "ring",
      branchName: "Pusat",
      attribution: event.attribution,
    };
    const values = {
      email: " NADIA@example.com ",
      phone: "08123456789",
      name: "Nadia",
      extra: "private answer",
    };
    const withoutMatching = formMetaPayload(
      formEvent,
      request,
      {},
      null,
      undefined,
      values,
    );
    expect(withoutMatching?.data[0].user_data).not.toHaveProperty("em");
    const payload = formMetaPayload(
      formEvent,
      request,
      {},
      null,
      { emailField: "email", phoneField: "phone", firstNameField: "name" },
      values,
    );
    expect(payload?.data[0].user_data).toMatchObject({
      em: "381179c909adef3a153fc3d3b2450f369fc7ca22fe1322bd1bee3e0bbda76c98",
      ph: "4ae87a9fd91110f0288ac5bea87a099ca5ee72e032908dbf5ee56f9512bbff43",
      fn: "dbaf86dd80e3bcd5fe4bdb15daa4bc47b66e00bddc2c8e5fa988a183d1ce1899",
    });
    expect(JSON.stringify(payload)).not.toContain("NADIA@example.com");
    expect(JSON.stringify(payload)).not.toContain("08123456789");
    expect(JSON.stringify(payload)).not.toContain("private answer");
  });

  it("normalizes international prefixes and first words without accepting arbitrary text as phone", () => {
    const formEvent = {
      eventId: event.eventId,
      eventTime: event.eventTime,
      pageUrl: event.pageUrl,
      metaEventName: "Lead",
      productCategory: "ring",
      branchName: "Pusat",
      attribution: event.attribution,
    };
    const matching = { phoneField: "phone", firstNameField: "name" };
    const payload = (phone: string, name: string) =>
      formMetaPayload(formEvent, request, {}, null, matching, { phone, name })
        ?.data[0].user_data;
    expect(payload("0065 8123 4567", "Nadia Putri")?.ph).toBe(
      payload("+65 8123 4567", "Nadia")?.ph,
    );
    expect(payload("0065 8123 4567", "Nadia Putri")?.fn).toBe(
      payload("+65 8123 4567", "Nadia")?.fn,
    );
    expect(payload("catatan 08123456789", "Nadia")?.ph).toBeUndefined();
  });

  it("normalizes punctuation in names and rejects invalid browser cookies", () => {
    const formEvent = {
      eventId: event.eventId,
      eventTime: event.eventTime,
      pageUrl: event.pageUrl,
      metaEventName: "Lead",
      productCategory: "ring",
      branchName: "Pusat",
      attribution: event.attribution,
    };
    const data = (name: string, fbp: string) =>
      formMetaPayload(
        formEvent,
        request,
        { fbp },
        null,
        { firstNameField: "name" },
        { name },
      )?.data[0].user_data;
    expect(data("Anne-Marie Putri", "broken")?.fn).toBe(
      data("Annemarie", "broken")?.fn,
    );
    expect(data("Anne-Marie Putri", "broken")?.fn).toBeDefined();
    expect(data("Anne-Marie Putri", "broken")?.fbp).toBeUndefined();
    expect(data("O?Neil Putri", "fb.1.1700000000000.123")?.fn).toBe(
      data("Oneil", "broken")?.fn,
    );
    expect(data("Nadia123", "broken")?.fn).toBeUndefined();
  });

  it("logs only safe status for form matching diagnostics", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendFormMetaCapi(
        {
          eventId: event.eventId,
          eventTime: event.eventTime,
          pageUrl: event.pageUrl,
          metaEventName: "Lead",
          productCategory: "ring",
          branchName: "Pusat",
          attribution: event.attribution,
        },
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: "123",
          capiAccessToken: "secret-token",
          whatsappCtaMetaEvent: null,
        },
        { phoneField: "phone", emailField: "email" },
        { phone: "08123456789", email: "invalid" },
        { formId: "form-1", decryptionFailed: false },
      );
      expect(info).toHaveBeenCalledWith(
        "Meta CAPI form diagnostic",
        expect.objectContaining({
          formId: "form-1",
          payloadPhone: "present",
          payloadEmail: "invalid",
          payloadFbp: true,
          fbpServerStatus: "valid",
          fbpBrowserPresent: "unknown",
          payloadFbc: false,
          httpResult: "success",
        }),
      );
      expect(JSON.stringify(info.mock.calls)).not.toContain("08123456789");
      expect(JSON.stringify(info.mock.calls)).not.toContain("secret-token");
      expect(JSON.stringify(info.mock.calls)).not.toContain(
        "fb.1.1700000000000.123",
      );
    } finally {
      info.mockRestore();
      fetchMock.mockRestore();
    }
  });

  it("distinguishes missing and invalid matching data without logging the values", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      const formEvent = {
        eventId: event.eventId,
        eventTime: event.eventTime,
        pageUrl: event.pageUrl,
        metaEventName: "Lead",
        productCategory: "ring",
        branchName: "Pusat",
        attribution: event.attribution,
      };
      const config = {
        pixelId: "123",
        capiAccessToken: "secret-token",
        whatsappCtaMetaEvent: null,
      };
      await sendFormMetaCapi(
        formEvent,
        request,
        { fbp: "bad-cookie" },
        config,
        { firstNameField: "name" },
        { name: "Name123" },
        { formId: "form-1", decryptionFailed: false, fbpBrowserPresent: true },
      );
      expect(info).toHaveBeenLastCalledWith(
        "Meta CAPI form diagnostic",
        expect.objectContaining({
          payloadFirstName: "invalid",
          fbpServerStatus: "invalid",
          fbpBrowserPresent: true,
          payloadFbp: false,
        }),
      );
      await sendFormMetaCapi(
        formEvent,
        request,
        {},
        config,
        { firstNameField: "name" },
        { name: "" },
        { formId: "form-1", decryptionFailed: false, fbpBrowserPresent: false },
      );
      expect(info).toHaveBeenLastCalledWith(
        "Meta CAPI form diagnostic",
        expect.objectContaining({
          payloadFirstName: "missing",
          fbpServerStatus: "missing",
          fbpBrowserPresent: false,
        }),
      );
      expect(JSON.stringify(info.mock.calls)).not.toContain("Name123");
      expect(JSON.stringify(info.mock.calls)).not.toContain("bad-cookie");
    } finally {
      info.mockRestore();
      fetchMock.mockRestore();
    }
  });

  it("does not send when there is no approved matching data", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      const emptyRequest = new Request("https://kgj.example/api/events");
      await sendMetaCapi(event, resolved, emptyRequest, {});
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("does not fall back to global CAPI after a branch disables Meta", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendMetaCapi(
        event,
        resolved,
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: null,
          whatsappCtaMetaEvent: null,
          capiAccessToken: null,
        },
      );
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("always maps a page load to Meta PageView", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    const pageView = {
      ...event,
      eventName: "PageView" as const,
      product: null,
      branch: null,
      cta: null,
    };
    try {
      await sendMetaCapi(
        pageView,
        { product: null, branch: null, link: null, metaEventName: null },
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: "123456",
          whatsappCtaMetaEvent: "Lead",
          capiAccessToken: "test-token-not-for-network",
        },
      );

      const requestBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as { data: Array<{ event_id: string; event_name: string }> };
      expect(requestBody.data[0]).toMatchObject({
        event_id: pageView.eventId,
        event_name: "PageView",
      });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("maps a WhatsApp Contact to the selected CAPI event", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendMetaCapi(
        event,
        resolved,
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: "123456",
          whatsappCtaMetaEvent: "AddPaymentInfo",
          capiAccessToken: "test-token-not-for-network",
        },
      );

      const requestBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as { data: Array<{ event_id: string; event_name: string }> };
      expect(requestBody.data[0]).toMatchObject({
        event_id: event.eventId,
        event_name: "AddPaymentInfo",
      });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("uses the authoritative CTA-specific custom event for CAPI", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendMetaCapi(
        event,
        { ...resolved, metaEventName: "CTA_Konsultasi_Premium" },
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: "123456",
          whatsappCtaMetaEvent: "Lead",
          capiAccessToken: "test-token-not-for-network",
        },
      );

      const requestBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as { data: Array<{ event_id: string; event_name: string }> };
      expect(requestBody.data[0]).toMatchObject({
        event_id: event.eventId,
        event_name: "CTA_Konsultasi_Premium",
      });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("adds an optional branch test code only to the CAPI payload", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendMetaCapi(
        event,
        resolved,
        request,
        { fbp: "fb.1.1700000000000.123" },
        {
          pixelId: "123456",
          whatsappCtaMetaEvent: "Contact",
          capiAccessToken: "test-token-not-for-network",
          capiTestEventCode: "TEST123",
        },
      );

      const requestBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as { test_event_code?: string };
      expect(requestBody.test_event_code).toBe("TEST123");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("uses the Pixel ID as the global CAPI data source", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await sendMetaCapi(event, resolved, request, {
        fbp: "fb.1.1700000000000.123",
      });

      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        "https://graph.facebook.com/v26.0/123456/events",
      );
    } finally {
      fetchMock.mockRestore();
    }
  });
});
