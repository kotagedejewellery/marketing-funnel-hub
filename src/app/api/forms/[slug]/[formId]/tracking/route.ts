import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import * as z from "zod";

import { getDatabase } from "@/lib/db/client";
import {
  branches,
  branchPageBuilderLayouts,
  formSubmissions,
  productBranches,
  products,
  siteSettings,
} from "@/lib/db/schema";
import { serverEnv } from "@/lib/env/server";
import {
  loadFormMetaTrackingConfig,
  loadServerMetaTrackingConfig,
} from "@/modules/tracking/branch-meta-config";
import {
  attributionCookieName,
  externalIdCookieName,
  getTrackingContext,
  sessionCookieName,
} from "@/modules/tracking/journey";
import { sendFormMetaCapi } from "@/modules/tracking/meta-capi";
import {
  decryptFormValues,
  hashFormContinuationToken,
} from "@/modules/form-submissions/crypto";
import { canSubmitForm } from "@/modules/form-submissions/rate-limit";
import { pageBuilderBlocksSchema } from "@/modules/page-builder/schema";

export const runtime = "nodejs";

const paramsSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  formId: z.uuid(),
});
const bodySchema = z.discriminatedUnion("stage", [
  z.object({
    stage: z.literal("start"),
    eventId: z.uuid(),
    pagePath: z.string().max(121).optional(),
    fbpBrowserPresent: z.boolean().optional(),
    eventName: z.string().max(100).optional(),
    pixelId: z.string().max(32).nullable().optional(),
    assignmentId: z.uuid().optional(),
  }),
  z.object({
    stage: z.literal("whatsapp").optional(),
    eventId: z.uuid(),
    trackingToken: z.string().regex(/^[A-Za-z0-9_-]{40,128}$/),
    pagePath: z.string().max(121).optional(),
    fbpBrowserPresent: z.boolean().optional(),
    pixelId: z.string().max(32).nullable().optional(),
  }),
]);
const trackedEventSchema = z.object({
  eventId: z.uuid(),
  eventName: z.string().trim().min(1).max(100),
  productCategory: z.string().trim().min(1).max(120),
  branchName: z.string().trim().min(1).max(160),
});
const formSchema = z.object({
  metaMatching: z
    .object({
      emailField: z.string().min(1).max(40).optional(),
      phoneField: z.string().min(1).max(40).optional(),
      firstNameField: z.string().min(1).max(40).optional(),
    })
    .optional(),
  metaConfig: z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("inherit") }),
      z.object({ mode: z.literal("disabled") }),
      z.object({ mode: z.literal("custom"), configId: z.uuid() }),
    ])
    .optional(),
  metaTracking: trackedEventSchema.optional(),
  thankYouMetaTracking: trackedEventSchema.optional(),
  whatsappMetaTracking: trackedEventSchema.optional(),
});

function error(status: number, code: string, message: string) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function logFormDeliveryFailure(formId: string, category: string | undefined) {
  if (category && category !== "delivered") {
    console.error("Meta CAPI form delivery failed", {
      formId,
      provider: "meta_capi",
      category,
    });
  }
}

async function readEventBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function eventPageUrl(
  branchId: string,
  slug: string,
  path: string | undefined,
  origin: string,
) {
  if (path === "/") {
    const [site] = await getDatabase()
      .select({ branchId: siteSettings.defaultLinkBioBranchId })
      .from(siteSettings)
      .limit(1);
    if (site?.branchId === branchId) return `${origin}/`;
  }
  return `${origin}/${slug}`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string; formId: string }> },
) {
  if (
    serverEnv.NEXT_PUBLIC_APP_ENV !== "local" &&
    serverEnv.TRACKING_ENABLED !== "true"
  )
    return Response.json({ ok: true });
  const expectedOrigin = new URL(serverEnv.NEXT_PUBLIC_SITE_URL).origin;
  if (request.headers.get("origin") !== expectedOrigin)
    return error(403, "INVALID_ORIGIN", "Same-origin request required.");
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return error(415, "UNSUPPORTED_MEDIA_TYPE", "JSON is required.");
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success)
    return error(404, "FORM_NOT_FOUND", "Form tidak tersedia.");
  let body: unknown;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 4096)
      return error(413, "BODY_TOO_LARGE", "Event form terlalu besar.");
    const raw = await readEventBody(request);
    if (raw === null)
      return error(413, "BODY_TOO_LARGE", "Event form terlalu besar.");
    body = JSON.parse(raw);
  } catch {
    return error(400, "INVALID_JSON", "Event form tidak valid.");
  }
  const input = bodySchema.safeParse(body);
  if (!input.success)
    return error(422, "INVALID_EVENT", "Event form tidak valid.");

  const db = getDatabase();
  if (input.data.stage === "start") {
    if (!canSubmitForm(request, `tracking:${params.data.formId}`))
      return Response.json({ ok: true });
    const [page] = await db
      .select({
        branchId: branches.id,
        branchName: branches.name,
        blocks: branchPageBuilderLayouts.publishedBlocks,
      })
      .from(branches)
      .innerJoin(
        branchPageBuilderLayouts,
        eq(branchPageBuilderLayouts.branchId, branches.id),
      )
      .where(
        and(
          eq(branches.slug, params.data.slug),
          eq(branches.isActive, true),
          eq(branchPageBuilderLayouts.isPublished, true),
        ),
      )
      .limit(1);
    const blocks = pageBuilderBlocksSchema.safeParse(page?.blocks);
    const form = blocks.success
      ? blocks.data.find(
          (block) =>
            block.type === "form" &&
            block.id === params.data.formId &&
            block.isVisible,
        )
      : undefined;
    if (!page || !form || form.type !== "form" || !form.startMetaEventName) {
      logFormDeliveryFailure(params.data.formId, "published_form_unavailable");
      return Response.json({ ok: true });
    }
    if (
      input.data.eventName !== form.startMetaEventName ||
      input.data.assignmentId !== form.assignmentId
    ) {
      logFormDeliveryFailure(form.id, "published_form_mismatch");
      return Response.json({ ok: true });
    }
    const [assignment] = await db
      .select({ category: products.slug })
      .from(productBranches)
      .innerJoin(products, eq(productBranches.productId, products.id))
      .where(
        and(
          eq(productBranches.id, form.assignmentId),
          eq(productBranches.branchId, page.branchId),
          eq(productBranches.isActive, true),
          eq(products.isActive, true),
        ),
      )
      .limit(1);
    const cookieStore = await cookies();
    const tracking = getTrackingContext(
      cookieStore.get(sessionCookieName)?.value,
      cookieStore.get(attributionCookieName)?.value,
      cookieStore.get(externalIdCookieName)?.value,
    );
    if (!assignment) logFormDeliveryFailure(form.id, "assignment_unavailable");
    else if (!tracking)
      logFormDeliveryFailure(form.id, "tracking_context_missing");
    if (
      assignment &&
      tracking &&
      serverEnv.NEXT_PUBLIC_APP_ENV === "production"
    ) {
      try {
        const config = await loadFormMetaTrackingConfig(
          page.branchId,
          form.id,
          form.metaConfig,
        );
        if (input.data.pixelId !== config.pixelId) {
          logFormDeliveryFailure(form.id, "pixel_mismatch");
          return Response.json({ ok: true });
        }
        const delivery = await sendFormMetaCapi(
          {
            eventId: input.data.eventId,
            eventTime: new Date().toISOString(),
            pageUrl: await eventPageUrl(
              page.branchId,
              params.data.slug,
              input.data.pagePath,
              expectedOrigin,
            ),
            metaEventName: form.startMetaEventName,
            productCategory: assignment.category,
            branchName: page.branchName,
            attribution: tracking.attribution,
          },
          request,
          {
            fbp: cookieStore.get("_fbp")?.value,
            fbc: cookieStore.get("_fbc")?.value,
            externalId: cookieStore.get(externalIdCookieName)?.value,
          },
          config,
        );
        if (config.pixelId) logFormDeliveryFailure(form.id, delivery);
      } catch {
        logFormDeliveryFailure(form.id, "configuration");
      }
    }
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const [submission] = await db
    .select({
      branchId: branches.id,
      formSchema: formSubmissions.formSchema,
      valuesEncrypted: formSubmissions.valuesEncrypted,
    })
    .from(formSubmissions)
    .innerJoin(branches, eq(formSubmissions.branchId, branches.id))
    .where(
      and(
        eq(branches.slug, params.data.slug),
        eq(formSubmissions.formBlockId, params.data.formId),
        eq(
          formSubmissions.continuationTokenHash,
          hashFormContinuationToken(input.data.trackingToken),
        ),
      ),
    )
    .limit(1);
  const snapshot = formSchema.safeParse(submission?.formSchema);
  const metaTracking = snapshot.success
    ? [
        snapshot.data.metaTracking,
        snapshot.data.thankYouMetaTracking,
        snapshot.data.whatsappMetaTracking,
      ].find((event) => event?.eventId === input.data.eventId)
    : null;
  if (
    !submission ||
    !metaTracking ||
    metaTracking.eventId !== input.data.eventId
  ) {
    logFormDeliveryFailure(params.data.formId, "snapshot_or_token_mismatch");
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const cookieStore = await cookies();
  const tracking = getTrackingContext(
    cookieStore.get(sessionCookieName)?.value,
    cookieStore.get(attributionCookieName)?.value,
    cookieStore.get(externalIdCookieName)?.value,
  );
  if (!tracking) {
    logFormDeliveryFailure(params.data.formId, "tracking_context_missing");
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (serverEnv.NEXT_PUBLIC_APP_ENV === "production") {
    try {
      const metaConfig =
        input.data.pixelId === undefined
          ? await loadServerMetaTrackingConfig(submission.branchId)
          : await loadFormMetaTrackingConfig(
              submission.branchId,
              params.data.formId,
              snapshot.success ? snapshot.data.metaConfig : undefined,
            );
      if (
        input.data.pixelId !== undefined &&
        input.data.pixelId !== metaConfig.pixelId
      ) {
        logFormDeliveryFailure(params.data.formId, "pixel_mismatch");
        return Response.json({ ok: true });
      }
      let matchingValues: Record<string, string | boolean> | undefined;
      let decryptionFailed = false;
      if (
        snapshot.success &&
        snapshot.data.metaMatching &&
        submission.valuesEncrypted
      ) {
        try {
          matchingValues = decryptFormValues(submission.valuesEncrypted);
        } catch {
          decryptionFailed = true;
          /* The form event remains best-effort. */
        }
      }
      const delivery = await sendFormMetaCapi(
        {
          eventId: input.data.eventId,
          eventTime: new Date().toISOString(),
          pageUrl: await eventPageUrl(
            submission.branchId,
            params.data.slug,
            input.data.pagePath,
            expectedOrigin,
          ),
          metaEventName: metaTracking.eventName,
          productCategory: metaTracking.productCategory,
          branchName: metaTracking.branchName,
          attribution: tracking.attribution,
        },
        request,
        {
          fbp: cookieStore.get("_fbp")?.value,
          fbc: cookieStore.get("_fbc")?.value,
          externalId: cookieStore.get(externalIdCookieName)?.value,
        },
        metaConfig,
        snapshot.success ? snapshot.data.metaMatching : undefined,
        matchingValues,
        {
          formId: params.data.formId,
          decryptionFailed,
          fbpBrowserPresent: input.data.fbpBrowserPresent,
        },
      );
      if (metaConfig.pixelId)
        logFormDeliveryFailure(params.data.formId, delivery);
    } catch {
      logFormDeliveryFailure(params.data.formId, "configuration");
    }
  }
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
