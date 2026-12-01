import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuilderForm } from "./builder-form";

const block = {
  id: "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
  type: "form" as const,
  width: "full" as const,
  isVisible: true,
  title: "Konsultasi",
  description: "Isi data Anda.",
  submitLabel: "Kirim data",
  privacyNotice: "Data disimpan oleh KGJ.",
  assignmentId: "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
  fields: [
    {
      id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
      name: "nama",
      label: "Nama",
      type: "text" as const,
      placeholder: "",
      help: "",
      required: true,
      options: [],
    },
  ],
};

const product = {
  id: "product-1",
  assignmentId: block.assignmentId,
  name: "Cincin",
  slug: "cincin",
  description: null,
  branches: [
    {
      id: block.assignmentId,
      name: "Pusat",
      slug: "pusat",
      ctaLabel: "Chat Cincin",
      whatsappUrl: "https://wa.me/628111111111",
      metaEventName: null,
    },
  ],
};

describe("BuilderForm", () => {
  it("discloses Meta matching only when a field is selected", () => {
    const { rerender } = render(
      <BuilderForm block={block} branchSlug="pusat" product={product} />,
    );
    expect(screen.queryByText(/pengukuran iklan Meta/)).not.toBeInTheDocument();
    rerender(
      <BuilderForm
        block={{ ...block, metaMatching: { firstNameField: "nama" } }}
        branchSlug="pusat"
        product={product}
      />,
    );
    expect(screen.getByText(/pengukuran iklan Meta/)).toBeVisible();
  });
  it("shows only a success message in the popup", async () => {
    render(
      <BuilderForm
        block={{ ...block, autoWhatsapp: true }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button")).not.toBeInTheDocument();
  });
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat Cincin",
          continuationToken: "opaque-token",
        }),
      ),
    );
  });

  it("shows a thank-you dialog only after the response is saved", async () => {
    render(
      <main id="main-content">
        <BuilderForm block={block} branchSlug="pusat" product={product} />
      </main>,
    );

    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Terima kasih");
    fireEvent(dialog, new Event("close"));
    expect(
      screen.getByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).toHaveAttribute("data-track", "whatsapp");
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    const continueLink = screen.getByRole("link", {
      name: "Lanjut ke WhatsApp",
    });
    continueLink.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(continueLink);
    await waitFor(() =>
      expect(global.fetch).toHaveBeenLastCalledWith(
        "/api/form-followups/pusat/3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4/continue",
        expect.objectContaining({
          method: "POST",
          keepalive: true,
          body: JSON.stringify({ continuationToken: "opaque-token" }),
        }),
      ),
    );
  });

  it("does not submit a preview Form to the live endpoint", async () => {
    render(
      <BuilderForm
        block={block}
        branchSlug="pusat"
        product={product}
        preview
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    await waitFor(() => expect(screen.getByText(/Pratinjau/)).toBeVisible());
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("reveals the single fallback after the success popup closes", async () => {
    const timer = vi.spyOn(window, "setTimeout");
    render(<BuilderForm block={block} branchSlug="pusat" product={product} />);
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      screen.queryByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).not.toBeInTheDocument();
    const callback = timer.mock.calls.find((args) => args[1] === 1500)?.[0];
    expect(typeof callback).toBe("function");
    act(() => {
      (callback as () => void)();
    });
    expect(dialog).not.toHaveAttribute("open");
    expect(
      screen.getByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).toBeVisible();
  });

  it("emits the WhatsApp event once when the automatic transition runs", async () => {
    const timer = vi.spyOn(window, "setTimeout");
    const tracking = vi.fn();
    window.addEventListener("kgj:form-submitted", tracking);
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat",
          whatsappMetaTracking: {
            eventId: "id",
            eventName: "Contact",
            trackingToken: "token",
          },
        }),
      ),
    );
    render(
      <BuilderForm
        block={{ ...block, autoWhatsapp: true }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    const callback = timer.mock.calls.find(
      (args) => args[1] === 1500,
    )?.[0] as () => void;
    expect(typeof callback).toBe("function");
    act(() => callback());
    expect(dialog).not.toHaveAttribute("open");
    expect(tracking).toHaveBeenCalledTimes(1);
    expect((tracking.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
      stage: "whatsapp",
      eventName: "Contact",
    });
    window.removeEventListener("kgj:form-submitted", tracking);
  });

  it("sends the start event only once without form answers", () => {
    const tracking = vi.fn();
    window.addEventListener("kgj:form-submitted", tracking);
    render(
      <BuilderForm
        block={{ ...block, startMetaEventName: "FormStarted" }}
        branchSlug="pusat"
        product={product}
      />,
    );
    const input = screen.getByLabelText("Nama *");
    fireEvent.change(input, { target: { value: "Nadia" } });
    fireEvent.change(input, { target: { value: "Nadia 2" } });
    expect(tracking).toHaveBeenCalledTimes(1);
    const detail = (tracking.mock.calls[0][0] as CustomEvent).detail;
    expect(detail).toMatchObject({ eventName: "FormStarted", stage: "start" });
    expect(JSON.stringify(detail)).not.toContain("Nadia");
    window.removeEventListener("kgj:form-submitted", tracking);
  });

  it("keeps a disabled Form from falling back to branch Meta on WhatsApp", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat",
          metaConfig: { mode: "disabled" },
        }),
      ),
    );
    render(
      <BuilderForm
        block={{ ...block, metaConfig: { mode: "disabled" } }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent(dialog, new Event("close"));
    expect(
      screen.getByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).toHaveAttribute("data-form-meta-override", "true");
  });

  it("offers a fallback and schedules automatic navigation only after a successful save", async () => {
    const timer = vi.spyOn(window, "setTimeout");
    const clearTimer = vi.spyOn(window, "clearTimeout");
    const { unmount } = render(
      <BuilderForm
        block={{ ...block, autoWhatsapp: true }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Nanti saja")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(timer).toHaveBeenCalledWith(expect.any(Function), 1500),
    );
    const timerIndex = timer.mock.calls.findIndex((args) => args[1] === 1500);
    const scheduledTimer = timer.mock.results[timerIndex]?.value;
    fireEvent(dialog, new Event("close"));
    const fallback = screen.getByRole("link", {
      name: "Lanjut ke WhatsApp",
    });
    expect(fallback).toHaveAttribute("href", "https://wa.me/628111111111");
    fallback.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(fallback);
    expect(clearTimer).toHaveBeenCalledWith(scheduledTimer);
    unmount();
  });

  it("keeps the automatic WhatsApp transition scheduled when the dialog closes", async () => {
    const timer = vi.spyOn(window, "setTimeout");
    const clearTimer = vi.spyOn(window, "clearTimeout");
    render(
      <BuilderForm
        block={{ ...block, autoWhatsapp: true }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    const timerIndex = timer.mock.calls.findIndex((args) => args[1] === 1500);
    const scheduledTimer = timer.mock.results[timerIndex]?.value;
    expect(scheduledTimer).toBeDefined();
    fireEvent(dialog, new Event("close"));
    expect(clearTimer).not.toHaveBeenCalledWith(scheduledTimer);
  });

  it("does not navigate after a failed save", async () => {
    const timer = vi.spyOn(window, "setTimeout");
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ ok: false, error: { message: "Gagal menyimpan" } }),
        ),
      );
    render(
      <BuilderForm
        block={{ ...block, autoWhatsapp: true }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gagal menyimpan",
    );
    expect(timer).not.toHaveBeenCalledWith(expect.any(Function), 1500);
  });

  it("uses the saved form event identity and selected branch for follow-up tracking", async () => {
    const submitted = vi.fn();
    window.addEventListener("kgj:form-submitted", submitted);
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat Cincin",
          continuationToken: "opaque-token",
          metaTracking: {
            eventId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            eventName: "Lead",
            trackingToken: "tracking-token",
          },
        }),
      ),
    );
    render(
      <BuilderForm
        block={{ ...block, metaEventName: "Lead" }}
        branchSlug="pusat"
        product={{
          ...product,
          branches: [
            { ...product.branches[0], id: "other-branch", slug: "other" },
            product.branches[0],
          ],
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );

    await waitFor(() => expect(submitted).toHaveBeenCalledTimes(1));
    const event = submitted.mock.calls[0]?.[0] as CustomEvent;
    expect(event.detail).toMatchObject({
      eventId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
      eventName: "Lead",
      trackingToken: "tracking-token",
      assignmentId: block.assignmentId,
    });
    fireEvent(await screen.findByRole("dialog"), new Event("close"));
    expect(
      screen.getByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).toHaveAttribute("data-track-branch-id", block.assignmentId);
    window.removeEventListener("kgj:form-submitted", submitted);
  });

  it("uses the submitted CTA context if the Form was republished while open", async () => {
    const tracking = vi.fn();
    window.addEventListener("kgj:form-submitted", tracking);
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat",
          trackingContext: {
            assignmentId: "new-assignment",
            branchId: "branch-real",
            branchName: "Pusat",
            productId: "new-product",
            productSlug: "new-category",
          },
          metaTracking: {
            eventId: "id",
            eventName: "Lead",
            trackingToken: "token",
          },
        }),
      ),
    );
    render(<BuilderForm block={block} branchSlug="pusat" product={product} />);
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    expect((tracking.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
      assignmentId: "new-assignment",
      branchId: "branch-real",
      productId: "new-product",
      productSlug: "new-category",
    });
    fireEvent(dialog, new Event("close"));
    expect(
      screen.getByRole("link", { name: "Lanjut ke WhatsApp" }),
    ).toHaveAttribute("data-track-branch-id", "branch-real");
    window.removeEventListener("kgj:form-submitted", tracking);
  });

  it("emits the configured popup event only once when the dialog opens", async () => {
    const tracking = vi.fn();
    window.addEventListener("kgj:form-submitted", tracking);
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat",
          thankYouMetaTracking: {
            eventId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            eventName: "CompleteRegistration",
            trackingToken: "token",
          },
        }),
      ),
    );
    render(
      <BuilderForm
        block={{ ...block, thankYouMetaEventName: "CompleteRegistration" }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    await screen.findByRole("dialog");
    await waitFor(() => expect(tracking).toHaveBeenCalledTimes(1));
    expect((tracking.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
      eventName: "CompleteRegistration",
      formId: block.id,
    });
    window.removeEventListener("kgj:form-submitted", tracking);
  });

  it("emits the WhatsApp event only once when the visitor uses the fallback", async () => {
    const tracking = vi.fn();
    window.addEventListener("kgj:form-submitted", tracking);
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          whatsappUrl: "https://wa.me/628111111111",
          ctaLabel: "Chat",
          whatsappMetaTracking: {
            eventId: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            eventName: "Contact",
            trackingToken: "token",
          },
        }),
      ),
    );
    render(
      <BuilderForm
        block={{ ...block, whatsappMetaEventName: "Contact" }}
        branchSlug="pusat"
        product={product}
      />,
    );
    fireEvent.change(screen.getByLabelText("Nama *"), {
      target: { value: "Nadia" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Kirim data" }).closest("form")!,
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent(dialog, new Event("close"));
    const link = screen.getByRole("link", {
      name: "Lanjut ke WhatsApp",
    });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    fireEvent.click(link);
    expect(tracking).toHaveBeenCalledTimes(1);
    expect((tracking.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
      eventName: "Contact",
      stage: "whatsapp",
    });
    window.removeEventListener("kgj:form-submitted", tracking);
  });

  it("renders the configured submit button layout", () => {
    render(
      <BuilderForm
        block={{
          ...block,
          submitButtonAlign: "center",
          submitButtonWidth: "full",
          submitButtonStyle: "soft",
        }}
        branchSlug="pusat"
        product={product}
      />,
    );

    const submit = screen.getByRole("button", { name: "Kirim data" });
    expect(submit).toHaveClass("w-full", "bg-[var(--kgj-accent-soft)]");
    expect(submit.parentElement).toHaveClass("justify-center");
  });

  it.each([
    ["judul dan deskripsi tampil", {}, true, true],
    ["hanya judul tersembunyi", { showTitle: false }, false, true],
    ["hanya deskripsi tersembunyi", { showDescription: false }, true, false],
    [
      "judul dan deskripsi tersembunyi",
      { showTitle: false, showDescription: false },
      false,
      false,
    ],
  ])(
    "renders form introduction when %s",
    (_state, visibility, hasTitle, hasDescription) => {
      render(
        <BuilderForm
          block={{ ...block, ...visibility }}
          branchSlug="pusat"
          product={product}
        />,
      );

      expect(screen.queryByRole("heading", { name: "Konsultasi" })).toEqual(
        hasTitle ? expect.anything() : null,
      );
      expect(screen.queryByText("Isi data Anda.")).toEqual(
        hasDescription ? expect.anything() : null,
      );
      expect(screen.getByRole("form", { name: "Konsultasi" })).toBeVisible();
    },
  );
});
