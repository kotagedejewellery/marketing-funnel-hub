"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { PageBuilderBlock } from "@/modules/page-builder/schema";
import type { PublicContent } from "@/modules/public-content/data";

type FormBlock = Extract<PageBuilderBlock, { type: "form" }>;
type FormTrackingContext = {
  assignmentId: string;
  branchId: string;
  branchName: string;
  productId: string;
  productSlug: string;
  ctaMetaEvent?: string | null;
};

export function BuilderForm({
  block,
  branchSlug,
  product,
}: {
  block: FormBlock;
  branchSlug: string;
  product: PublicContent["products"][number];
}) {
  const [message, setMessage] = useState("");
  const [destination, setDestination] = useState<{
    url: string;
    label: string;
    continuationToken: string | null;
    suppressDefaultMeta: boolean;
    tracking: FormTrackingContext;
  } | null>(null);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const thankYouDialogRef = useRef<HTMLDialogElement>(null);
  const redirectTimerRef = useRef<number | null>(null);
  const thankYouEventRef = useRef<{
    eventId: string;
    eventName: string;
    trackingToken: string;
  } | null>(null);
  const whatsappEventRef = useRef<{
    eventId: string;
    eventName: string;
    trackingToken: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const startedRef = useRef(false);
  const metaConfigRef = useRef(block.metaConfig);
  const formBranch = product.branches.find((item) => item.slug === branchSlug);
  const trackingRef = useRef<FormTrackingContext>({
    assignmentId: block.assignmentId,
    branchId: formBranch?.id ?? block.assignmentId,
    branchName: formBranch?.name ?? "",
    productId: product.id,
    productSlug: product.slug,
    ctaMetaEvent: formBranch?.metaEventName ?? null,
  });

  const sendWhatsappEvent = useCallback(() => {
    const event = whatsappEventRef.current;
    if (!event) return;
    whatsappEventRef.current = null;
    window.dispatchEvent(
      new CustomEvent("kgj:form-submitted", {
        detail: {
          ...event,
          stage: "whatsapp",
          formId: block.id,
          branchSlug,
          ...trackingRef.current,
          metaConfig: metaConfigRef.current,
        },
      }),
    );
  }, [block.id, branchSlug]);

  useEffect(() => {
    if (!thankYouOpen || !thankYouDialogRef.current?.showModal) return;
    if (!thankYouDialogRef.current.open) thankYouDialogRef.current.showModal();
    const event = thankYouEventRef.current;
    if (event) {
      thankYouEventRef.current = null;
      window.dispatchEvent(
        new CustomEvent("kgj:form-submitted", {
          detail: {
            ...event,
            formId: block.id,
            branchSlug,
            ...trackingRef.current,
            metaConfig: metaConfigRef.current,
          },
        }),
      );
    }
  }, [thankYouOpen, block.id, branchSlug]);

  useEffect(() => {
    if (!block.autoWhatsapp || !destination) return;
    redirectTimerRef.current = window.setTimeout(() => {
      redirectTimerRef.current = null;
      sendWhatsappEvent();
      window.location.assign(destination.url);
    }, 1500);
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [block.autoWhatsapp, destination, sendWhatsappEvent]);

  async function submit(formData: FormData) {
    setPending(true);
    setMessage("");
    const values = Object.fromEntries(
      block.fields.map((field) => [
        field.name,
        field.type === "checkbox"
          ? formData.get(field.name) === "on"
          : String(formData.get(field.name) ?? ""),
      ]),
    );
    try {
      const response = await fetch(`/api/forms/${branchSlug}/${block.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values,
          website: String(formData.get("website") ?? ""),
        }),
      });
      const result = (await response.json()) as {
        ok: boolean;
        whatsappUrl?: string;
        ctaLabel?: string;
        continuationToken?: string;
        metaTracking?: {
          eventId: string;
          eventName: string;
          trackingToken: string;
        };
        thankYouMetaTracking?: {
          eventId: string;
          eventName: string;
          trackingToken: string;
        };
        whatsappMetaTracking?: {
          eventId: string;
          eventName: string;
          trackingToken: string;
        };
        error?: { message?: string };
        metaConfig?: FormBlock["metaConfig"];
        trackingContext?: FormTrackingContext;
      };
      if (!result.ok || !result.whatsappUrl || !result.ctaLabel) {
        setMessage(
          result.error?.message ?? "Form belum dapat disimpan. Coba lagi.",
        );
        return;
      }
      trackingRef.current = result.trackingContext ?? trackingRef.current;
      setDestination({
        url: result.whatsappUrl,
        label: result.ctaLabel,
        continuationToken: result.continuationToken ?? null,
        suppressDefaultMeta: Boolean(
          result.whatsappMetaTracking ||
          (result.metaConfig && result.metaConfig.mode !== "inherit"),
        ),
        tracking: trackingRef.current,
      });
      thankYouEventRef.current = result.thankYouMetaTracking ?? null;
      metaConfigRef.current = result.metaConfig;
      whatsappEventRef.current = result.whatsappMetaTracking ?? null;
      if (result.metaTracking) {
        window.dispatchEvent(
          new CustomEvent("kgj:form-submitted", {
            detail: {
              eventId: result.metaTracking.eventId,
              eventName: result.metaTracking.eventName,
              trackingToken: result.metaTracking.trackingToken,
              formId: block.id,
              branchSlug,
              ...trackingRef.current,
              metaConfig: metaConfigRef.current,
            },
          }),
        );
      }
      setThankYouOpen(true);
    } catch {
      setMessage("Form belum dapat disimpan. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  const thankYouTitle = block.thankYouTitle ?? "Terima kasih";
  const thankYouMessage =
    block.thankYouMessage ??
    "Data Anda sudah kami terima. Lanjutkan ke WhatsApp untuk menghubungi cabang.";
  const continueLabel = block.continueLabel ?? "Lanjut ke WhatsApp";

  function recordWhatsappContinuation() {
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    sendWhatsappEvent();
    if (!destination?.continuationToken) return;
    void fetch(`/api/form-followups/${branchSlug}/${block.id}/continue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        continuationToken: destination.continuationToken,
      }),
      keepalive: true,
    }).catch(() => undefined);
  }

  if (destination)
    return (
      <>
        <section className="rounded-2xl bg-card p-5">
          <h2 className="font-serif text-xl font-bold">{thankYouTitle}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {thankYouMessage}
          </p>
          <article
            data-track-product-id={destination.tracking.productId}
            data-track-product-slug={destination.tracking.productSlug}
            data-track-branch-name={destination.tracking.branchName}
            data-track-cta-meta-event={destination.tracking.ctaMetaEvent ?? ""}
            className="mt-4"
          >
            <a
              href={destination.url}
              data-track="whatsapp"
              data-form-meta-override={
                destination.suppressDefaultMeta ? "true" : undefined
              }
              data-track-branch-id={destination.tracking.branchId}
              onClick={recordWhatsappContinuation}
              className="flex min-h-14 items-center justify-center rounded-full bg-[#0e0d0d] px-5 font-bold text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {continueLabel}
            </a>
          </article>
        </section>
        <dialog
          ref={thankYouDialogRef}
          aria-labelledby={`form-thank-you-title-${block.id}`}
          aria-describedby={`form-thank-you-message-${block.id}`}
          onClose={() => setThankYouOpen(false)}
          className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border-0 bg-card p-0 text-foreground shadow-[0_24px_80px_-24px_rgba(40,33,28,0.5)] backdrop:bg-[rgba(40,33,28,0.6)]"
        >
          <div className="p-6 sm:p-7">
            <h2
              id={`form-thank-you-title-${block.id}`}
              className="font-serif text-2xl font-bold"
            >
              {thankYouTitle}
            </h2>
            <p
              id={`form-thank-you-message-${block.id}`}
              className="mt-3 text-sm leading-6 text-muted-foreground"
            >
              {thankYouMessage}
            </p>
            {block.autoWhatsapp && (
              <p role="status" className="mt-2 text-sm text-muted-foreground">
                Menghubungkan ke WhatsApp. Jika tidak terbuka, gunakan tombol di
                bawah.
              </p>
            )}
            <article
              data-track-product-id={destination.tracking.productId}
              data-track-product-slug={destination.tracking.productSlug}
              data-track-branch-name={destination.tracking.branchName}
              data-track-cta-meta-event={
                destination.tracking.ctaMetaEvent ?? ""
              }
              className="mt-6"
            >
              <a
                href={destination.url}
                data-track="whatsapp"
                data-form-meta-override={
                  destination.suppressDefaultMeta ? "true" : undefined
                }
                data-track-branch-id={destination.tracking.branchId}
                onClick={recordWhatsappContinuation}
                className="flex min-h-14 items-center justify-center rounded-full bg-[#0e0d0d] px-5 font-bold text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {continueLabel}
              </a>
            </article>
            {!block.autoWhatsapp && (
              <button
                type="button"
                onClick={() => thankYouDialogRef.current?.close()}
                className="mt-3 min-h-11 w-full rounded-full px-5 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Nanti saja
              </button>
            )}
          </div>
        </dialog>
      </>
    );

  const showTitle = block.showTitle !== false;
  const showDescription = block.showDescription !== false;
  const hasIntroduction = showTitle || (showDescription && block.description);
  const titleId = `form-title-${block.id}`;
  const submitButtonAlign = block.submitButtonAlign ?? "left";
  const submitButtonWidth = block.submitButtonWidth ?? "auto";
  const submitButtonStyle = block.submitButtonStyle ?? "primary";
  const submitButtonStyleClass =
    submitButtonStyle === "outline"
      ? "border border-foreground bg-background text-foreground hover:bg-secondary"
      : submitButtonStyle === "soft"
        ? "bg-[var(--kgj-accent-soft)] text-foreground hover:bg-[var(--kgj-accent)]"
        : "bg-primary text-primary-foreground hover:opacity-85";

  return (
    <form
      action={submit}
      onChange={() => {
        if (startedRef.current || !block.startMetaEventName) return;
        startedRef.current = true;
        window.dispatchEvent(
          new CustomEvent("kgj:form-submitted", {
            detail: {
              eventId: crypto.randomUUID(),
              eventName: block.startMetaEventName,
              stage: "start",
              formId: block.id,
              branchSlug,
              assignmentId: block.assignmentId,
              productId: product.id,
              branchId: formBranch?.id ?? block.assignmentId,
              metaConfig: block.metaConfig,
            },
          }),
        );
      }}
      aria-labelledby={showTitle ? titleId : undefined}
      aria-label={showTitle ? undefined : block.title}
      className="rounded-2xl bg-card p-5"
    >
      <input
        name="website"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />
      {showTitle && (
        <h2 id={titleId} className="font-serif text-xl font-bold">
          {block.title}
        </h2>
      )}
      {showDescription && block.description && (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {block.description}
        </p>
      )}
      <div className={`${hasIntroduction ? "mt-5 " : ""}space-y-4`}>
        {block.fields.map((field) => (
          <label key={field.id} className="block text-sm font-semibold">
            {field.label}
            {field.required ? " *" : ""}
            {field.type === "textarea" ? (
              <textarea
                name={field.name}
                required={field.required}
                placeholder={field.placeholder}
                className="mt-2 min-h-24 w-full rounded-lg border border-border bg-background px-3 py-2 font-normal"
              />
            ) : field.type === "select" ? (
              <select
                name={field.name}
                required={field.required}
                defaultValue=""
                className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
              >
                <option value="" disabled>
                  Pilih salah satu
                </option>
                {field.options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            ) : field.type === "radio" ? (
              <span className="mt-2 grid gap-2 font-normal">
                {field.options.map((option) => (
                  <span key={option}>
                    <input
                      type="radio"
                      name={field.name}
                      value={option}
                      required={field.required}
                    />{" "}
                    {option}
                  </span>
                ))}
              </span>
            ) : field.type === "checkbox" ? (
              <span className="mt-2 flex items-center gap-2 font-normal">
                <input
                  type="checkbox"
                  name={field.name}
                  required={field.required}
                />{" "}
                {field.placeholder || field.label}
              </span>
            ) : (
              <input
                name={field.name}
                type={field.type}
                required={field.required}
                placeholder={field.placeholder}
                className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal"
              />
            )}
            {field.help && (
              <span className="mt-1 block font-normal text-muted-foreground">
                {field.help}
              </span>
            )}
          </label>
        ))}
      </div>
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        {block.privacyNotice}
      </p>
      {message && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {message}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {pending ? "Menyimpan form" : ""}
      </p>
      <div
        className={`mt-5 flex ${
          submitButtonAlign === "center"
            ? "justify-center"
            : submitButtonAlign === "right"
              ? "justify-end"
              : "justify-start"
        }`}
      >
        <button
          type="submit"
          disabled={pending}
          className={`min-h-12 rounded-full px-5 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 ${
            submitButtonWidth === "full" ? "w-full" : ""
          } ${submitButtonStyleClass}`}
        >
          {pending ? "Menyimpan..." : block.submitLabel}
        </button>
      </div>
    </form>
  );
}
