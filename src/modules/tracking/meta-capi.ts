import "server-only";

import { isIP } from "node:net";
import { createHash } from "node:crypto";
import * as z from "zod";

import { serverEnv } from "@/lib/env/server";
import type { ServerMetaTrackingConfig } from "@/modules/tracking/branch-meta-config";
import type { CanonicalEvent } from "@/modules/tracking/event";
import { resolveMetaProviderEvent } from "@/modules/tracking/meta-event";
import type { resolveEventContext } from "@/modules/tracking/store";

type ResolvedContext = NonNullable<
  Awaited<ReturnType<typeof resolveEventContext>>
>;
type MetaCookieValues = { fbp?: string; fbc?: string; externalId?: string };
type MetaPayload = {
  test_event_code?: string;
  data: Array<{
    event_name: string;
    event_id: string;
    event_time: number;
    action_source: string;
    event_source_url: string;
    user_data: Record<string, string>;
    custom_data: Record<string, string | null>;
  }>;
};

export type FormMetaEvent = {
  eventId: string;
  eventTime: string;
  pageUrl: string;
  metaEventName: string;
  productCategory: string;
  branchName: string;
  attribution: CanonicalEvent["attribution"];
};

function metaUserData(request: Request, cookieValues: MetaCookieValues) {
  const forwardedIp = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const userAgent = request.headers.get("user-agent");
  return {
    ...(forwardedIp &&
      isIP(forwardedIp) > 0 && { client_ip_address: forwardedIp }),
    ...(userAgent &&
      userAgent.length <= 512 && { client_user_agent: userAgent }),
    ...(cookieValues.fbp &&
      cookieValues.fbp.length <= 200 &&
      /^fb\.\d+\.\d{10,16}\.\d+$/.test(cookieValues.fbp) && {
        fbp: cookieValues.fbp,
      }),
    ...(cookieValues.fbc &&
      cookieValues.fbc.length <= 540 && { fbc: cookieValues.fbc }),
    ...(z.uuid().safeParse(cookieValues.externalId).success && {
      external_id: cookieValues.externalId,
    }),
  };
}

export function metaPayload(
  event: CanonicalEvent,
  resolved: ResolvedContext,
  request: Request,
  cookieValues: MetaCookieValues,
  metaEventName: string,
  testEventCode?: string | null,
) {
  const userData = metaUserData(request, cookieValues);
  if (Object.keys(userData).length === 0) return null;

  return {
    ...(testEventCode && { test_event_code: testEventCode }),
    data: [
      {
        event_name: metaEventName,
        event_id: event.eventId,
        event_time: Math.floor(Date.parse(event.eventTime) / 1000),
        action_source: "website",
        event_source_url:
          event.pageUrl ??
          new URL("/", serverEnv.NEXT_PUBLIC_SITE_URL).toString(),
        user_data: userData,
        custom_data: {
          ...(resolved.product && { content_category: resolved.product.slug }),
          ...(resolved.branch && { branch: resolved.branch.name }),
          ...(event.cta && { cta: event.cta }),
          ...(event.eventName === "LinkClick" && {
            link_label: event.link.label,
            link_type: event.link.type,
          }),
          ...(event.attribution.utmSource && {
            utm_source: event.attribution.utmSource,
          }),
          ...(event.attribution.utmCampaign && {
            utm_campaign: event.attribution.utmCampaign,
          }),
        },
      },
    ],
  };
}

export function formMetaPayload(
  event: FormMetaEvent,
  request: Request,
  cookieValues: MetaCookieValues,
  testEventCode?: string | null,
  matching?: {
    emailField?: string;
    phoneField?: string;
    firstNameField?: string;
  },
  values?: Record<string, string | boolean>,
) {
  const userData = {
    ...metaUserData(request, cookieValues),
    ...formMatchingData(matching, values),
  };
  if (Object.keys(userData).length === 0) return null;
  return {
    ...(testEventCode && { test_event_code: testEventCode }),
    data: [
      {
        event_name: event.metaEventName,
        event_id: event.eventId,
        event_time: Math.floor(Date.parse(event.eventTime) / 1000),
        action_source: "website",
        event_source_url: event.pageUrl,
        user_data: userData,
        custom_data: {
          content_category: event.productCategory,
          branch: event.branchName,
          cta: "form",
          ...(event.attribution.utmSource && {
            utm_source: event.attribution.utmSource,
          }),
          ...(event.attribution.utmCampaign && {
            utm_campaign: event.attribution.utmCampaign,
          }),
        },
      },
    ],
  };
}

function formMatchingData(
  matching?: {
    emailField?: string;
    phoneField?: string;
    firstNameField?: string;
  },
  values?: Record<string, string | boolean>,
) {
  const read = (field?: string) =>
    field && typeof values?.[field] === "string"
      ? (values[field] as string).trim().toLowerCase()
      : "";
  const email = read(matching?.emailField);
  const rawPhone = read(matching?.phoneField);
  let phone = /^\+?[0-9() -]{7,25}$/.test(rawPhone)
    ? rawPhone.replace(/[^0-9]/g, "")
    : "";
  if (phone.startsWith("00")) phone = phone.slice(2);
  else if (phone.startsWith("0")) phone = `62${phone.slice(1)}`;
  else if (!rawPhone.startsWith("+") && !phone.startsWith("62")) phone = "";
  const firstName = (
    read(matching?.firstNameField).split(/\s+/)[0] ?? ""
  ).normalize("NFC");
  const validFirstName =
    /^\p{L}[\p{L}\p{M}]*(?:[-'?]\p{L}[\p{L}\p{M}]*)*$/u.test(firstName)
      ? firstName.replace(/[-'?]/g, "")
      : "";
  const hash = (value: string) =>
    createHash("sha256").update(value).digest("hex");
  return {
    ...(/^\S+@\S+\.\S+$/.test(email) && { em: hash(email) }),
    ...(/^[1-9][0-9]{6,14}$/.test(phone) && { ph: hash(phone) }),
    ...(validFirstName && { fn: hash(validFirstName) }),
  };
}

async function deliverMetaPayload(
  payload: MetaPayload,
  dataSourceId: string,
  accessToken: string,
  eventId: string,
) {
  const endpoint = `https://graph.facebook.com/v26.0/${dataSourceId}/events`;
  let failure:
    "rejected" | "authorization" | "rate_limit" | "service" | "network" =
    "network";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(1500),
        cache: "no-store",
      });
      if (response.ok) return "delivered" as const;
      failure =
        response.status === 401 || response.status === 403
          ? "authorization"
          : response.status === 429
            ? "rate_limit"
            : response.status >= 500
              ? "service"
              : "rejected";
      if (response.status < 500 && response.status !== 429) break;
    } catch {
      failure = "network";
      // One bounded retry uses the same event ID. Provider failure is best-effort.
    }
  }
  console.error("Meta CAPI delivery failed", {
    eventId,
    provider: "meta_capi",
    category: failure,
  });
  return failure;
}

export async function sendMetaCapi(
  event: CanonicalEvent,
  resolved: ResolvedContext,
  request: Request,
  cookieValues: MetaCookieValues,
  config?: ServerMetaTrackingConfig,
) {
  const dataSourceId = config
    ? config.pixelId
    : serverEnv.NEXT_PUBLIC_META_PIXEL_ID;
  const accessToken = config
    ? config.capiAccessToken
    : serverEnv.META_CAPI_ACCESS_TOKEN;

  if (!dataSourceId || !accessToken) return;

  const metaEvent = resolveMetaProviderEvent(
    event,
    config?.whatsappCtaMetaEvent ?? null,
    resolved.metaEventName,
  );

  const payload = metaPayload(
    event,
    resolved,
    request,
    cookieValues,
    metaEvent.name,
    config?.capiTestEventCode,
  );
  if (!payload) return;
  await deliverMetaPayload(payload, dataSourceId, accessToken, event.eventId);
}

export async function sendFormMetaCapi(
  event: FormMetaEvent,
  request: Request,
  cookieValues: MetaCookieValues,
  config?: ServerMetaTrackingConfig,
  matching?: {
    emailField?: string;
    phoneField?: string;
    firstNameField?: string;
  },
  values?: Record<string, string | boolean>,
  diagnostic?: {
    formId: string;
    decryptionFailed: boolean;
    fbpBrowserPresent?: boolean;
  },
) {
  const dataSourceId = config
    ? config.pixelId
    : serverEnv.NEXT_PUBLIC_META_PIXEL_ID;
  const accessToken = config
    ? config.capiAccessToken
    : serverEnv.META_CAPI_ACCESS_TOKEN;
  const payload = formMetaPayload(
    event,
    request,
    cookieValues,
    config?.capiTestEventCode,
    matching,
    values,
  );
  const result =
    !dataSourceId || !accessToken
      ? ("not_configured" as const)
      : !payload
        ? ("missing_context" as const)
        : await deliverMetaPayload(
            payload,
            dataSourceId,
            accessToken,
            event.eventId,
          );
  if (diagnostic) {
    const userData = payload?.data[0].user_data;
    const matchingStatus = (
      field: string | undefined,
      value: string | undefined,
    ) =>
      !field
        ? "not_configured"
        : diagnostic.decryptionFailed
          ? "decrypt_failed"
          : value
            ? "present"
            : typeof values?.[field] !== "string" ||
                !(values[field] as string).trim()
              ? "missing"
              : "invalid";
    console.info("Meta CAPI form diagnostic", {
      formId: diagnostic.formId,
      eventId: event.eventId,
      httpResult: result === "delivered" ? "success" : result,
      payloadEmail: matchingStatus(matching?.emailField, userData?.em),
      payloadPhone: matchingStatus(matching?.phoneField, userData?.ph),
      payloadFirstName: matchingStatus(matching?.firstNameField, userData?.fn),
      fbpBrowserPresent: diagnostic.fbpBrowserPresent ?? "unknown",
      fbpServerStatus: !cookieValues.fbp
        ? "missing"
        : userData?.fbp
          ? "valid"
          : "invalid",
      payloadFbp: Boolean(userData?.fbp),
      payloadFbc: Boolean(userData?.fbc),
    });
  }
  return result;
}
