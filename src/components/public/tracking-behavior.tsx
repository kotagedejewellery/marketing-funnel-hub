"use client";

import { useEffect, useRef } from "react";

import { clientEnv } from "@/lib/env/client";
import type { BrowserMetaTrackingConfig } from "@/modules/tracking/branch-meta-config";
import type { CanonicalEvent } from "@/modules/tracking/event";
import {
  parseMetaCtaEventOverride,
  isFormMetaStandardEvent,
  parseMetaStandardEventName,
  resolveMetaProviderEvent,
} from "@/modules/tracking/meta-event";

export type TrackingContext = Pick<
  CanonicalEvent,
  "anonymousSessionId" | "attribution"
> & { metaExternalId: string | null };

type TrackingProduct = {
  id: string;
  slug: string;
  branches: { id: string; name: string; metaEventName: string | null }[];
};

type TrackingLink = {
  id: string;
  label: string;
  type: "secondary" | "social" | "cta";
  metaEventName: string | null;
};

type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  loaded: boolean;
  version: string;
};

type ProviderWindow = Window & {
  fbq?: Pixel;
  _fbq?: Pixel;
  __kgjMetaPixelIds?: Set<string>;
};

type FormSubmissionEventDetail = {
  eventId: string;
  eventName: string;
  trackingToken?: string;
  formId: string;
  branchSlug: string;
  assignmentId: string;
  productId: string;
  branchId?: string;
  branchName?: string;
  productSlug?: string;
  stage?: "whatsapp" | "start";
  isStandard?: boolean;
  metaConfig?: { mode: "inherit" | "disabled" | "custom"; pixelId?: string };
};

function loadProviderScript(id: string, src: string) {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.append(script);
}

function activateProviders(
  metaPixelId: string | null,
  metaExternalId: string | null,
) {
  if (clientEnv.NEXT_PUBLIC_APP_ENV !== "production" || !metaPixelId)
    return false;
  try {
    const browser = window as ProviderWindow;
    if (!browser.fbq) {
      const pixel = ((...args: unknown[]) => {
        if (pixel.callMethod) pixel.callMethod(...args);
        else pixel.queue.push(args);
      }) as Pixel;
      pixel.queue = [];
      pixel.loaded = true;
      pixel.version = "2.0";
      browser.fbq = pixel;
      browser._fbq = pixel;
      loadProviderScript(
        "kgj-meta-pixel",
        "https://connect.facebook.net/en_US/fbevents.js",
      );
    }
    const initializedIds = (browser.__kgjMetaPixelIds ??= new Set());
    if (!initializedIds.has(metaPixelId)) {
      if (metaExternalId)
        browser.fbq("init", metaPixelId, { external_id: metaExternalId });
      else browser.fbq("init", metaPixelId);
      initializedIds.add(metaPixelId);
    }
    browser.fbq("consent", "grant");
    return true;
  } catch {
    return false;
  }
}

function hasCookie(name: string) {
  return document.cookie
    .split("; ")
    .some((cookie) => cookie.startsWith(`${name}=`));
}

function sendInternalEvent(event: CanonicalEvent, formMetaOverride = false) {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(formMetaOverride && { "X-KGJ-Form-Meta": "separate" }),
      },
      credentials: "same-origin",
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Internal event failure must not change a WhatsApp click.
  }
}

function sendPageViewAfterPixel(event: CanonicalEvent, attempts = 10) {
  if (hasCookie("_fbp") || attempts === 0) {
    sendInternalEvent(event);
    return;
  }
  // shortcut: wait at most 500 ms; a provider outage must not delay PageView indefinitely.
  window.setTimeout(() => sendPageViewAfterPixel(event, attempts - 1), 50);
}

function sendEvent(
  event: CanonicalEvent,
  metaTracking: BrowserMetaTrackingConfig,
  metaExternalId: string | null,
  ctaMetaEventOverride?: string | null,
) {
  const browser = window as ProviderWindow;
  const metaEvent = resolveMetaProviderEvent(
    event,
    metaTracking.whatsappCtaMetaEvent,
    ctaMetaEventOverride,
  );

  const metaPixelActive =
    metaEvent && activateProviders(metaTracking.pixelId, metaExternalId);
  if (metaPixelActive) {
    try {
      browser.fbq!(
        metaEvent.type === "custom" ? "trackSingleCustom" : "trackSingle",
        metaTracking.pixelId,
        metaEvent.name,
        {
          product_category: event.product?.category ?? null,
          branch: event.branch?.name ?? null,
          cta: event.cta,
          source: event.attribution.source,
          campaign: event.attribution.campaign,
          ...(event.eventName === "LinkClick" && {
            link_label: event.link.label,
            link_type: event.link.type,
          }),
        },
        { eventID: event.eventId },
      );
    } catch {
      // Provider failure must not change a WhatsApp click.
    }
  }

  if (event.eventName === "PageView" && metaPixelActive && !hasCookie("_fbp"))
    sendPageViewAfterPixel(event);
  else sendInternalEvent(event);
}

function isFormSubmissionEventDetail(
  value: unknown,
): value is FormSubmissionEventDetail {
  if (!value || typeof value !== "object") return false;
  const detail = value as Record<string, unknown>;
  return (
    typeof detail.eventId === "string" &&
    typeof detail.eventName === "string" &&
    (typeof detail.trackingToken === "string" || detail.stage === "start") &&
    typeof detail.formId === "string" &&
    typeof detail.branchSlug === "string" &&
    typeof detail.assignmentId === "string" &&
    typeof detail.productId === "string"
  );
}

export function TrackingBehavior({
  context,
  products,
  links,
  branch,
  metaTracking,
}: {
  context: TrackingContext;
  products: TrackingProduct[];
  links: TrackingLink[];
  branch: { id: string; name: string };
  metaTracking: BrowserMetaTrackingConfig;
}) {
  const pageViewSent = useRef(false);

  useEffect(() => {
    const root = document.getElementById("main-content");
    if (!root) return;

    const byId = new Map(products.map((product) => [product.id, product]));
    const linksById = new Map(links.map((link) => [link.id, link]));

    function baseEvent() {
      return {
        eventId: crypto.randomUUID(),
        eventTime: new Date().toISOString(),
        anonymousSessionId: context.anonymousSessionId,
        pageUrl: `${window.location.origin}${window.location.pathname}`,
        attribution: context.attribution,
        metadata: {},
      };
    }

    function pageView() {
      if (pageViewSent.current) return;
      pageViewSent.current = true;
      sendEvent(
        {
          ...baseEvent(),
          eventName: "PageView",
          product: null,
          branch: null,
          cta: null,
        },
        metaTracking,
        context.metaExternalId,
      );
    }

    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[data-track]");
      if (!anchor || !root?.contains(anchor)) return;
      const link = linksById.get(anchor.dataset.trackLinkId ?? "");
      if (link) {
        sendEvent(
          {
            ...baseEvent(),
            eventName: "LinkClick",
            product: null,
            branch,
            cta: "link",
            link,
          },
          metaTracking,
          context.metaExternalId,
          link.type === "cta" ? link.metaEventName : null,
        );
        return;
      }
      const productCard = anchor.closest<HTMLElement>(
        "article[data-track-product-id]",
      );
      const product =
        productCard?.dataset.trackProductId &&
        productCard.dataset.trackProductSlug
          ? {
              id: productCard.dataset.trackProductId,
              slug: productCard.dataset.trackProductSlug,
              branches:
                byId.get(productCard.dataset.trackProductId)?.branches ?? [],
            }
          : byId.get(productCard?.dataset.trackProductId ?? "");
      const productBranch =
        product?.branches.find(
          (item) => item.id === anchor.dataset.trackBranchId,
        ) ??
        (productCard?.dataset.trackBranchName && anchor.dataset.trackBranchId
          ? {
              id: anchor.dataset.trackBranchId,
              name: productCard.dataset.trackBranchName,
              metaEventName: null,
            }
          : undefined);
      if (!product || !productBranch) return;
      const contactEvent: CanonicalEvent = {
        ...baseEvent(),
        eventName: "Contact",
        product: { id: product.id, category: product.slug },
        branch: { id: productBranch.id, name: productBranch.name },
        cta: "whatsapp",
      };
      if (anchor.dataset.formMetaOverride === "true") {
        sendInternalEvent(contactEvent, true);
        return;
      }
      sendEvent(
        contactEvent,
        metaTracking,
        context.metaExternalId,
        productCard?.dataset.trackCtaMetaEvent === undefined
          ? productBranch.metaEventName
          : productCard.dataset.trackCtaMetaEvent || null,
      );
    }

    function onFormSubmitted(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail;
      if (!isFormSubmissionEventDetail(detail)) return;
      const eventName = parseMetaCtaEventOverride(detail.eventName);
      if (!eventName) return;
      const product = detail.productSlug
        ? { id: detail.productId, slug: detail.productSlug, branches: [] }
        : byId.get(detail.productId);
      const productBranch =
        product?.branches.find(
          (item) => item.id === (detail.branchId ?? detail.assignmentId),
        ) ??
        (detail.branchId && detail.branchName
          ? {
              id: detail.branchId,
              name: detail.branchName,
              metaEventName: null,
            }
          : undefined);
      if (!product || !productBranch) return;

      const formPixelId =
        detail.metaConfig?.mode === "disabled"
          ? null
          : detail.metaConfig?.mode === "custom"
            ? (detail.metaConfig.pixelId ?? null)
            : metaTracking.pixelId;
      const formPixelActive = activateProviders(
        formPixelId,
        context.metaExternalId,
      );
      if (formPixelActive) {
        try {
          const browser = window as ProviderWindow;
          browser.fbq!(
            parseMetaStandardEventName(eventName) ||
              (detail.isStandard === true && isFormMetaStandardEvent(eventName))
              ? "trackSingle"
              : "trackSingleCustom",
            formPixelId,
            eventName,
            {
              product_category: product.slug,
              branch: productBranch.name,
              cta: "form",
              source: context.attribution.source,
              campaign: context.attribution.campaign,
            },
            { eventID: detail.eventId },
          );
        } catch {
          // Provider failure must not change form success or WhatsApp navigation.
        }
      }
      const pagePath = window.location.pathname;
      const sendFormCapi = () => {
        try {
          void fetch(
            `/api/form-followups/${detail.branchSlug}/${detail.formId}/tracking`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({
                eventId: detail.eventId,
                trackingToken: detail.trackingToken,
                stage: detail.stage,
                pagePath,
                fbpBrowserPresent: hasCookie("_fbp"),
                eventName: detail.eventName,
                pixelId: formPixelId,
                assignmentId: detail.assignmentId,
              }),
              keepalive: true,
            },
          ).catch(() => {});
        } catch {
          // Provider failure must not change form success or WhatsApp navigation.
        }
      };
      if (
        formPixelActive &&
        !hasCookie("_fbp") &&
        detail.stage !== "whatsapp"
      ) {
        let sent = false;
        let timer = 0;
        const flush = () => {
          if (sent) return;
          sent = true;
          window.clearTimeout(timer);
          window.removeEventListener("pagehide", flush);
          document.removeEventListener("visibilitychange", onVisibilityChange);
          sendFormCapi();
        };
        let attempts = 10;
        const wait = () => {
          if (hasCookie("_fbp") || attempts-- <= 0) return flush();
          timer = window.setTimeout(wait, 50);
        };
        const onVisibilityChange = () => {
          if (document.visibilityState === "hidden") flush();
        };
        window.addEventListener("pagehide", flush, { once: true });
        document.addEventListener("visibilitychange", onVisibilityChange);
        wait();
      } else sendFormCapi();
    }

    pageView();
    root.addEventListener("click", onClick);
    window.addEventListener("kgj:form-submitted", onFormSubmitted);

    return () => {
      root.removeEventListener("click", onClick);
      window.removeEventListener("kgj:form-submitted", onFormSubmitted);
    };
  }, [branch, context, links, metaTracking, products]);

  return null;
}
