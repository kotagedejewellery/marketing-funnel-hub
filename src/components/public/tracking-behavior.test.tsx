import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_APP_ENV: "production" },
}));

import { TrackingBehavior } from "./tracking-behavior";

const eventId = "7d82e63e-16dd-4f36-8eb4-ea9f008f3f01";
const pixel = vi.fn();

beforeEach(() => {
  vi.stubGlobal("crypto", { randomUUID: () => eventId });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  document.cookie = "_fbp=fb.1.test; path=/";
  Object.assign(window, { fbq: pixel, _fbq: pixel });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as Window & { fbq?: unknown; _fbq?: unknown }).fbq;
  delete (window as Window & { fbq?: unknown; _fbq?: unknown })._fbq;
  delete (window as Window & { __kgjMetaPixelIds?: unknown }).__kgjMetaPixelIds;
  document.cookie = "_fbp=; max-age=0; path=/";
});

describe("TrackingBehavior", () => {
  it("continues Form CAPI tracking when Pixel initialization throws", () => {
    pixel.mockImplementation(() => {
      throw new Error("pixel blocked");
    });
    render(
      <main id="main-content">
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: null,
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[
            {
              id: "product-1",
              slug: "cincin",
              branches: [
                { id: "branch-1", name: "Pusat", metaEventName: null },
              ],
            },
          ]}
          links={[]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Contact" }}
        />
      </main>,
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Lead",
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
        },
      }),
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/tracking"),
      expect.objectContaining({ method: "POST" }),
    );
    pixel.mockReset();
  });
  it("waits briefly for fbp for Form events and flushes on pagehide", () => {
    vi.useFakeTimers();
    document.cookie = "_fbp=; max-age=0; path=/";
    render(
      <main id="main-content">
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: null,
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[
            {
              id: "product-1",
              slug: "cincin",
              branches: [
                { id: "branch-1", name: "Pusat", metaEventName: null },
              ],
            },
          ]}
          links={[]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Contact" }}
        />
      </main>,
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Lead",
          trackingToken: "tracking-token",
          formId: "form-1",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
        },
      }),
    );
    const trackingCalls = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => String(url).includes("/tracking"));
    expect(trackingCalls()).toHaveLength(0);
    const initialPath = window.location.pathname;
    window.history.pushState({}, "", "/other-page");
    window.dispatchEvent(new Event("pagehide"));
    expect(trackingCalls()).toHaveLength(1);
    expect(JSON.parse(String(trackingCalls()[0][1]?.body)).pagePath).toBe(
      initialPath,
    );
    window.history.replaceState({}, "", initialPath);
    vi.advanceTimersByTime(600);
    expect(trackingCalls()).toHaveLength(1);
    const send = (stage?: "whatsapp") =>
      window.dispatchEvent(
        new CustomEvent("kgj:form-submitted", {
          detail: {
            eventId,
            eventName: "Lead",
            trackingToken: "tracking-token",
            formId: "form-1",
            branchSlug: "pusat",
            assignmentId: "branch-1",
            productId: "product-1",
            stage,
          },
        }),
      );
    send();
    document.cookie = "_fbp=fb.1.new; path=/";
    vi.advanceTimersByTime(50);
    expect(trackingCalls()).toHaveLength(2);
    document.cookie = "_fbp=; max-age=0; path=/";
    send();
    vi.advanceTimersByTime(500);
    expect(trackingCalls()).toHaveLength(3);
    send("whatsapp");
    expect(trackingCalls()).toHaveLength(4);
    send();
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(trackingCalls()).toHaveLength(5);
    vi.advanceTimersByTime(500);
    expect(trackingCalls()).toHaveLength(5);
    visibility.mockRestore();
    vi.useRealTimers();
  });

  it("always sends PageView when a Link Bio opens", () => {
    render(
      <main id="main-content">
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[]}
          links={[]}
          branch={{ id: "f323c0b8-69eb-49fd-9048-fefea8e7c4d0", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Lead" }}
        />
      </main>,
    );

    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "123456",
      "PageView",
      expect.objectContaining({ cta: null }),
      { eventID: eventId },
    );
    expect(pixel).toHaveBeenCalledWith("init", "123456", {
      external_id: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
    });
  });

  it("sends the selected Meta event for a WhatsApp CTA while storing Contact", () => {
    const { getByRole } = render(
      <main id="main-content">
        <article data-track-product-id="product-1">
          <a
            href="https://wa.me/628123456789"
            data-track="whatsapp"
            data-track-branch-id="branch-1"
            onClick={(event) => event.preventDefault()}
          >
            WhatsApp
          </a>
        </article>
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[
            {
              id: "product-1",
              slug: "wedding-ring",
              branches: [
                { id: "branch-1", name: "Pusat", metaEventName: null },
              ],
            },
          ]}
          links={[]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{
            pixelId: "123456",
            whatsappCtaMetaEvent: "AddPaymentInfo",
          }}
        />
      </main>,
    );

    fireEvent.click(getByRole("link", { name: "WhatsApp" }));

    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "123456",
      "AddPaymentInfo",
      expect.objectContaining({ cta: "whatsapp" }),
      { eventID: eventId },
    );
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/events",
      expect.objectContaining({
        body: expect.stringContaining('"eventName":"Contact"'),
      }),
    );
  });

  it("sends a CTA-specific custom event to Pixel while keeping Contact internal", () => {
    const { getByRole } = render(
      <main id="main-content">
        <article
          data-track-product-id="product-1"
          data-track-product-slug="wedding-ring"
          data-track-branch-name="Pusat"
        >
          <a
            href="https://wa.me/628123456789"
            data-track="whatsapp"
            data-track-branch-id="branch-1"
            onClick={(event) => event.preventDefault()}
          >
            WhatsApp custom
          </a>
        </article>
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: null,
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[
            {
              id: "product-1",
              slug: "wedding-ring",
              branches: [
                {
                  id: "branch-1",
                  name: "Pusat",
                  metaEventName: "CTA_Konsultasi",
                },
              ],
            },
          ]}
          links={[]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Lead" }}
        />
      </main>,
    );

    fireEvent.click(getByRole("link", { name: "WhatsApp custom" }));

    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingleCustom",
      "123456",
      "CTA_Konsultasi",
      expect.objectContaining({ cta: "whatsapp" }),
      { eventID: eventId },
    );
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/events",
      expect.objectContaining({
        body: expect.stringContaining('"eventName":"Contact"'),
      }),
    );
  });

  it("sends the selected form event without creating an internal Contact", () => {
    render(
      <main id="main-content">
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: null,
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[
            {
              id: "product-1",
              slug: "wedding-ring",
              branches: [
                { id: "branch-1", name: "Pusat", metaEventName: null },
              ],
            },
          ]}
          links={[]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Contact" }}
        />
      </main>,
    );

    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Lead",
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "assignment-1",
          branchId: "branch-1",
          productId: "product-1",
        },
      }),
    );

    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "123456",
      "Lead",
      expect.objectContaining({ cta: "form" }),
      { eventID: eventId },
    );
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/form-followups/pusat/3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4/tracking",
      expect.objectContaining({
        method: "POST",
        keepalive: true,
        body: JSON.stringify({
          eventId,
          trackingToken: "tracking-token",
          pagePath: window.location.pathname,
          fbpBrowserPresent: true,
          eventName: "Lead",
          pixelId: "123456",
          assignmentId: "assignment-1",
        }),
      }),
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Schedule",
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
        },
      }),
    );
    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingleCustom",
      "123456",
      "Schedule",
      expect.any(Object),
      { eventID: eventId },
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Schedule",
          isStandard: true,
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
        },
      }),
    );
    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "123456",
      "Schedule",
      expect.any(Object),
      { eventID: eventId },
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Contact",
          stage: "start",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
        },
      }),
    );
    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "123456",
      "Contact",
      expect.any(Object),
      { eventID: eventId },
    );
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Lead",
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
          metaConfig: { mode: "custom", pixelId: "987654" },
        },
      }),
    );
    expect(pixel).toHaveBeenLastCalledWith(
      "trackSingle",
      "987654",
      "Lead",
      expect.any(Object),
      { eventID: eventId },
    );
    const calls = pixel.mock.calls.length;
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          eventId,
          eventName: "Lead",
          trackingToken: "tracking-token",
          formId: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          branchSlug: "pusat",
          assignmentId: "branch-1",
          productId: "product-1",
          metaConfig: { mode: "disabled" },
        },
      }),
    );
    expect(pixel).toHaveBeenCalledTimes(calls);
  });

  it("waits no more than 500 ms for the first _fbp before sending PageView", () => {
    vi.useFakeTimers();
    document.cookie = "_fbp=; max-age=0; path=/";

    render(
      <main id="main-content">
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: "2ad5c767-2f2c-4d45-a790-b3ddc47e9d16",
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[]}
          links={[]}
          branch={{ id: "f323c0b8-69eb-49fd-9048-fefea8e7c4d0", name: "Pusat" }}
          metaTracking={{ pixelId: "123456", whatsappCtaMetaEvent: "Lead" }}
        />
      </main>,
    );

    expect(fetch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(fetch).toHaveBeenCalledWith(
      "/api/events",
      expect.objectContaining({
        body: expect.stringContaining('"eventName":"PageView"'),
      }),
    );
    vi.useRealTimers();
  });

  it("records a custom CTA as LinkClick rather than Contact", () => {
    const { getByRole } = render(
      <main id="main-content">
        <a
          href="https://example.com/catalog"
          data-track="link"
          data-track-link-id="link-1"
          onClick={(event) => event.preventDefault()}
        >
          Lihat katalog
        </a>
        <TrackingBehavior
          context={{
            anonymousSessionId: "3e29fb31-6d56-44b5-ad41-a8e97ac7281a",
            metaExternalId: null,
            attribution: {
              source: null,
              campaign: null,
              utmSource: null,
              utmMedium: null,
              utmCampaign: null,
              utmContent: null,
              utmTerm: null,
            },
          }}
          products={[]}
          links={[
            {
              id: "link-1",
              label: "Lihat katalog",
              type: "cta",
              metaEventName: null,
            },
          ]}
          branch={{ id: "branch-1", name: "Pusat" }}
          metaTracking={{ pixelId: null, whatsappCtaMetaEvent: "Contact" }}
        />
      </main>,
    );

    fireEvent.click(getByRole("link", { name: "Lihat katalog" }));

    expect(fetch).toHaveBeenLastCalledWith(
      "/api/events",
      expect.objectContaining({
        body: expect.stringContaining('"eventName":"LinkClick"'),
      }),
    );
  });
});
