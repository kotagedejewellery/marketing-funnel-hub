"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  PageDataManagerProvider,
  type PageDataCanvasBlock,
  type PageDataSelection,
  type PageDataToolKey,
} from "@/components/admin/page-data-manager-context";
import { FormDialog } from "@/components/admin/form-dialog";
import {
  discardUnpublishedBuilderDraft,
  savePageBuilder,
  uploadPageBuilderImage,
  activateBranchSection,
} from "@/modules/page-builder/actions";
import { sectionSupportsPublicTitle } from "@/modules/admin/branches/page-validation";
import {
  pageBuilderBlocksSchema,
  pageBuilderPublishBlocksSchema,
  googleSheetsDestinationSchema,
  type PageBuilderBlock,
  type PageBuilderBlockInput,
  type PageBuilderFormField,
} from "@/modules/page-builder/schema";
import {
  formMetaEventNames,
  metaCtaEventNames,
} from "@/modules/tracking/meta-event";
import { saveFormMetaCredentials } from "@/modules/page-builder/form-meta-actions";
import {
  reconcileSheetColumns,
  sheetSetupFingerprint,
} from "@/modules/page-builder/sheet-columns";
import { maxImageBytes } from "@/modules/admin/media/validation";

type Catalog = {
  sections: {
    sectionKey: string;
    label: string;
    publicTitle?: string | null;
  }[];
  products: { id: string; name: string; assignment: { id: string } | null }[];
  links: { id: string; label: string }[];
  // Names of placed buttons/links that are inactive, keyed by assignment or
  // link id, so their blocks keep a recognisable name.
  inactiveNames?: Record<string, string>;
  sourceSummary: {
    id: string;
    label: string;
    detail: string;
    ready?: boolean;
  }[];
};

type PageDataAction = PageDataSelection & {
  label: string;
};

type PageDataContext = { actions: PageDataAction[] };
type BlockEditors = {
  products?: Record<string, ReactNode>;
  links?: Record<string, ReactNode>;
  profile?: ReactNode;
  logo?: ReactNode;
  campaign?: ReactNode;
};
type InspectorTabId = "content" | "style" | "delivery";
type SectionAppearance = NonNullable<SectionBlock["appearance"]>;
type BuilderHistory = {
  past: PageBuilderBlock[][];
  future: PageBuilderBlock[][];
};
type SectionBlock = Extract<PageBuilderBlock, { type: "section" }>;
type SectionTitle = NonNullable<SectionBlock["title"]>;
type TypographyValues = Partial<
  Pick<
    SectionTitle,
    "fontSize" | "fontUnit" | "lineHeight" | "isBold" | "isItalic" | "textAlign"
  >
>;

// Page data in the order it usually appears on a Link Bio page.
const pageDataRows: { tool: PageDataToolKey; label: string }[] = [
  { tool: "identity", label: "Profil & logo" },
  { tool: "campaigns", label: "Konten unggulan" },
  { tool: "gallery", label: "Galeri produk" },
  { tool: "cta", label: "Tombol WhatsApp" },
  { tool: "links", label: "Tautan & sosial" },
  { tool: "faq", label: "FAQ" },
  { tool: "reviews", label: "Ulasan Google" },
];

const pageDataBlockUse: Record<
  Exclude<PageDataToolKey, "tracking">,
  (block: PageBuilderBlock) => boolean
> = {
  identity: (block) =>
    block.type === "section" &&
    (block.sectionKey === "profile_logo" ||
      block.sectionKey === "brand_header"),
  campaigns: (block) =>
    block.type === "section" && block.sectionKey === "campaign_banner",
  gallery: (block) =>
    block.type === "section" && block.sectionKey === "gallery",
  cta: (block) => block.type === "product_cta" || block.type === "form",
  links: (block) => block.type === "link",
  faq: (block) => block.type === "section" && block.sectionKey === "faq",
  reviews: (block) =>
    block.type === "section" && block.sectionKey === "google_reviews",
};

const pageDataToolSummaryIds: Partial<Record<PageDataToolKey, string>> = {
  identity: "profile",
  campaigns: "campaign",
  gallery: "gallery",
  cta: "cta",
  reviews: "reviews",
  faq: "faq",
  links: "links",
};

const sectionDataContexts: Record<
  Extract<PageBuilderBlock, { type: "section" }>["sectionKey"],
  PageDataContext
> = {
  profile_logo: { actions: [{ tool: "identity", label: "Profil & logo" }] },
  brand_header: { actions: [{ tool: "identity", label: "Profil & logo" }] },
  campaign_banner: {
    actions: [{ tool: "campaigns", label: "Konten unggulan" }],
  },
  gallery: { actions: [{ tool: "gallery", label: "Galeri produk" }] },
  products: { actions: [{ tool: "cta", label: "Tombol WhatsApp" }] },
  google_reviews: { actions: [{ tool: "reviews", label: "Ulasan Google" }] },
  faq: { actions: [{ tool: "faq", label: "FAQ" }] },
  secondary_links: { actions: [{ tool: "links", label: "Tautan & sosial" }] },
  social_links: { actions: [{ tool: "links", label: "Tautan & sosial" }] },
  footer: { actions: [] },
};

export function BranchPageBuilder({
  branchId,
  branchName,
  initialBlocks,
  initialRevision = null,
  initialSelectedBlockId = null,
  hasUnpublishedDraft = false,
  privacyUrl = null,
  googleSheetsConfigured = false,
  canManageFormMeta = false,
  googleSheetsServiceAccountEmail = null,
  initialConfigurationOpen = false,
  catalog,
  dataTools,
  blockEditors = {},
  preview,
  context,
  contextActions,
}: {
  branchId: string;
  branchName: string;
  /** Where this page sits, shown above the builder title. */
  context?: ReactNode;
  /** Page-level actions such as status and page information. */
  contextActions?: ReactNode;
  initialBlocks: PageBuilderBlock[];
  initialRevision?: number | null;
  initialSelectedBlockId?: string | null;
  hasUnpublishedDraft?: boolean;
  privacyUrl?: string | null;
  googleSheetsConfigured?: boolean;
  canManageFormMeta?: boolean;
  googleSheetsServiceAccountEmail?: string | null;
  initialConfigurationOpen?: boolean;
  catalog: Catalog;
  dataTools: Record<PageDataToolKey, ReactNode>;
  /** Data forms shown in place in a block's Isi tab. */
  blockEditors?: BlockEditors;
  preview: ReactNode;
}) {
  const router = useRouter();
  const [blocks, setBlocks] = useState(initialBlocks);
  const [savedBlocks, setSavedBlocks] = useState(initialBlocks);
  const [savedRevision, setSavedRevision] = useState(initialRevision);
  const [oldDraftPending, setOldDraftPending] = useState(hasUnpublishedDraft);
  const [saveFailure, setSaveFailure] = useState<"error" | "conflict" | null>(
    null,
  );
  const [saveRetry, setSaveRetry] = useState(0);
  const [history, setHistory] = useState<BuilderHistory>({
    past: [],
    future: [],
  });
  const selectedInitialBlockId =
    initialBlocks.find(
      (block) => block.id === initialSelectedBlockId && block.type === "form",
    )?.id ??
    initialBlocks[0]?.id ??
    null;
  const [selectedId, setSelectedId] = useState<string | null>(
    selectedInitialBlockId,
  );
  const [inspectorTab, setInspectorTab] = useState<{
    blockId: string | null;
    tab: InspectorTabId;
  }>({
    blockId: selectedInitialBlockId,
    tab: initialConfigurationOpen ? "delivery" : "content",
  });
  const [message, setMessage] = useState("");
  const [pendingKind, setPendingKind] = useState<
    "autosave" | "old-draft" | null
  >(null);
  const [sourceDataOpen, setSourceDataOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<"edit" | "preview">(
    "edit",
  );
  const libraryTriggerRef = useRef<HTMLButtonElement>(null);
  const [activatingSection, setActivatingSection] = useState<string | null>(
    null,
  );
  const [activeDataSelection, setActiveDataSelection] =
    useState<PageDataSelection | null>(null);
  // Only a block requested by link (a Form) takes focus on open; the default
  // first-block selection must not move focus away from the page start.
  const [canvasFocusId, setCanvasFocusId] = useState<string | null>(
    selectedInitialBlockId === initialSelectedBlockId
      ? selectedInitialBlockId
      : null,
  );
  const [repairRequest, setRepairRequest] = useState(0);
  const repairFormIdRef = useRef<string | null>(null);
  const [touchDragId, setTouchDragId] = useState<string | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [removedBlock, setRemovedBlock] = useState<{
    block: PageBuilderBlock;
    index: number;
  } | null>(null);
  const touchDragIdRef = useRef<string | null>(null);
  const historyGroupRef = useRef<string | null>(null);
  const latestInitialRevisionRef = useRef(initialRevision);
  const sourceDataTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasBlockRefs = useRef(new Map<string, HTMLLIElement>());
  const inspectorHeadingRef = useRef<HTMLHeadingElement>(null);
  // Below xl the settings sit under the whole canvas, so picking a block
  // moves the user to its settings; "Kembali ke kanvas" returns them.
  function selectCanvasBlock(id: string) {
    setSelectedId(id);
    if (!window.matchMedia?.("(max-width: 1279.98px)").matches) return;
    inspectorHeadingRef.current?.scrollIntoView?.({ block: "start" });
    inspectorHeadingRef.current?.focus({ preventScroll: true });
  }
  const restoreSourceDataFocusRef = useRef(false);
  const selected = blocks.find((block) => block.id === selectedId) ?? null;
  const selectedDataContext = selected
    ? sourceDataContext(selected, catalog)
    : null;
  const inspectorTabs = selected ? blockInspectorTabs(selected) : [];
  const requestedInspectorTab =
    inspectorTab.blockId === selectedId ? inspectorTab.tab : "content";
  const activeInspectorTab = inspectorTabs.some(
    (tab) => tab.id === requestedInspectorTab,
  )
    ? requestedInspectorTab
    : (inspectorTabs[0]?.id ?? "content");
  const inlineEditor = selected
    ? inlineBlockEditor(selected, blockEditors)
    : null;
  const pending = pendingKind !== null;
  const hasUnsavedChanges =
    JSON.stringify(blocks) !== JSON.stringify(savedBlocks);
  const draftReadiness = pageBuilderBlocksSchema.safeParse(blocks);
  const publishReadiness = pageBuilderPublishBlocksSchema.safeParse(blocks);
  const referenceIssue = unavailableReferenceIssue(blocks, catalog);
  const referenceBlock = blocks.find((block) =>
    sourceReferenceIssue(block, catalog),
  );
  const validationIssue = publishReadiness.success
    ? null
    : publishReadiness.error.issues[0];
  const validationIndex =
    typeof validationIssue?.path[0] === "number"
      ? validationIssue.path[0]
      : blocks.findIndex(
          (block) => !pageBuilderBlocksSchema.safeParse([block]).success,
        );
  const issueBlock = referenceBlock ?? blocks[validationIndex];
  const saveIssue =
    blocks.length === 0
      ? "Tambahkan minimal satu blok."
      : oldDraftPending
        ? "Pilih dulu nasib draft lama di atas."
        : !draftReadiness.success
          ? "Lengkapi pengaturan blok yang masih belum valid."
          : null;
  const needsPrivacyUrl =
    !privacyUrl &&
    blocks.some((block) => block.type === "form" && block.isVisible);
  // Saved blocks go live at once; these are visible blocks the public page
  // still leaves out until their data or settings are complete.
  const hiddenIssue =
    referenceIssue ??
    (!publishReadiness.success
      ? validationMessage(validationIssue ?? undefined)
      : null);
  const incompleteBlockMessages = new Map(
    publishReadiness.success
      ? []
      : publishReadiness.error.issues.flatMap((issue) => {
          const block =
            typeof issue.path[0] === "number" ? blocks[issue.path[0]] : null;
          return block ? [[block.id, issue.message] as const] : [];
        }),
  );
  const hiddenBlockCount = blocks.filter(
    (block) =>
      block.isVisible &&
      (incompleteBlockMessages.has(block.id) ||
        sourceReferenceIssue(block, catalog) ||
        emptySectionIssue(block, catalog)),
  ).length;
  // With nothing else to repair, point at the first section without data.
  const emptyDataBlock = blocks.find(
    (block) => block.isVisible && emptySectionIssue(block, catalog),
  );
  const repairBlock = hiddenIssue ? issueBlock : emptyDataBlock;
  const repairIssue =
    hiddenIssue ??
    (emptyDataBlock ? emptySectionIssue(emptyDataBlock, catalog) : null);
  const hasActiveProductCta = catalog.products.some(
    (product) => product.assignment,
  );

  useEffect(() => {
    // This event is itself a reaction to kgj:admin-saved, which has already
    // refreshed the preview; dispatching it again would loop.
    const refreshSourceData = () => router.refresh();
    window.addEventListener("kgj:branch-source-saved", refreshSourceData);
    return () =>
      window.removeEventListener("kgj:branch-source-saved", refreshSourceData);
  }, [router]);

  useEffect(() => {
    if (latestInitialRevisionRef.current === initialRevision) return;
    if (hasUnsavedChanges) return;
    // Synchronizes fresh server props only when the local canvas is already saved.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBlocks(initialBlocks);
    setSavedBlocks(initialBlocks);
    setSavedRevision(initialRevision);
    setSaveFailure(null);
    latestInitialRevisionRef.current = initialRevision;
    setSelectedId((current) =>
      initialBlocks.some((block) => block.id === current)
        ? current
        : (initialBlocks[0]?.id ?? null),
    );
  }, [hasUnsavedChanges, initialBlocks, initialRevision]);

  useEffect(() => {
    if (sourceDataOpen || !restoreSourceDataFocusRef.current) return;
    sourceDataTriggerRef.current?.focus();
    restoreSourceDataFocusRef.current = false;
  }, [sourceDataOpen]);

  useEffect(() => {
    if (sourceDataOpen || !canvasFocusId) return;
    const block = canvasBlockRefs.current.get(canvasFocusId);
    if (!block) return;
    block.scrollIntoView?.({ block: "nearest" });
    block.querySelector<HTMLButtonElement>("button")?.focus();
    setCanvasFocusId(null);
  }, [blocks, canvasFocusId, sourceDataOpen]);

  useEffect(() => {
    if (
      !repairFormIdRef.current ||
      selected?.id !== repairFormIdRef.current ||
      selected.type !== "form"
    )
      return;
    document.getElementById("builder-form-configuration-trigger")?.click();
    repairFormIdRef.current = null;
  }, [repairRequest, selected]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const warnBeforeLogout = (event: Event) => {
      if (!window.confirm("Perubahan belum tersimpan otomatis. Tetap keluar?"))
        event.preventDefault();
    };
    const warnInternalNavigation = (event: globalThis.MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download"))
        return;
      const nextUrl = new URL(link.href, window.location.href);
      if (
        nextUrl.origin !== window.location.origin ||
        nextUrl.href === window.location.href
      )
        return;
      if (!window.confirm("Perubahan belum tersimpan otomatis. Tetap keluar?"))
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    window.addEventListener("kgj:admin-before-logout", warnBeforeLogout);
    document.addEventListener("click", warnInternalNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      window.removeEventListener("kgj:admin-before-logout", warnBeforeLogout);
      document.removeEventListener("click", warnInternalNavigation, true);
    };
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!hasUnsavedChanges || saveIssue || saveFailure) return;
    const blocksToSave = blocks;
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        setPendingKind("autosave");
        try {
          const result = await savePageBuilder(
            branchId,
            blocksToSave,
            savedRevision,
          );
          setMessage(result.message);
          if (result.ok) {
            setSavedBlocks(blocksToSave);
            setSavedRevision(result.revision);
            window.dispatchEvent(new Event("kgj:admin-saved"));
          } else {
            setSaveFailure(result.conflict ? "conflict" : "error");
          }
        } catch {
          setMessage("Penyimpanan otomatis belum berhasil. Coba lagi.");
          setSaveFailure("error");
        } finally {
          setPendingKind(null);
        }
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    blocks,
    branchId,
    hasUnsavedChanges,
    saveFailure,
    saveIssue,
    saveRetry,
    savedRevision,
  ]);

  function commitBlocks(
    transform: (current: PageBuilderBlock[]) => PageBuilderBlock[],
    historyGroup?: string,
  ) {
    setBlocks((current) => {
      const next = transform(current);
      if (JSON.stringify(next) === JSON.stringify(current)) return current;
      setSaveFailure(null);
      if (historyGroup !== historyGroupRef.current) {
        setHistory(({ past }) => ({
          past: [...past, current].slice(-50),
          future: [],
        }));
      }
      historyGroupRef.current = historyGroup ?? null;
      return next;
    });
  }

  function undo() {
    historyGroupRef.current = null;
    setHistory(({ past, future }) => {
      const previous = past.at(-1);
      if (!previous) return { past, future };
      setBlocks(previous);
      setMessage("Perubahan terakhir dibatalkan.");
      return {
        past: past.slice(0, -1),
        future: [blocks, ...future].slice(0, 50),
      };
    });
  }

  function redo() {
    historyGroupRef.current = null;
    setHistory(({ past, future }) => {
      const next = future[0];
      if (!next) return { past, future };
      setBlocks(next);
      setMessage("Perubahan dikembalikan.");
      return { past: [...past, blocks].slice(-50), future: future.slice(1) };
    });
  }

  useEffect(() => {
    const handleHistory = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      )
        return;
      if (event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", handleHistory);
    return () => window.removeEventListener("keydown", handleHistory);
  });

  function add(block: PageBuilderBlockInput) {
    historyGroupRef.current = null;
    const next = { ...block, id: crypto.randomUUID() } as PageBuilderBlock;
    const duplicate =
      next.type === "section" &&
      blocks.some(
        (item) =>
          item.type === "section" && item.sectionKey === next.sectionKey,
      );
    if (duplicate) {
      const existing = blocks.find(
        (item) =>
          item.type === "section" && item.sectionKey === next.sectionKey,
      );
      if (existing) {
        setSelectedId(existing.id);
        setMessage(`${label(existing, catalog)} sudah ada di kanvas.`);
        return existing.id;
      }
    }
    commitBlocks((current) => {
      const footerIndex =
        next.type === "section" && next.sectionKey === "footer"
          ? -1
          : current.findIndex(
              (item) => item.type === "section" && item.sectionKey === "footer",
            );
      if (footerIndex < 0) return [...current, next];
      return [
        ...current.slice(0, footerIndex),
        next,
        ...current.slice(footerIndex),
      ];
    });
    setSelectedId(next.id);
    setRemovedBlock(null);
    setMessage(`${label(next, catalog)} ditambahkan ke kanvas.`);
    return next.id;
  }

  function addPageDataBlock(block: PageDataCanvasBlock) {
    const duplicate = blocks.find(
      (item) =>
        (block.type === "product_cta" &&
          item.type === "product_cta" &&
          item.assignmentId === block.assignmentId) ||
        (block.type === "link" &&
          item.type === "link" &&
          item.linkId === block.linkId),
    );
    if (duplicate) {
      setMessage(`${label(duplicate, catalog)} sudah ada di kanvas.`);
      closeSourceDataForCanvas(duplicate.id);
      return;
    }
    const id = add({ ...block, width: "full", isVisible: true });
    closeSourceDataForCanvas(id);
  }

  // Data created in a drawer manager arrives in the catalog only after the
  // builder data refreshes; place it then, so the canvas never references
  // something it cannot name yet.
  const pendingPlacementsRef = useRef<PageDataCanvasBlock[]>([]);
  function isInCatalog(block: PageDataCanvasBlock) {
    return block.type === "product_cta"
      ? catalog.products.some(
          (product) => product.assignment?.id === block.assignmentId,
        )
      : catalog.links.some((link) => link.id === block.linkId);
  }
  function placeOnCanvas(block: PageDataCanvasBlock) {
    if (!isPageDataBlockOnCanvas(block))
      add({ ...block, width: "full", isVisible: true });
  }
  function placePageDataBlockWhenReady(block: PageDataCanvasBlock) {
    if (isInCatalog(block)) placeOnCanvas(block);
    else pendingPlacementsRef.current.push(block);
  }
  useEffect(() => {
    const ready = pendingPlacementsRef.current.filter(isInCatalog);
    if (!ready.length) return;
    pendingPlacementsRef.current = pendingPlacementsRef.current.filter(
      (block) => !ready.includes(block),
    );
    ready.forEach(placeOnCanvas);
    // Only a refreshed catalog can make a pending placement ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  function isPageDataBlockOnCanvas(block: PageDataCanvasBlock) {
    return blocks.some(
      (item) =>
        (block.type === "product_cta" &&
          item.type === "product_cta" &&
          item.assignmentId === block.assignmentId) ||
        (block.type === "link" &&
          item.type === "link" &&
          item.linkId === block.linkId),
    );
  }

  function update(patch: Partial<PageBuilderBlock>, historyGroup?: string) {
    commitBlocks(
      (current) =>
        current.map((block) =>
          block.id === selectedId
            ? ({ ...block, ...patch } as PageBuilderBlock)
            : block,
        ),
      historyGroup,
    );
  }

  function replaceSelected(next: PageBuilderBlock, historyGroup?: string) {
    commitBlocks(
      (current) =>
        current.map((block) => (block.id === next.id ? next : block)),
      historyGroup,
    );
  }

  function endHistoryGroup() {
    historyGroupRef.current = null;
  }

  function addFromLibrary(block: PageBuilderBlockInput) {
    setLibraryOpen(false);
    setCanvasFocusId(add(block));
  }

  function openDataFromLibrary(tool: PageDataToolKey) {
    restoreSourceDataFocusRef.current = false;
    sourceDataTriggerRef.current = libraryTriggerRef.current;
    setLibraryOpen(false);
    setActiveDataSelection({ tool });
    setSourceDataOpen(true);
  }

  function closeLibrary() {
    setLibraryOpen(false);
    libraryTriggerRef.current?.focus();
  }

  function newFormBlock(): PageBuilderBlockInput {
    return {
      type: "form",
      title: "Konsultasi",
      showTitle: true,
      description: "Isi data Anda, lalu lanjut ke WhatsApp.",
      showDescription: true,
      submitLabel: "Simpan data",
      privacyNotice:
        "Data Anda disimpan oleh KGJ untuk menindaklanjuti konsultasi.",
      thankYouTitle: "Terima kasih",
      thankYouMessage:
        "Data Anda sudah kami terima. Lanjutkan ke WhatsApp untuk menghubungi cabang.",
      continueLabel: "Lanjut ke WhatsApp",
      autoWhatsapp: false,
      assignmentId: catalog.products.find((product) => product.assignment)!
        .assignment!.id,
      fields: [
        {
          id: crypto.randomUUID(),
          name: "nama",
          label: "Nama",
          type: "text",
          placeholder: "",
          help: "",
          required: true,
          options: [],
        },
      ],
      width: "full",
      isVisible: true,
    };
  }

  const activeSectionKeys = new Set(
    catalog.sections.map((section) => section.sectionKey),
  );
  const libraryItems: BlockLibraryItem[] = blockLibrary.map((item) => {
    if (item.sectionKey && !activeSectionKeys.has(item.sectionKey))
      return {
        ...item,
        description:
          "Belum aktif. Pilih untuk mengaktifkan dan menambahkannya.",
      };
    if (item.key === "form" && !hasActiveProductCta)
      return {
        ...item,
        description: "Perlu Tombol WhatsApp aktif. Pilih untuk mengaturnya.",
      };
    return item;
  });

  function activateSection(
    sectionKey: SectionBlock["sectionKey"],
    addToCanvas: boolean,
  ) {
    if (activatingSection) return;
    setActivatingSection(sectionKey);
    setMessage("Mengaktifkan section...");
    startTransition(async () => {
      try {
        const result = await activateBranchSection(branchId, sectionKey);
        if (result.ok) {
          if (addToCanvas)
            setCanvasFocusId(
              add({
                type: "section",
                sectionKey,
                width: "full",
                isVisible: true,
              }),
            );
          router.refresh();
        }
        setMessage(result.message);
      } catch {
        setMessage("Gagal mengaktifkan section. Coba lagi.");
      } finally {
        setActivatingSection(null);
      }
    });
  }

  function selectLibraryItem(item: BlockLibraryItem) {
    if (item.sectionKey && !activeSectionKeys.has(item.sectionKey)) {
      setLibraryOpen(false);
      activateSection(item.sectionKey, true);
      return;
    }
    if (item.sectionKey) {
      addFromLibrary({
        type: "section",
        sectionKey: item.sectionKey,
        width: "full",
        isVisible: true,
      });
      return;
    }
    switch (item.key) {
      case "text":
        addFromLibrary({
          type: "rich_text",
          text: "Tulis pesan Anda di sini.",
          width: "full",
          isVisible: true,
        });
        return;
      case "whatsapp":
        openDataFromLibrary("cta");
        return;
      case "link":
        openDataFromLibrary("links");
        return;
      case "image":
        addFromLibrary({
          type: "image",
          path: "",
          alt: "",
          width: "full",
          isVisible: true,
        });
        return;
      case "form":
        if (!hasActiveProductCta) {
          setMessage("Tambahkan tombol WhatsApp aktif sebelum membuat form.");
          openDataFromLibrary("cta");
          return;
        }
        addFromLibrary(newFormBlock());
        return;
      case "spacer":
        addFromLibrary({
          type: "spacer",
          spacingPx: 32,
          showDivider: false,
          width: "full",
          isVisible: true,
        });
        return;
    }
  }

  function retrySave() {
    if (saveFailure === "conflict") {
      if (
        !window.confirm(
          "Perubahan lokal belum tersimpan akan hilang. Muat versi terbaru?",
        )
      )
        return;
      window.location.reload();
      return;
    }
    setMessage("Mencoba menyimpan kembali...");
    setSaveFailure(null);
    setSaveRetry((current) => current + 1);
  }

  function remove(id: string) {
    historyGroupRef.current = null;
    const index = blocks.findIndex((block) => block.id === id);
    const removed = blocks[index];
    if (!removed) return;
    commitBlocks((current) => current.filter((block) => block.id !== id));
    setSelectedId((current) => (current === id ? null : current));
    setRemovedBlock({ block: removed, index });
    setMessage(`${label(removed, catalog)} dihapus dari kanvas.`);
  }

  function undoRemove() {
    if (!removedBlock) return;
    historyGroupRef.current = null;
    commitBlocks((current) => [
      ...current.slice(0, removedBlock.index),
      removedBlock.block,
      ...current.slice(removedBlock.index),
    ]);
    setSelectedId(removedBlock.block.id);
    setMessage(`${label(removedBlock.block, catalog)} dikembalikan ke kanvas.`);
    setRemovedBlock(null);
  }

  function move(from: number, to: number) {
    if (from === to) return;
    historyGroupRef.current = null;
    commitBlocks((current) => {
      const next = [...current];
      const [block] = next.splice(from, 1);
      next.splice(to, 0, block);
      return next;
    });
    setMessage(
      `${label(blocks[from], catalog)} dipindahkan ke urutan ${to + 1} dari ${blocks.length}.`,
    );
    setRemovedBlock(null);
  }

  function moveBlockToIndex(id: string, to: number) {
    historyGroupRef.current = null;
    commitBlocks((current) => {
      const from = current.findIndex((block) => block.id === id);
      if (from < 0 || from === to) return current;
      const next = [...current];
      const [block] = next.splice(from, 1);
      next.splice(to, 0, block);
      return next;
    });
    setMessage("Urutan blok diperbarui.");
    setRemovedBlock(null);
  }

  function endTouchDrag() {
    touchDragIdRef.current = null;
    setTouchDragId(null);
    setDragOverIndex(null);
  }

  function openSourceData(
    event: MouseEvent<HTMLButtonElement>,
    selection: PageDataSelection | null = null,
  ) {
    restoreSourceDataFocusRef.current = false;
    sourceDataTriggerRef.current = event.currentTarget;
    setActiveDataSelection(selection);
    setSourceDataOpen(true);
  }

  function openCtaSourceData(event: MouseEvent<HTMLButtonElement>) {
    restoreSourceDataFocusRef.current = false;
    sourceDataTriggerRef.current = event.currentTarget;
    setActiveDataSelection({ tool: "cta" });
    setSourceDataOpen(true);
  }

  function closeSourceData() {
    restoreSourceDataFocusRef.current = true;
    setActiveDataSelection(null);
    setSourceDataOpen(false);
  }

  function closeSourceDataForCanvas(id: string) {
    restoreSourceDataFocusRef.current = false;
    setActiveDataSelection(null);
    setCanvasFocusId(id);
    setSourceDataOpen(false);
  }

  function publishOldDraft() {
    historyGroupRef.current = null;
    startTransition(async () => {
      setPendingKind("old-draft");
      try {
        const result = await savePageBuilder(branchId, blocks, savedRevision);
        setMessage(result.message);
        if (result.ok) {
          setSavedBlocks(blocks);
          setSavedRevision(result.revision);
          setOldDraftPending(false);
          setSaveFailure(null);
          window.dispatchEvent(new Event("kgj:admin-saved"));
        } else {
          setSaveFailure(result.conflict ? "conflict" : "error");
        }
      } catch {
        setMessage("Draft lama belum dapat diterbitkan. Coba lagi.");
      } finally {
        setPendingKind(null);
      }
    });
  }

  function keepPublicVersion() {
    if (savedRevision === null) return;
    if (
      hasUnsavedChanges &&
      !window.confirm("Perubahan di kanvas akan dibuang. Lanjutkan?")
    )
      return;
    startTransition(async () => {
      setPendingKind("old-draft");
      try {
        const result = await discardUnpublishedBuilderDraft(
          branchId,
          savedRevision,
        );
        setMessage(result.message);
        if (result.ok) {
          setSavedBlocks(blocks);
          window.location.reload();
        } else if (result.conflict) {
          setSaveFailure("conflict");
        }
      } catch {
        setMessage("Versi publik belum dapat dipakai. Coba lagi.");
      } finally {
        setPendingKind(null);
      }
    });
  }

  return (
    <section
      className="overflow-clip rounded-2xl border border-border bg-card"
      aria-labelledby="builder-title"
    >
      <header className="border-b border-border bg-card px-5 py-5 sm:px-7">
        {(context || contextActions) && (
          <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-border pb-5">
            <div className="min-w-0">{context}</div>
            {contextActions && (
              <div className="flex flex-wrap items-center gap-3">
                {contextActions}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <h1 id="builder-title" className="font-serif text-3xl font-bold">
              Builder Link Bio
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {context ? "Setiap" : `${branchName} · setiap`} perubahan
              tersimpan otomatis dan langsung tayang.
            </p>
            <p
              role="status"
              aria-live="polite"
              className="mt-3 inline-flex min-h-7 items-center rounded-full bg-secondary px-3 text-xs font-semibold text-muted-foreground"
            >
              {pending
                ? pendingKind === "old-draft"
                  ? "Memproses draft lama..."
                  : "Menyimpan..."
                : hasUnsavedChanges
                  ? saveFailure === "conflict"
                    ? "Versi lain sudah tersimpan"
                    : saveFailure
                      ? "Penyimpanan belum berhasil"
                      : (saveIssue ?? "Perubahan akan tersimpan dan tayang")
                  : oldDraftPending
                    ? "Draft lama belum diterbitkan"
                    : savedRevision === null
                      ? "Halaman publik masih memakai susunan sebelumnya. Perubahan pertama di kanvas langsung tayang."
                      : "Tersimpan dan tayang"}
            </p>
            {oldDraftPending && (
              <div
                role="region"
                aria-label="Draft lama"
                className="mt-3 max-w-xl rounded-xl border border-[var(--kgj-accent)] bg-[var(--kgj-accent-soft)]/40 p-4 text-sm leading-6"
              >
                <p className="font-semibold">
                  Halaman ini punya draft lama yang belum diterbitkan.
                </p>
                <p className="mt-1 text-muted-foreground">
                  Kanvas menampilkan draft tersebut. Sekarang setiap perubahan
                  langsung tayang, jadi pilih dulu: terbitkan draft ini, atau
                  buang dan pakai versi yang sedang tayang.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending || !draftReadiness.success}
                    onClick={publishOldDraft}
                    className="min-h-11 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-[var(--kgj-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                  >
                    Terbitkan draft lama
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={keepPublicVersion}
                    className="min-h-11 rounded-full border border-border bg-card px-4 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                  >
                    Pakai versi publik
                  </button>
                </div>
              </div>
            )}
            {hiddenBlockCount > 0 && (
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {hiddenBlockCount} blok belum tampil di halaman publik.
                </span>{" "}
                {repairIssue && repairBlock && (
                  <>
                    {label(repairBlock, catalog)}: {repairIssue}
                  </>
                )}
              </p>
            )}
            {hiddenBlockCount > 0 && repairIssue && repairBlock && (
              <button
                type="button"
                onClick={() => {
                  setSelectedId(repairBlock.id);
                  if (
                    !referenceIssue &&
                    repairBlock.type === "form" &&
                    validationIssue?.path.includes("googleSheets")
                  ) {
                    repairFormIdRef.current = repairBlock.id;
                    setInspectorTab({
                      blockId: repairBlock.id,
                      tab: "delivery",
                    });
                    setRepairRequest((current) => current + 1);
                  } else {
                    inspectorHeadingRef.current?.scrollIntoView?.({
                      block: "nearest",
                    });
                    inspectorHeadingRef.current?.focus();
                  }
                }}
                className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Perbaiki {label(repairBlock, catalog)}
              </button>
            )}
            {needsPrivacyUrl && (
              <p
                role="status"
                aria-live="polite"
                className="mt-2 text-xs leading-5 text-muted-foreground"
              >
                Form dapat menyimpan data pengunjung. Tambahkan URL kebijakan
                privasi di{" "}
                <Link
                  href="/admin/settings"
                  className="font-semibold underline underline-offset-4"
                >
                  Standar &amp; Template KGJ
                </Link>{" "}
                sebelum halaman digunakan secara publik.
              </p>
            )}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 xl:w-auto xl:justify-end">
            <button
              type="button"
              disabled={!history.past.length}
              onClick={undo}
              className="min-h-11 rounded-full border border-border px-4 text-sm font-bold disabled:opacity-50"
            >
              Batalkan
            </button>
            <button
              type="button"
              disabled={!history.future.length}
              onClick={redo}
              className="min-h-11 rounded-full border border-border px-4 text-sm font-bold disabled:opacity-50"
            >
              Ulangi
            </button>
            <button
              type="button"
              onClick={openSourceData}
              className="min-h-11 rounded-full border border-border px-4 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Semua data halaman
            </button>
            {saveFailure && (
              <button
                type="button"
                onClick={retrySave}
                className="min-h-11 rounded-full border border-border px-4 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {saveFailure === "conflict"
                  ? "Muat versi terbaru"
                  : "Coba lagi"}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(22rem,26rem)]">
        <div className="bg-[var(--kgj-accent-soft)]/35 p-5 sm:p-7 xl:min-h-[38rem]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Kanvas halaman</h2>
            <div
              role="group"
              aria-label="Tampilan area kerja"
              className="inline-flex gap-1 rounded-full bg-card p-1"
            >
              {(["edit", "preview"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={workspaceView === view}
                  onClick={() => setWorkspaceView(view)}
                  className={`min-h-10 rounded-full px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    workspaceView === view
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-secondary"
                  }`}
                >
                  {view === "edit" ? "Edit" : "Pratinjau"}
                </button>
              ))}
            </div>
          </div>
          {workspaceView === "preview" ? (
            <div className="mt-5">{preview}</div>
          ) : (
            <div className="mx-auto mt-5 w-full max-w-[26rem] rounded-[2rem] border border-border bg-background p-3 sm:p-4">
              <p className="px-1 pb-3 text-center text-xs leading-5 text-muted-foreground">
                Pilih blok untuk mengubah isinya. Seret atau gunakan Naik/Turun
                untuk mengubah urutan.
              </p>
              <ol
                className="space-y-2"
                onDragOver={(event) => event.preventDefault()}
              >
                {blocks.map((block, index) => (
                  <li
                    key={block.id}
                    ref={(element) => {
                      if (element)
                        canvasBlockRefs.current.set(block.id, element);
                      else canvasBlockRefs.current.delete(block.id);
                    }}
                    data-builder-index={index}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/plain", String(index));
                      setDragOverIndex(index);
                    }}
                    onDragEnd={() => setDragOverIndex(null)}
                    onDragEnter={() => setDragOverIndex(index)}
                    onDrop={(event) => {
                      const from = Number(
                        event.dataTransfer.getData("text/plain"),
                      );
                      if (Number.isInteger(from)) move(from, index);
                      setDragOverIndex(null);
                    }}
                    className={`scroll-mt-20 rounded-2xl border bg-card p-3 transition-[border-color,background-color] lg:scroll-mt-4 hover:border-[var(--kgj-accent)] focus-within:border-[var(--kgj-accent)] ${
                      selectedId === block.id
                        ? "border-[var(--kgj-accent)] ring-2 ring-[var(--kgj-accent-soft)]"
                        : block.isVisible
                          ? "border-border"
                          : "border-dashed border-border"
                    } ${touchDragId === block.id ? "opacity-60" : ""} ${
                      dragOverIndex === index && touchDragId !== block.id
                        ? "border-dashed border-[var(--kgj-accent)] bg-[var(--kgj-accent-soft)]/30"
                        : ""
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        data-builder-drag-handle
                        data-dragging={touchDragId === block.id || undefined}
                        className="mt-0.5 cursor-grab touch-none p-1 text-[var(--kgj-accent)]"
                        onPointerDown={(event) => {
                          if (event.pointerType === "mouse") return;
                          event.currentTarget.setPointerCapture?.(
                            event.pointerId,
                          );
                          touchDragIdRef.current = block.id;
                          setTouchDragId(block.id);
                        }}
                        onPointerMove={(event) => {
                          const draggedId = touchDragIdRef.current;
                          if (!draggedId) return;
                          const target = document
                            .elementFromPoint(event.clientX, event.clientY)
                            ?.closest<HTMLElement>("[data-builder-index]");
                          const targetIndex = Number(
                            target?.dataset.builderIndex,
                          );
                          if (Number.isInteger(targetIndex))
                            moveBlockToIndex(draggedId, targetIndex);
                        }}
                        onPointerUp={endTouchDrag}
                        onPointerCancel={endTouchDrag}
                        onLostPointerCapture={endTouchDrag}
                      >
                        <DragHandleIcon />
                      </span>
                      <button
                        type="button"
                        onClick={() => selectCanvasBlock(block.id)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <span className="block text-xs font-bold text-muted-foreground">
                          {label(block, catalog)}
                        </span>
                        <span className="mt-2 block">
                          <BlockCanvasPreview block={block} catalog={catalog} />
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={`size-1.5 rounded-full ${
                              block.isVisible
                                ? "bg-[var(--kgj-accent)]"
                                : "bg-muted-foreground"
                            }`}
                          />
                          {block.isVisible ? "Tampil" : "Disembunyikan"}
                          {block.width === "half" && (
                            <span>Setengah lebar</span>
                          )}
                          {block.type === "form" &&
                            block.showTitle === false && (
                              <span>Judul disembunyikan</span>
                            )}
                          {block.type === "form" &&
                            block.showDescription === false && (
                              <span>Deskripsi disembunyikan</span>
                            )}
                          {blockConfigurationIssue(block) && (
                            <span className="font-semibold text-destructive">
                              {blockConfigurationIssue(block)}
                            </span>
                          )}
                          {sourceReferenceIssue(block, catalog) && (
                            <span className="font-semibold text-destructive">
                              {sourceReferenceIssue(block, catalog)}
                            </span>
                          )}
                          {block.isVisible &&
                            !blockConfigurationIssue(block) &&
                            incompleteBlockMessages.has(block.id) && (
                              <span className="font-semibold text-destructive">
                                Belum tampil:{" "}
                                {incompleteBlockMessages.get(block.id)}
                              </span>
                            )}
                          {block.isVisible &&
                            !sourceReferenceIssue(block, catalog) &&
                            emptySectionIssue(block, catalog) && (
                              <span className="font-semibold text-destructive">
                                Belum tampil:{" "}
                                {emptySectionIssue(block, catalog)}
                              </span>
                            )}
                        </span>
                      </button>
                    </div>
                    <div className="mt-2 flex justify-end gap-1 border-t border-border pt-2">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => move(index, index - 1)}
                        className="min-h-9 rounded-full px-3 text-xs font-bold hover:bg-secondary disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                        aria-label={`Naikkan ${label(block, catalog)}`}
                      >
                        Naik
                      </button>
                      <button
                        type="button"
                        disabled={index === blocks.length - 1}
                        onClick={() => move(index, index + 1)}
                        className="min-h-9 rounded-full px-3 text-xs font-bold hover:bg-secondary disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                        aria-label={`Turunkan ${label(block, catalog)}`}
                      >
                        Turun
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(block.id)}
                        className="min-h-9 rounded-full px-3 text-xs font-bold text-destructive hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
              {blocks.length === 0 && (
                <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm leading-6 text-muted-foreground">
                  Halaman masih kosong. Pilih Tambah blok untuk mulai menyusun.
                </p>
              )}
              {removedBlock && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm"
                >
                  <span>Blok dihapus dari draft.</span>
                  <button
                    type="button"
                    onClick={undoRemove}
                    className="min-h-10 font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    Urungkan
                  </button>
                </div>
              )}
              <button
                ref={libraryTriggerRef}
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-dashed border-[var(--kgj-accent)] bg-card text-sm font-bold text-[var(--kgj-accent)] transition-colors hover:bg-[var(--kgj-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <BlockIcon name="plus" className="size-5" />
                Tambah blok
              </button>
            </div>
          )}
        </div>

        <aside className="border-t border-border bg-card p-5 xl:border-t-0 xl:border-l">
          <div className="xl:sticky xl:top-4 xl:-mx-2 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto xl:overscroll-contain xl:px-2">
            <h2
              ref={inspectorHeadingRef}
              tabIndex={-1}
              className="scroll-mt-20 font-semibold lg:scroll-mt-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Pengaturan blok
            </h2>
            {selected ? (
              <div className="mt-4 space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Sedang mengatur: {label(selected, catalog)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCanvasFocusId(selected.id)}
                    className="min-h-11 rounded-full px-1 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 xl:hidden"
                  >
                    Kembali ke kanvas
                  </button>
                </div>
                <fieldset className="space-y-3 border-b border-border pb-4">
                  <legend className="font-semibold">Visibilitas blok</legend>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected.isVisible}
                      onChange={(event) =>
                        update({ isVisible: event.target.checked })
                      }
                    />
                    Tampilkan blok
                  </label>
                  {selected.width === "half" && (
                    <label className="block">
                      Lebar blok lama
                      <select
                        value={selected.width}
                        onChange={(event) =>
                          update({
                            width: event.target.value as "full" | "half",
                          })
                        }
                        className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
                      >
                        <option value="full">Penuh</option>
                        <option value="half">Setengah</option>
                      </select>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        Blok baru selalu selebar halaman. Pilih Penuh agar blok
                        ini mengikuti susunan yang sama.
                      </span>
                    </label>
                  )}
                </fieldset>
                {inspectorTabs.length > 1 && (
                  <InspectorTabBar
                    blockId={selected.id}
                    tabs={inspectorTabs}
                    active={activeInspectorTab}
                    onSelect={(tab) =>
                      setInspectorTab({ blockId: selected.id, tab })
                    }
                  />
                )}
                <div
                  role={inspectorTabs.length > 1 ? "tabpanel" : undefined}
                  id={`inspector-panel-${selected.id}`}
                  aria-labelledby={
                    inspectorTabs.length > 1
                      ? `inspector-tab-${selected.id}-${activeInspectorTab}`
                      : undefined
                  }
                  className="space-y-4"
                >
                  {activeInspectorTab === "content" && (
                    <>
                      {selected.type === "section" &&
                        sourceReferenceIssue(selected, catalog) && (
                          <div className="border-t border-border pt-5">
                            <p className="text-sm leading-6 text-destructive">
                              {sourceReferenceIssue(selected, catalog)}
                            </p>
                            <button
                              type="button"
                              disabled={activatingSection !== null}
                              aria-busy={
                                activatingSection === selected.sectionKey ||
                                undefined
                              }
                              onClick={() =>
                                activateSection(selected.sectionKey, false)
                              }
                              className="mt-3 min-h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                            >
                              {activatingSection === selected.sectionKey
                                ? "Mengaktifkan..."
                                : "Aktifkan section"}
                            </button>
                          </div>
                        )}
                      {(selected.type === "rich_text" ||
                        selected.type === "heading") && (
                        <fieldset className="space-y-2">
                          <legend className="font-semibold">Gaya teks</legend>
                          <div className="flex gap-2">
                            <ToggleButton
                              pressed={selected.type === "heading"}
                              onClick={() =>
                                selected.type === "rich_text" &&
                                replaceSelected({
                                  id: selected.id,
                                  type: "heading",
                                  text: selected.text.trim() || "Judul bagian",
                                  level: "h2",
                                  isBold: true,
                                  isItalic: selected.isItalic ?? false,
                                  textAlign: selected.textAlign ?? "left",
                                  width: selected.width,
                                  isVisible: selected.isVisible,
                                })
                              }
                            >
                              Judul
                            </ToggleButton>
                            <ToggleButton
                              pressed={selected.type === "rich_text"}
                              onClick={() =>
                                selected.type === "heading" &&
                                replaceSelected({
                                  id: selected.id,
                                  type: "rich_text",
                                  text: selected.text,
                                  isItalic: selected.isItalic,
                                  textAlign: selected.textAlign,
                                  width: selected.width,
                                  isVisible: selected.isVisible,
                                })
                              }
                            >
                              Paragraf
                            </ToggleButton>
                          </div>
                        </fieldset>
                      )}
                      {selected.type === "rich_text" && (
                        <>
                          <Editor
                            label="Teks"
                            value={selected.text}
                            onChange={(text) => update({ text }, "rich-text")}
                            onBlur={endHistoryGroup}
                          />
                        </>
                      )}
                      {selected.type === "heading" && (
                        <>
                          <Editor
                            label="Judul"
                            value={selected.text}
                            onChange={(text) => update({ text }, "heading")}
                            onBlur={endHistoryGroup}
                          />
                        </>
                      )}
                      {selected.type === "html" && (
                        <>
                          <label className="block">
                            Kode HTML lama
                            <textarea
                              readOnly
                              value={selected.html}
                              className="mt-1 min-h-20 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-muted-foreground"
                            />
                          </label>
                          <p className="text-xs leading-5 text-muted-foreground">
                            Blok lama ini dipertahankan agar konten yang sudah
                            terbit tidak berubah dan tidak dapat diedit. Blok
                            baru menggunakan Teks atau Judul. Script, iframe,
                            dan kode yang tidak didukung tidak akan ditampilkan.
                          </p>
                        </>
                      )}
                      {selected.type === "image" && (
                        <>
                          <ImageBlockEditor
                            branchId={branchId}
                            path={selected.path}
                            onUploaded={(path) =>
                              update({ path }, "image-upload")
                            }
                          />
                          <Editor
                            label="Teks alternatif"
                            value={selected.alt}
                            onChange={(alt) => update({ alt }, "image-alt")}
                            onBlur={endHistoryGroup}
                          />
                          <Editor
                            label="Keterangan gambar"
                            value={selected.caption ?? ""}
                            onChange={(caption) =>
                              update(
                                { caption: caption || undefined },
                                "image-caption",
                              )
                            }
                            onBlur={endHistoryGroup}
                          />
                          <p className="text-xs leading-5 text-muted-foreground">
                            Teks alternatif diperlukan agar gambar dapat
                            dipahami pembaca layar. Keterangan tampil di bawah
                            gambar dan boleh dikosongkan.
                          </p>
                        </>
                      )}
                      {selected.type === "section" &&
                        sectionSupportsPublicTitle(selected.sectionKey) && (
                          <SectionTitleEditor
                            key={selected.id}
                            part="content"
                            block={selected}
                            sourceTitle={
                              catalog.sections.find(
                                (section) =>
                                  section.sectionKey === selected.sectionKey,
                              )?.publicTitle ?? null
                            }
                            label={
                              catalog.sections.find(
                                (section) =>
                                  section.sectionKey === selected.sectionKey,
                              )?.label ?? label(selected, catalog)
                            }
                            onChange={(title) =>
                              update({ title }, "section-title")
                            }
                          />
                        )}
                      {selected.type === "section" &&
                        selected.sectionKey === "footer" && (
                          <p className="text-sm leading-6 text-muted-foreground">
                            Footer menampilkan nama halaman dan tautan privasi
                            dari Standar &amp; Template KGJ.
                          </p>
                        )}
                      {inlineEditor && (
                        <InlineDataEditor
                          title={inlineEditor.title}
                          description={inlineEditor.description}
                        >
                          {inlineEditor.node}
                        </InlineDataEditor>
                      )}
                      {selectedDataContext &&
                        selectedDataContext.actions.length > 0 &&
                        !inlineEditor && (
                          <div className="border-t border-border pt-5">
                            <p className="font-semibold">Data untuk blok ini</p>
                            {selected.type !== "section" &&
                              sourceReferenceIssue(selected, catalog) && (
                                <p
                                  role="alert"
                                  className="mt-2 text-sm leading-6 text-destructive"
                                >
                                  {sourceReferenceIssue(selected, catalog)}
                                </p>
                              )}
                            <div className="mt-3 grid gap-2">
                              {selectedDataContext.actions.map((action) => (
                                <button
                                  key={`${action.tool}-${action.label}`}
                                  type="button"
                                  onClick={(event) =>
                                    openSourceData(event, action)
                                  }
                                  className="min-h-11 rounded-lg border border-border px-4 py-2 text-left text-sm font-bold transition-colors hover:border-[var(--kgj-accent)] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                                >
                                  Atur {action.label}
                                  <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">
                                    {catalog.sourceSummary.find(
                                      (item) =>
                                        item.id ===
                                        pageDataToolSummaryIds[action.tool],
                                    )?.detail ??
                                      "Siap dikelola untuk cabang ini."}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </>
                  )}
                  {activeInspectorTab === "style" && (
                    <>
                      {selected.type === "rich_text" && (
                        <TypographyEditor
                          key={selected.id}
                          typography={selected}
                          showFontSize
                          onChange={(patch) => update(patch, "rich-text-style")}
                        />
                      )}
                      {selected.type === "heading" && (
                        <TypographyEditor
                          key={selected.id}
                          typography={selected}
                          showFontSize
                          onChange={(patch) => update(patch, "heading-style")}
                        />
                      )}
                      {selected.type === "image" && (
                        <ImageAppearanceEditor
                          image={selected}
                          onChange={(patch) => update(patch, "image-style")}
                        />
                      )}
                      {selected.type === "spacer" && (
                        <SpacerEditor
                          spacer={selected}
                          onChange={(patch) => update(patch)}
                        />
                      )}
                      {selected.type === "product_cta" && (
                        <ButtonAppearanceEditor
                          styleOptions={[
                            ["primary", "Hitam"],
                            ["soft", "Lembut"],
                            ["outline", "Garis"],
                          ]}
                          buttonStyle={selected.buttonStyle ?? "primary"}
                          textAlign={selected.textAlign ?? "center"}
                          showDescription={selected.showDescription ?? true}
                          onChange={(patch) => update(patch, "cta-style")}
                        />
                      )}
                      {selected.type === "link" && (
                        <ButtonAppearanceEditor
                          styleOptions={[
                            ["auto", "Ikuti tautan"],
                            ["primary", "Hitam"],
                            ["soft", "Lembut"],
                            ["outline", "Garis"],
                            ["card", "Kartu"],
                          ]}
                          buttonStyle={selected.buttonStyle ?? "auto"}
                          textAlign={selected.textAlign ?? "left"}
                          onChange={({ buttonStyle, ...patch }) =>
                            update(
                              buttonStyle === undefined
                                ? patch
                                : {
                                    ...patch,
                                    buttonStyle:
                                      buttonStyle === "auto"
                                        ? undefined
                                        : (buttonStyle as Exclude<
                                            typeof selected.buttonStyle,
                                            undefined
                                          >),
                                  },
                              "link-style",
                            )
                          }
                        />
                      )}
                      {selected.type === "section" &&
                        sectionSupportsPublicTitle(selected.sectionKey) && (
                          <SectionTitleEditor
                            key={`${selected.id}-style`}
                            part="style"
                            block={selected}
                            sourceTitle={null}
                            label={label(selected, catalog)}
                            onChange={(title) =>
                              update({ title }, "section-title")
                            }
                          />
                        )}
                      {selected.type === "section" && (
                        <SectionAppearanceEditor
                          sectionKey={selected.sectionKey}
                          appearance={selected.appearance ?? {}}
                          onChange={(patch) =>
                            update(
                              {
                                appearance: withoutUndefined({
                                  ...selected.appearance,
                                  ...patch,
                                }),
                              },
                              "section-appearance",
                            )
                          }
                        />
                      )}
                    </>
                  )}
                  {selected.type === "form" && (
                    <>
                      <FormEditor
                        key={selected.id}
                        group={activeInspectorTab}
                        form={selected}
                        branchId={branchId}
                        canManageFormMeta={canManageFormMeta}
                        products={catalog.products}
                        googleSheetsConfigured={googleSheetsConfigured}
                        googleSheetsServiceAccountEmail={
                          googleSheetsServiceAccountEmail
                        }
                        initialConfigurationOpen={initialConfigurationOpen}
                        onChange={(form, historyGroup) =>
                          update(form, historyGroup)
                        }
                        onEditEnd={endHistoryGroup}
                        onManageCta={openCtaSourceData}
                      />
                      <Link
                        hidden={activeInspectorTab !== "content"}
                        href={`/admin/form-responses?branchId=${branchId}&formId=${selected.id}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        Lihat respons form ini
                      </Link>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                Klik blok di kanvas untuk mengubah isinya, seret untuk mengubah
                urutan, atau pilih Tambah blok untuk menambah bagian baru.
              </p>
            )}
          </div>
        </aside>
      </div>
      {sourceDataOpen && (
        <SourceDataDrawer
          summary={catalog.sourceSummary}
          usedTools={
            new Set(
              pageDataRows
                .filter(({ tool }) =>
                  blocks.some(
                    (block) =>
                      block.isVisible &&
                      pageDataBlockUse[tool as keyof typeof pageDataBlockUse](
                        block,
                      ),
                  ),
                )
                .map(({ tool }) => tool),
            )
          }
          activeSelection={activeDataSelection}
          tools={dataTools}
          onShowAll={() => setActiveDataSelection(null)}
          onSelect={setActiveDataSelection}
          onAddToCanvas={addPageDataBlock}
          onPlaceWhenReady={placePageDataBlockWhenReady}
          isOnCanvas={isPageDataBlockOnCanvas}
          onClose={closeSourceData}
          canManageTracking={canManageFormMeta}
          formResponsesHref={`/admin/form-responses?branchId=${branchId}`}
        />
      )}
      {libraryOpen && (
        <BlockLibraryDialog
          items={libraryItems}
          onSelect={selectLibraryItem}
          onClose={closeLibrary}
        />
      )}
      {message && (
        <p role="status" className="border-t border-border px-6 py-3 text-sm">
          {message}
        </p>
      )}
    </section>
  );
}

function PageDataRow({
  label: rowLabel,
  detail,
  usage,
  onClick,
  href,
}: {
  label: string;
  detail: string;
  usage?: string;
} & (
  { onClick: () => void; href?: never } | { href: string; onClick?: never }
)) {
  const className =
    "flex min-h-14 w-full items-center gap-4 py-3 text-left text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2";
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{rowLabel}</span>{" "}
        <span className="block text-muted-foreground">{detail}</span>
      </span>{" "}
      {usage && (
        <span className="shrink-0 text-xs text-muted-foreground">{usage}</span>
      )}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4 shrink-0"
      >
        <path d="m9 6 6 6-6 6" />
      </svg>
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

const inspectorTabLabels: Record<InspectorTabId, string> = {
  content: "Isi",
  style: "Tampilan",
  delivery: "Pengiriman & tracking",
};

function blockInspectorTabs(
  block: PageBuilderBlock,
): { id: InspectorTabId; label: string }[] {
  const ids: InspectorTabId[] =
    block.type === "html"
      ? ["content"]
      : block.type === "spacer"
        ? ["style"]
        : block.type === "form"
          ? ["content", "style", "delivery"]
          : ["content", "style"];
  return ids.map((id) => ({ id, label: inspectorTabLabels[id] }));
}

function inlineBlockEditor(block: PageBuilderBlock, editors: BlockEditors) {
  if (block.type === "product_cta") {
    const node = editors.products?.[block.assignmentId];
    return node
      ? {
          title: "Isi tombol WhatsApp",
          description:
            "Nama, deskripsi, label, dan pesan tombol ini. Simpan untuk langsung menayangkannya.",
          node,
        }
      : null;
  }
  if (block.type === "link") {
    const node = editors.links?.[block.linkId];
    return node
      ? {
          title: "Isi tautan",
          description:
            "Label dan alamat tautan ini. Simpan untuk langsung menayangkannya.",
          node,
        }
      : null;
  }
  if (block.type !== "section") return null;
  const editor =
    block.sectionKey === "profile_logo"
      ? {
          node: editors.logo,
          title: "Logo",
          description: "Unggah logo yang tampil di atas profil.",
        }
      : block.sectionKey === "brand_header"
        ? {
            node: editors.profile,
            title: "Isi profil",
            description:
              "Nama, judul singkat, dan deskripsi cabang. Simpan untuk langsung menayangkannya.",
          }
        : block.sectionKey === "campaign_banner"
          ? {
              node: editors.campaign,
              title: "Konten unggulan yang tayang",
              description:
                "Judul, deskripsi, tujuan, dan gambar konten unggulan yang sedang tayang.",
            }
          : null;
  return editor?.node ? { ...editor, node: editor.node } : null;
}

function withoutUndefined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

function InspectorTabBar({
  blockId,
  tabs,
  active,
  onSelect,
}: {
  blockId: string;
  tabs: { id: InspectorTabId; label: string }[];
  active: InspectorTabId;
  onSelect: (tab: InspectorTabId) => void;
}) {
  const tabRefs = useRef(new Map<InspectorTabId, HTMLButtonElement>());
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    onSelect(next.id);
    tabRefs.current.get(next.id)?.focus();
  }
  return (
    <div
      role="tablist"
      aria-label="Bagian pengaturan blok"
      className="flex flex-wrap gap-1 rounded-full bg-secondary p-1"
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={(element) => {
            if (element) tabRefs.current.set(tab.id, element);
            else tabRefs.current.delete(tab.id);
          }}
          type="button"
          role="tab"
          id={`inspector-tab-${blockId}-${tab.id}`}
          aria-selected={active === tab.id}
          aria-controls={`inspector-panel-${blockId}`}
          tabIndex={active === tab.id ? 0 : -1}
          onClick={() => onSelect(tab.id)}
          onKeyDown={(event) => moveFocus(event, index)}
          className={`min-h-10 flex-1 rounded-full px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 ${
            active === tab.id
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// A data form shown in place. Its own save refreshes the builder's data; the
// canvas autosave, which raises the same saved event, does not.
function InlineDataEditor({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const savedHereRef = useRef(false);
  useEffect(() => {
    const refresh = () => {
      if (!savedHereRef.current) return;
      savedHereRef.current = false;
      window.dispatchEvent(new Event("kgj:branch-source-saved"));
    };
    window.addEventListener("kgj:admin-saved", refresh);
    return () => window.removeEventListener("kgj:admin-saved", refresh);
  }, []);
  const markSaving = () => {
    savedHereRef.current = true;
  };
  return (
    <section
      aria-label={title}
      className="space-y-3 border-t border-border pt-4"
      onSubmitCapture={markSaving}
      onChangeCapture={(event) => {
        if (
          event.target instanceof HTMLInputElement &&
          event.target.type === "file"
        )
          markSaving();
      }}
    >
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}

function ChoiceGroup<T extends string>({
  label: groupLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className="text-sm font-semibold">{groupLabel}</span>
      <div
        role="group"
        aria-label={groupLabel}
        className={`mt-2 grid gap-2 ${options.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
      >
        {options.map(([optionValue, optionLabel]) => (
          <ToggleButton
            key={optionValue}
            pressed={value === optionValue}
            onClick={() => onChange(optionValue)}
          >
            {optionLabel}
          </ToggleButton>
        ))}
      </div>
    </div>
  );
}

function CheckboxField({
  label: fieldLabel,
  checked,
  disabled = false,
  help,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  help?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4"
        />
        {fieldLabel}
      </label>
      {help && (
        <p className="text-xs leading-5 text-muted-foreground">{help}</p>
      )}
    </div>
  );
}

const alignOptions = [
  ["left", "Kiri"],
  ["center", "Tengah"],
  ["right", "Kanan"],
] as const;

const imageRatioOptions = [
  ["original", "Asli"],
  ["1:1", "1:1"],
  ["4:5", "4:5"],
  ["16:9", "16:9"],
] as const;

function ButtonAppearanceEditor({
  styleOptions,
  buttonStyle,
  textAlign,
  showDescription,
  onChange,
}: {
  styleOptions: readonly (readonly [string, string])[];
  buttonStyle: string;
  textAlign: "left" | "center" | "right";
  showDescription?: boolean;
  onChange: (patch: {
    buttonStyle?: string;
    textAlign?: "left" | "center" | "right";
    showDescription?: boolean;
  }) => void;
}) {
  return (
    <fieldset className="space-y-4">
      <legend className="font-semibold">Tampilan tombol</legend>
      <ChoiceGroup
        label="Gaya tombol"
        options={styleOptions}
        value={buttonStyle}
        onChange={(value) =>
          onChange({ buttonStyle: value as typeof buttonStyle })
        }
      />
      <ChoiceGroup
        label="Perataan teks"
        options={alignOptions}
        value={textAlign}
        onChange={(value) => onChange({ textAlign: value })}
      />
      {showDescription !== undefined && (
        <CheckboxField
          label="Tampilkan deskripsi"
          checked={showDescription}
          onChange={(checked) => onChange({ showDescription: checked })}
        />
      )}
      <p className="text-xs leading-5 text-muted-foreground">
        Gaya mengikuti warna KGJ agar teks tetap mudah dibaca. Tujuan dan
        tracking tombol tidak berubah.
      </p>
    </fieldset>
  );
}

function ImageAppearanceEditor({
  image,
  onChange,
}: {
  image: Extract<PageBuilderBlock, { type: "image" }>;
  onChange: (
    patch: Partial<Extract<PageBuilderBlock, { type: "image" }>>,
  ) => void;
}) {
  return (
    <fieldset className="space-y-4">
      <legend className="font-semibold">Tampilan gambar</legend>
      <ChoiceGroup
        label="Rasio gambar"
        options={imageRatioOptions}
        value={image.aspectRatio ?? "original"}
        onChange={(aspectRatio) => onChange({ aspectRatio })}
      />
      <ChoiceGroup
        label="Sudut gambar"
        options={[
          ["rounded", "Membulat"],
          ["square", "Kotak"],
        ]}
        value={image.corner ?? "rounded"}
        onChange={(corner) => onChange({ corner })}
      />
    </fieldset>
  );
}

function SectionAppearanceEditor({
  sectionKey,
  appearance,
  onChange,
}: {
  sectionKey: SectionBlock["sectionKey"];
  appearance: SectionAppearance;
  onChange: (patch: Partial<SectionAppearance>) => void;
}) {
  const fieldId = useId();
  const sizeOptions = [
    ["sm", "Kecil"],
    ["md", "Sedang"],
    ["lg", "Besar"],
  ] as const;
  let fields: ReactNode = null;
  if (sectionKey === "profile_logo")
    fields = (
      <>
        <ChoiceGroup
          label="Ukuran logo"
          options={sizeOptions}
          value={appearance.logoSize ?? "md"}
          onChange={(logoSize) => onChange({ logoSize })}
        />
        <ChoiceGroup
          label="Bentuk logo"
          options={[
            ["circle", "Bulat"],
            ["rounded", "Sudut membulat"],
          ]}
          value={appearance.logoShape ?? "circle"}
          onChange={(logoShape) => onChange({ logoShape })}
        />
      </>
    );
  if (sectionKey === "brand_header")
    fields = (
      <>
        <ChoiceGroup
          label="Ukuran nama"
          options={sizeOptions}
          value={appearance.nameSize ?? "md"}
          onChange={(nameSize) => onChange({ nameSize })}
        />
        <ChoiceGroup
          label="Perataan profil"
          options={alignOptions}
          value={appearance.textAlign ?? "center"}
          onChange={(textAlign) => onChange({ textAlign })}
        />
      </>
    );
  if (sectionKey === "campaign_banner")
    fields = (
      <>
        <ChoiceGroup
          label="Rasio gambar"
          options={imageRatioOptions}
          value={appearance.imageRatio ?? "4:5"}
          onChange={(imageRatio) => onChange({ imageRatio })}
        />
        <CheckboxField
          label="Tampilkan judul"
          checked={appearance.showTitle ?? true}
          onChange={(showTitle) => onChange({ showTitle })}
        />
        <CheckboxField
          label="Tampilkan deskripsi"
          checked={appearance.showDescription ?? true}
          onChange={(showDescription) => onChange({ showDescription })}
        />
      </>
    );
  if (sectionKey === "gallery") {
    const asGrid = appearance.galleryLayout === "grid";
    fields = (
      <>
        <ChoiceGroup
          label="Tata letak galeri"
          options={[
            ["carousel", "Geser"],
            ["grid", "Grid"],
          ]}
          value={appearance.galleryLayout ?? "carousel"}
          onChange={(galleryLayout) => onChange({ galleryLayout })}
        />
        <div className="text-sm">
          <label htmlFor={`${fieldId}-gallery-count`} className="block">
            Foto yang langsung tampil
          </label>
          <select
            id={`${fieldId}-gallery-count`}
            aria-describedby={`${fieldId}-gallery-count-help`}
            value={appearance.galleryInitialCount ?? 6}
            onChange={(event) =>
              onChange({ galleryInitialCount: Number(event.target.value) })
            }
            className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
          >
            {Array.from({ length: 12 }, (_, index) => index + 1).map(
              (count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ),
            )}
          </select>
          <p
            id={`${fieldId}-gallery-count-help`}
            className="mt-1 text-xs leading-5 text-muted-foreground"
          >
            Foto lainnya muncul lewat Lihat semua koleksi.
          </p>
        </div>
        <CheckboxField
          label="Geser otomatis di HP"
          checked={!asGrid && appearance.galleryAutoplay !== false}
          disabled={asGrid}
          help={
            asGrid
              ? "Grid tidak bergeser."
              : "Berhenti sendiri saat disentuh atau saat gerakan dikurangi."
          }
          onChange={(galleryAutoplay) => onChange({ galleryAutoplay })}
        />
      </>
    );
  }
  if (sectionKey === "google_reviews")
    fields = (
      <div className="text-sm">
        <label htmlFor={`${fieldId}-review-limit`} className="block">
          Jumlah ulasan yang tampil
        </label>
        <select
          id={`${fieldId}-review-limit`}
          value={appearance.reviewLimit ?? ""}
          onChange={(event) =>
            onChange({
              reviewLimit: event.target.value
                ? Number(event.target.value)
                : undefined,
            })
          }
          className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
        >
          <option value="">Semua ulasan pilihan</option>
          {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </div>
    );
  if (sectionKey === "faq")
    fields = (
      <>
        <ChoiceGroup
          label="Gaya FAQ"
          options={[
            ["card", "Kartu"],
            ["line", "Garis"],
          ]}
          value={appearance.faqStyle ?? "card"}
          onChange={(faqStyle) => onChange({ faqStyle })}
        />
        <CheckboxField
          label="Buka pertanyaan pertama"
          checked={appearance.faqOpenFirst ?? false}
          onChange={(faqOpenFirst) => onChange({ faqOpenFirst })}
        />
      </>
    );
  if (sectionKey === "footer")
    fields = (
      <>
        <ChoiceGroup
          label="Tata letak footer"
          options={[
            ["split", "Kiri-kanan"],
            ["center", "Tengah"],
          ]}
          value={appearance.footerLayout ?? "split"}
          onChange={(footerLayout) => onChange({ footerLayout })}
        />
        <CheckboxField
          label="Tampilkan tautan privasi"
          checked={appearance.showPrivacyLink ?? true}
          onChange={(showPrivacyLink) => onChange({ showPrivacyLink })}
        />
      </>
    );
  if (!fields) return null;
  return (
    <fieldset className="space-y-4 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <legend className="font-semibold">Tampilan bagian</legend>
      {fields}
    </fieldset>
  );
}

function SourceDataDrawer({
  summary,
  usedTools,
  activeSelection,
  tools,
  onShowAll,
  onSelect,
  onAddToCanvas,
  onPlaceWhenReady,
  isOnCanvas,
  onClose,
  canManageTracking,
  formResponsesHref,
}: {
  summary: Catalog["sourceSummary"];
  usedTools: ReadonlySet<PageDataToolKey>;
  activeSelection: PageDataSelection | null;
  tools: Record<PageDataToolKey, ReactNode>;
  onShowAll: () => void;
  onSelect: (selection: PageDataSelection) => void;
  onAddToCanvas: (block: PageDataCanvasBlock) => void;
  onPlaceWhenReady: (block: PageDataCanvasBlock) => void;
  isOnCanvas: (block: PageDataCanvasBlock) => boolean;
  onClose: () => void;
  canManageTracking: boolean;
  formResponsesHref: string;
}) {
  const activeTool = activeSelection?.tool ?? null;
  // Tracking is a branch setting, not page content: it never changes what
  // visitors see, and only a technical admin may change it.
  const isTracking = activeTool === "tracking";
  const portalRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const portal = portalRef.current;
    if (!portal) return;
    const bodyOverflow = document.body.style.overflow;
    const hiddenSiblings = (Array.from(document.body.children) as HTMLElement[])
      .filter((element) => element !== portal)
      .map((element) => ({
        element,
        inert: element.inert,
        ariaHidden: element.getAttribute("aria-hidden"),
      }));
    document.body.style.overflow = "hidden";
    hiddenSiblings.forEach(({ element }) => {
      element.inert = true;
      element.setAttribute("aria-hidden", "true");
    });
    return () => {
      document.body.style.overflow = bodyOverflow;
      hiddenSiblings.forEach(({ element, inert, ariaHidden }) => {
        element.inert = inert;
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      });
    };
  }, []);

  useEffect(() => titleRef.current?.focus(), [activeTool]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.target instanceof HTMLElement && event.target.closest("dialog"))
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      drawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((element) => element.tabIndex >= 0);
    if (focusable.length === 0) {
      event.preventDefault();
      drawerRef.current?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (
      event.shiftKey &&
      (document.activeElement === titleRef.current ||
        document.activeElement === first)
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <PageDataManagerProvider
      selection={activeSelection}
      onSelect={onSelect}
      onAddToCanvas={onAddToCanvas}
      onPlaceWhenReady={onPlaceWhenReady}
      isOnCanvas={isOnCanvas}
    >
      <div ref={portalRef} className="kgj-admin fixed inset-0 z-50">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[rgba(40,33,28,0.6)]"
        />
        <aside
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="source-data-title"
          aria-describedby="source-data-description"
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className="absolute inset-y-0 right-0 h-dvh w-full max-w-xl overflow-y-auto bg-card p-0 text-foreground shadow-[-16px_0_48px_-24px_rgba(40,33,28,0.45)]"
        >
          <header className="sticky top-0 z-10 flex flex-wrap items-start justify-between gap-4 border-b border-border bg-card px-6 py-5">
            <div>
              <h2
                ref={titleRef}
                id="source-data-title"
                tabIndex={-1}
                className="font-serif text-2xl font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {activeTool
                  ? `${isTracking && !canManageTracking ? "Lihat" : "Atur"} ${pageDataToolLabel(activeTool)}`
                  : "Semua data halaman"}
              </h2>
              <p
                id="source-data-description"
                className="mt-1 text-sm leading-6 text-muted-foreground"
              >
                {isTracking
                  ? canManageTracking
                    ? "Pixel dan Conversions API cabang. Pengaturan ini tidak mengubah tampilan halaman publik."
                    : "Hanya-baca: dikelola admin teknis. Pengaturan ini tidak mengubah tampilan halaman publik."
                  : activeTool
                    ? "Data cabang yang dipakai blok di halaman ini."
                    : "Data cabang yang dipakai blok di halaman. Pilih salah satu untuk mengelolanya; perubahan langsung tampil setelah disimpan."}
              </p>
            </div>
            <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
              {activeTool && (
                <button
                  type="button"
                  onClick={onShowAll}
                  className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span aria-hidden="true">←</span>
                  Semua data
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 whitespace-nowrap px-2 text-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Tutup
              </button>
            </div>
          </header>
          <div className="space-y-7 px-6 py-6">
            {activeTool ? (
              <>
                {!isTracking && (
                  <p className="rounded-xl bg-secondary px-4 py-3 text-sm leading-6 text-muted-foreground">
                    Perubahan data di sini langsung tampil di halaman publik
                    setelah disimpan.
                  </p>
                )}
                {pageDataToolSummaryIds[activeTool] && (
                  <p className="text-sm leading-6 text-muted-foreground">
                    {summary.find(
                      (item) => item.id === pageDataToolSummaryIds[activeTool],
                    )?.detail ??
                      "Belum ada data. Anda tetap dapat menambahkannya."}
                  </p>
                )}
                {/* The drawer title already names the manager, so its own
                    card and heading flatten here (heading kept for readers). Only
                    the header's own heading: a dialog opened from that header
                    keeps its visible title. */}
                <div className="[&>section]:mt-0 [&>section]:rounded-none [&>section]:bg-transparent [&>section]:p-0 [&>section]:sm:p-0 [&>section>div:first-child>div>h2]:sr-only [&>section>div:first-child>h2]:sr-only">
                  {tools[activeTool]}
                </div>
              </>
            ) : (
              <>
                <ul className="divide-y divide-border border-y border-border">
                  {pageDataRows.map(({ tool, label: rowLabel }) => {
                    const item = summary.find(
                      (entry) => entry.id === pageDataToolSummaryIds[tool],
                    );
                    return (
                      <li key={tool}>
                        <PageDataRow
                          label={item?.label ?? rowLabel}
                          detail={item?.detail ?? "Belum ada data"}
                          usage={
                            usedTools.has(tool)
                              ? "Dipakai di halaman"
                              : "Belum dipakai"
                          }
                          onClick={() => onSelect({ tool })}
                        />
                      </li>
                    );
                  })}
                </ul>
                <section aria-labelledby="branch-settings-title">
                  <h3
                    id="branch-settings-title"
                    className="text-sm font-semibold"
                  >
                    Pengaturan cabang
                  </h3>
                  <ul className="mt-2 divide-y divide-border border-y border-border">
                    <li>
                      <PageDataRow
                        label="Tracking Meta"
                        detail={
                          canManageTracking
                            ? "Pixel dan Conversions API cabang"
                            : "Pixel dan Conversions API cabang · hanya-baca"
                        }
                        onClick={() => onSelect({ tool: "tracking" })}
                      />
                    </li>
                    <li>
                      <PageDataRow
                        label="Respons form"
                        detail="Jawaban yang masuk dari Form halaman ini"
                        href={formResponsesHref}
                      />
                    </li>
                  </ul>
                </section>
              </>
            )}
          </div>
        </aside>
      </div>
    </PageDataManagerProvider>,
    document.body,
  );
}

const formFieldTypes = [
  ["text", "Jawaban singkat"],
  ["textarea", "Jawaban panjang"],
  ["email", "Email"],
  ["tel", "Nomor telepon"],
  ["number", "Angka"],
  ["date", "Tanggal"],
  ["select", "Pilihan dropdown"],
  ["radio", "Pilih satu jawaban"],
  ["checkbox", "Persetujuan / centang"],
] as const;

function fieldOptionIssue(field: PageBuilderFormField) {
  if (field.type !== "select" && field.type !== "radio") return null;
  if (field.options.length < 2) return "Tambahkan minimal dua pilihan.";
  if (field.options.some((option) => !option.trim()))
    return "Setiap pilihan harus diisi.";
  const options = field.options.map((option) =>
    option.trim().toLocaleLowerCase("id-ID"),
  );
  return new Set(options).size !== options.length
    ? "Pilihan tidak boleh sama."
    : null;
}

function nextOptionLabel(options: string[]) {
  const used = new Set(options.map((option) => option.trim()));
  let number = 1;
  while (used.has(`Pilihan ${number}`)) number += 1;
  return `Pilihan ${number}`;
}

function generatedFieldName(label: string, existingNames: string[]) {
  const base =
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[^a-z]+/, "")
      .slice(0, 36) || "pertanyaan";
  let name = base;
  let suffix = 2;
  while (existingNames.includes(name)) {
    name = `${base.slice(0, 36)}_${suffix}`;
    suffix += 1;
  }
  return name.slice(0, 40);
}

function sheetMappings(
  fields: PageBuilderFormField[],
  current: { fieldName: string; column: string }[] = [],
) {
  return reconcileSheetColumns(fields, current).fieldMappings;
}

function spreadsheetIdForInput(input: {
  spreadsheetId?: string;
  spreadsheetUrl?: string;
}) {
  if (input.spreadsheetId) return input.spreadsheetId;
  if (!input.spreadsheetUrl) return "";
  try {
    const url = new URL(input.spreadsheetUrl);
    return (
      url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/)?.[1] ?? ""
    );
  } catch {
    return "";
  }
}

function spreadsheetColumnIndex(column: string) {
  return [...column].reduce(
    (index, character) => index * 26 + character.charCodeAt(0) - 64,
    0,
  );
}

function googleSheetsConnectionMessage(code: string | null) {
  return {
    configuration: "Spreadsheet tidak memiliki tab grid yang dapat digunakan.",
    authentication: "Akun layanan Google belum dapat diautentikasi.",
    spreadsheet_access_denied:
      "Akses Spreadsheet ditolak. Bagikan sebagai Editor ke akun layanan.",
    sheets_api_disabled: "Google Sheets API belum aktif.",
    spreadsheet_not_found: "Spreadsheet tidak ditemukan.",
    rate_limited: "Google membatasi pemeriksaan sementara. Coba lagi.",
    provider_unavailable: "Layanan Google Sheets sedang bermasalah. Coba lagi.",
    session_expired:
      "Sesi berakhir. Muat ulang halaman lalu masuk lagi untuk melanjutkan.",
  }[code ?? ""];
}

const formMetaEventOptions = formMetaEventNames;
function isStandardFormSelection(
  name: string | null | undefined,
  explicit?: boolean,
) {
  return Boolean(
    name &&
    (metaCtaEventNames.some((event) => event === name) ||
      (explicit && formMetaEventNames.some((event) => event === name))),
  );
}

function FormEditor({
  form,
  branchId,
  canManageFormMeta,
  products,
  googleSheetsConfigured,
  googleSheetsServiceAccountEmail,
  initialConfigurationOpen = false,
  onChange,
  onEditEnd,
  onManageCta,
  group = "content",
}: {
  form: Extract<PageBuilderBlock, { type: "form" }>;
  branchId: string;
  canManageFormMeta: boolean;
  products: Catalog["products"];
  googleSheetsConfigured: boolean;
  googleSheetsServiceAccountEmail: string | null;
  initialConfigurationOpen?: boolean;
  onChange: (form: Partial<PageBuilderBlock>, historyGroup?: string) => void;
  onEditEnd: () => void;
  onManageCta: (event: MouseEvent<HTMLButtonElement>) => void;
  /** The inspector tab shown; the other groups stay mounted but hidden. */
  group?: InspectorTabId;
}) {
  const ctaProducts = products.filter((product) => product.assignment);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    form.fields[0]?.id ?? null,
  );
  const [dragOverFieldIndex, setDragOverFieldIndex] = useState<number | null>(
    null,
  );
  const [dragOverOptionIndex, setDragOverOptionIndex] = useState<number | null>(
    null,
  );
  const [touchDragFieldId, setTouchDragFieldId] = useState<string | null>(null);
  const touchDragFieldIdRef = useRef<string | null>(null);
  const [sheetOptions, setSheetOptions] = useState<
    { title: string; columnCount: number }[] | null
  >(null);
  const [checkingSheets, setCheckingSheets] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [copyEmailStatus, setCopyEmailStatus] = useState("");
  const [pendingCustomMode, setPendingCustomMode] = useState<{
    source: typeof form.metaConfig;
  } | null>(null);
  const metaMode =
    pendingCustomMode && pendingCustomMode.source === form.metaConfig
      ? "custom"
      : (form.metaConfig?.mode ?? "inherit");
  const [pixelInput, setPixelInput] = useState<{
    source: typeof form.metaConfig;
    value: string;
  } | null>(null);
  const metaPixelId =
    pixelInput && pixelInput.source === form.metaConfig
      ? pixelInput.value
      : form.metaConfig?.mode === "custom"
        ? form.metaConfig.pixelId
        : "";
  const [metaToken, setMetaToken] = useState("");
  const [metaTestCode, setMetaTestCode] = useState("");
  const [metaPending, setMetaPending] = useState(false);
  const [metaMessage, setMetaMessage] = useState("");
  const [verifiedGoogleSheetsFingerprint, setVerifiedGoogleSheetsFingerprint] =
    useState<string | null>(null);
  const liveFormRef = useRef(form);
  const mountedRef = useRef(true);
  useEffect(() => {
    liveFormRef.current = form;
  }, [form]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const hasSelectedCta = ctaProducts.some(
    (product) => product.assignment?.id === form.assignmentId,
  );
  const selectedCta = ctaProducts.find(
    (product) => product.assignment?.id === form.assignmentId,
  );
  const activeField =
    form.fields.find((field) => field.id === selectedFieldId) ?? form.fields[0];
  const updateFields = (
    transform: (fields: PageBuilderFormField[]) => PageBuilderFormField[],
    historyGroup?: string,
  ) => {
    const fields = transform(form.fields);
    const matching = form.metaMatching
      ? {
          emailField: fields.some(
            (field) =>
              field.name === form.metaMatching?.emailField &&
              (field.type === "email" || field.type === "text"),
          )
            ? form.metaMatching.emailField
            : undefined,
          phoneField: fields.some(
            (field) =>
              field.name === form.metaMatching?.phoneField &&
              (field.type === "tel" || field.type === "text"),
          )
            ? form.metaMatching.phoneField
            : undefined,
          firstNameField: fields.some(
            (field) =>
              field.name === form.metaMatching?.firstNameField &&
              field.type === "text",
          )
            ? form.metaMatching.firstNameField
            : undefined,
        }
      : undefined;
    onChange(
      form.submissionDestination === "google_sheets" || form.googleSheets
        ? {
            fields,
            ...(matching && { metaMatching: matching }),
            googleSheets: {
              ...(form.googleSheets ?? {
                spreadsheetId: "",
                spreadsheetUrl: "",
                sheetName: "",
              }),
              ...reconcileSheetColumns(
                fields,
                form.googleSheets?.fieldMappings,
                form.googleSheets?.retiredMappings,
                form.fields,
              ),
            },
          }
        : { fields, ...(matching && { metaMatching: matching }) },
      historyGroup,
    );
  };
  const updateField = (
    id: string,
    patch: Partial<(typeof form.fields)[number]>,
    historyGroup?: string,
  ) =>
    updateFields(
      (fields) =>
        fields.map((field) =>
          field.id === id ? { ...field, ...patch } : field,
        ),
      historyGroup,
    );

  function moveField(from: number, to: number) {
    if (from === to) return;
    updateFields((fields) => moveItem(fields, from, to));
  }

  function endTouchFieldDrag() {
    touchDragFieldIdRef.current = null;
    setTouchDragFieldId(null);
    setDragOverFieldIndex(null);
  }

  function addField(
    label: string,
    type: PageBuilderFormField["type"],
    required: boolean,
  ) {
    const field: PageBuilderFormField = {
      id: crypto.randomUUID(),
      name: generatedFieldName(label, [
        ...form.fields.map((item) => item.name),
        ...(form.googleSheets?.fieldMappings ?? []).map(
          (item) => item.fieldName,
        ),
        ...(form.googleSheets?.retiredMappings ?? []).map(
          (item) => item.fieldName,
        ),
      ]),
      label,
      type,
      placeholder: "",
      help: "",
      required,
      options:
        type === "select" || type === "radio" ? ["Pilihan 1", "Pilihan 2"] : [],
    };
    updateFields((fields) => [...fields, field]);
    setSelectedFieldId(field.id);
  }

  if (!activeField) return null;
  const activeFieldIndex = form.fields.findIndex(
    (field) => field.id === activeField.id,
  );
  const usesOptions =
    activeField.type === "select" || activeField.type === "radio";
  const optionError = fieldOptionIssue(activeField);
  const showTitle = form.showTitle !== false;
  const showDescription = form.showDescription !== false;
  const googleSheets = form.googleSheets ?? {
    spreadsheetId: "",
    spreadsheetUrl: "",
    sheetName: "",
    retiredMappings: [],
    automatic: true,
    fieldMappings: sheetMappings(form.fields),
  };
  const standardFormMetaEvent = isStandardFormSelection(
    form.metaEventName,
    form.metaStandardEvents?.submit,
  );
  const responseIdentity = form.responseIdentity ?? {};
  const googleSheetsDestinationReady =
    googleSheetsDestinationSchema.safeParse(googleSheets).success;
  const spreadsheetId = spreadsheetIdForInput(googleSheets);
  const selectedSheet = sheetOptions?.find(
    (sheet) => sheet.title === googleSheets.sheetName,
  );
  const duplicateColumns = new Set<string>();
  const hasDuplicateColumns = googleSheets.fieldMappings.some((mapping) => {
    if (duplicateColumns.has(mapping.column)) return true;
    duplicateColumns.add(mapping.column);
    return false;
  });
  const hasOutOfRangeColumn = Boolean(
    selectedSheet &&
    googleSheets.fieldMappings.some(
      (mapping) =>
        spreadsheetColumnIndex(mapping.column) > selectedSheet.columnCount,
    ),
  );
  const googleSheetsFingerprint = sheetSetupFingerprint(
    form.id,
    spreadsheetId,
    googleSheets.sheetName,
    googleSheets.fieldMappings,
    form.fields,
    googleSheets.retiredMappings ?? [],
  );
  const googleSheetsConfigurationVerified =
    verifiedGoogleSheetsFingerprint === googleSheetsFingerprint &&
    Boolean(selectedSheet) &&
    !hasDuplicateColumns &&
    !hasOutOfRangeColumn;
  const nameFields = form.fields.filter((field) => field.type === "text");
  const contactFields = form.fields.filter((field) =>
    ["text", "tel", "email"].includes(field.type),
  );
  async function checkGoogleSheetsConnection() {
    if (!spreadsheetId) {
      setConnectionError("Isi ID Spreadsheet Google Sheets terlebih dahulu.");
      setSheetOptions(null);
      setVerifiedGoogleSheetsFingerprint(null);
      return;
    }
    setCheckingSheets(true);
    setConnectionError(null);
    try {
      const response = await fetch(
        "/api/admin/forms/google-sheets/connection",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spreadsheetId }),
        },
      );
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        sheets?: { title: string; columnCount: number }[];
      } | null;
      if (!response.ok || !result?.ok || !Array.isArray(result.sheets)) {
        setSheetOptions(null);
        setVerifiedGoogleSheetsFingerprint(null);
        setConnectionError(
          googleSheetsConnectionMessage(result?.code ?? null) ??
            "Koneksi Google Sheets belum dapat diperiksa. Coba lagi.",
        );
        return;
      }
      if (result.sheets.length === 0) {
        setSheetOptions(null);
        setVerifiedGoogleSheetsFingerprint(null);
        setConnectionError(
          "Spreadsheet tidak memiliki tab grid yang dapat digunakan.",
        );
        return;
      }
      setSheetOptions(result.sheets);
      setVerifiedGoogleSheetsFingerprint(null);
    } catch {
      setSheetOptions(null);
      setVerifiedGoogleSheetsFingerprint(null);
      setConnectionError(
        "Koneksi Google Sheets belum dapat diperiksa. Coba lagi.",
      );
    } finally {
      setCheckingSheets(false);
    }
  }
  async function prepareGoogleSheet() {
    setCheckingSheets(true);
    setConnectionError(null);
    setVerifiedGoogleSheetsFingerprint(null);
    try {
      const headers = form.fields.map((field) => ({
        label: field.label,
        column:
          googleSheets.fieldMappings.find(
            (mapping) => mapping.fieldName === field.name,
          )?.column ?? "",
      }));
      const response = await fetch("/api/admin/forms/google-sheets/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId,
          sheetName: googleSheets.sheetName,
          headers,
          retiredColumns: (googleSheets.retiredMappings ?? []).map(
            (mapping) => mapping.column,
          ),
          retiredHeaders: (googleSheets.retiredMappings ?? []).flatMap(
            (mapping) =>
              mapping.label
                ? [{ column: mapping.column, label: mapping.label }]
                : [],
          ),
          fingerprint: googleSheetsFingerprint,
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
      } | null;
      if (!response.ok || !result?.ok) {
        const messages: Record<string, string> = {
          header_conflict:
            "Tab berisi data atau judul kolom yang tidak sesuai. Gunakan tab kosong baru.",
          retired_label_missing:
            "Nama kolom lama tidak tersimpan. Gunakan tab lama yang masih memiliki judul kolom, atau buat Form baru untuk menggunakan tab kosong.",
          sheet_too_large:
            "Tab terlalu besar untuk diperiksa. Gunakan tab kosong baru.",
          setup_uncertain:
            "Hasil penyiapan belum pasti. Tunggu beberapa menit, lalu periksa kembali; pengiriman Sheets ditahan sementara.",
          setup_busy: "Tab sedang digunakan. Coba lagi sebentar lagi.",
        };
        setConnectionError(
          messages[result?.code ?? ""] ??
            googleSheetsConnectionMessage(result?.code ?? null) ??
            "Kolom belum dapat disiapkan. Periksa akses Editor dan coba lagi.",
        );
        return;
      }
      const latest = liveFormRef.current;
      const latestSheets = latest.googleSheets;
      if (
        !mountedRef.current ||
        !latestSheets ||
        sheetSetupFingerprint(
          latest.id,
          spreadsheetIdForInput(latestSheets),
          latestSheets.sheetName,
          latestSheets.fieldMappings,
          latest.fields,
          latestSheets.retiredMappings ?? [],
        ) !== googleSheetsFingerprint
      )
        return;
      setSheetOptions(
        (options) =>
          options?.map((sheet) =>
            sheet.title === googleSheets.sheetName
              ? {
                  ...sheet,
                  columnCount: Math.max(
                    sheet.columnCount,
                    ...googleSheets.fieldMappings.map((mapping) =>
                      spreadsheetColumnIndex(mapping.column),
                    ),
                  ),
                }
              : sheet,
          ) ?? null,
      );
      setVerifiedGoogleSheetsFingerprint(googleSheetsFingerprint);
      onChange(
        {
          googleSheets: {
            ...googleSheets,
            automatic: true,
            setupFingerprint: googleSheetsFingerprint,
          },
        },
        "form-google-sheets-prepared",
      );
    } catch {
      setConnectionError(
        "Hasil penyiapan belum pasti. Tunggu beberapa menit, lalu periksa kembali.",
      );
    } finally {
      setCheckingSheets(false);
    }
  }
  return (
    <div className="space-y-4">
      <div hidden={group !== "content"} className="space-y-4">
        <Editor
          label="Judul form"
          value={form.title}
          onChange={(title) => onChange({ title }, "form-title")}
          onBlur={onEditEnd}
        />
        <Editor
          label="Deskripsi"
          value={form.description}
          onChange={(description) =>
            onChange({ description }, "form-description")
          }
          onBlur={onEditEnd}
        />
        <Editor
          label="Label tombol"
          value={form.submitLabel}
          onChange={(submitLabel) =>
            onChange({ submitLabel }, "form-submit-label")
          }
          onBlur={onEditEnd}
        />
        <Editor
          label="Pemberitahuan privasi"
          value={form.privacyNotice}
          onChange={(privacyNotice) =>
            onChange({ privacyNotice }, "form-privacy-notice")
          }
          onBlur={onEditEnd}
        />
        {ctaProducts.length ? (
          <div>
            <label className="block">
              Tombol WhatsApp tujuan
              <select
                value={hasSelectedCta ? form.assignmentId : ""}
                onChange={(event) =>
                  onChange({ assignmentId: event.target.value })
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
              >
                {!hasSelectedCta && (
                  <option value="" disabled>
                    Pilih tombol WhatsApp tujuan
                  </option>
                )}
                {ctaProducts.map((product) => (
                  <option key={product.id} value={product.assignment!.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            {selectedCta && (
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Tombol saat ini: {selectedCta.name}. Ubah jika form ditujukan ke
                tombol lain.
              </p>
            )}
          </div>
        ) : (
          <div className="border-y border-border py-4">
            <p className="font-semibold">
              Tombol WhatsApp tujuan belum tersedia.
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Tambahkan tombol WhatsApp aktif untuk cabang ini sebelum form
              dapat digunakan.
            </p>
            <button
              type="button"
              onClick={onManageCta}
              className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Atur tombol WhatsApp
            </button>
          </div>
        )}
        <div className="space-y-3 border-t border-border pt-4">
          <fieldset>
            <legend className="font-semibold">Pertanyaan form</legend>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Seret untuk mengurutkan. Pilih pertanyaan untuk mengubah isinya.
            </p>
            <ol
              className="mt-3 space-y-2"
              onDragOver={(event) => event.preventDefault()}
            >
              {form.fields.map((field, index) => (
                <li
                  key={field.id}
                  data-form-field-index={index}
                  draggable
                  onDragStart={(event) =>
                    event.dataTransfer.setData("text/plain", String(index))
                  }
                  onDragEnd={() => setDragOverFieldIndex(null)}
                  onDragEnter={() => setDragOverFieldIndex(index)}
                  onDrop={(event) => {
                    const from = Number(
                      event.dataTransfer.getData("text/plain"),
                    );
                    if (Number.isInteger(from)) moveField(from, index);
                    setDragOverFieldIndex(null);
                  }}
                  className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                    activeField.id === field.id
                      ? "border-[var(--kgj-accent)] bg-secondary"
                      : "border-border bg-background"
                  } ${
                    dragOverFieldIndex === index
                      ? "border-dashed border-[var(--kgj-accent)]"
                      : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    data-form-field-drag-handle
                    data-dragging={touchDragFieldId === field.id || undefined}
                    className="touch-none cursor-grab text-[var(--kgj-accent)]"
                    onPointerDown={(event) => {
                      if (event.pointerType === "mouse") return;
                      event.currentTarget.setPointerCapture?.(event.pointerId);
                      touchDragFieldIdRef.current = field.id;
                      setTouchDragFieldId(field.id);
                    }}
                    onPointerMove={(event) => {
                      const draggedId = touchDragFieldIdRef.current;
                      if (!draggedId) return;
                      const target = document
                        .elementFromPoint(event.clientX, event.clientY)
                        ?.closest<HTMLElement>("[data-form-field-index]");
                      const targetIndex = Number(
                        target?.dataset.formFieldIndex,
                      );
                      const from = form.fields.findIndex(
                        (item) => item.id === draggedId,
                      );
                      if (from >= 0 && Number.isInteger(targetIndex))
                        moveField(from, targetIndex);
                    }}
                    onPointerUp={endTouchFieldDrag}
                    onPointerCancel={endTouchFieldDrag}
                    onLostPointerCapture={endTouchFieldDrag}
                  >
                    <DragHandleIcon />
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFieldId(field.id)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="block truncate font-semibold">
                      {field.label}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {
                        formFieldTypes.find(
                          ([type]) => type === field.type,
                        )?.[1]
                      }
                      {field.required ? " · Wajib" : " · Opsional"}
                      {(field.type === "select" || field.type === "radio") &&
                        ` · ${field.options.length} pilihan`}
                      {fieldOptionIssue(field) && (
                        <span className="ml-1 font-semibold text-destructive">
                          · Perlu diperbaiki
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveField(index, index - 1)}
                    className="min-h-10 px-1 text-xs font-bold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                    aria-label={`Naikkan ${field.label}`}
                  >
                    Naik
                  </button>
                  <button
                    type="button"
                    disabled={index === form.fields.length - 1}
                    onClick={() => moveField(index, index + 1)}
                    className="min-h-10 px-1 text-xs font-bold disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                    aria-label={`Turunkan ${field.label}`}
                  >
                    Turun
                  </button>
                </li>
              ))}
            </ol>
          </fieldset>
          <fieldset className="rounded-xl border border-border p-4">
            <legend className="px-1 font-semibold">Atur pertanyaan</legend>
            <label className="block font-semibold">
              Pertanyaan
              <input
                value={activeField.label}
                onChange={(event) =>
                  updateField(
                    activeField.id,
                    { label: event.target.value },
                    `form-field-${activeField.id}-label`,
                  )
                }
                onBlur={onEditEnd}
                className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3 font-normal"
              />
            </label>
            <label className="mt-3 block">
              Jenis jawaban
              <select
                value={activeField.type}
                onChange={(event) => {
                  const type = event.target
                    .value as PageBuilderFormField["type"];
                  updateField(activeField.id, {
                    type,
                    options:
                      (type === "select" || type === "radio") &&
                      activeField.options.length < 2
                        ? ["Pilihan 1", "Pilihan 2"]
                        : activeField.options,
                  });
                }}
                className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
              >
                {formFieldTypes.map(([type, label]) => (
                  <option key={type} value={type}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {usesOptions && (
              <fieldset className="mt-4 border-t border-border pt-4">
                <legend className="font-semibold">Pilihan jawaban</legend>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Tambahkan 2–20 pilihan berbeda. Seret atau gunakan Naik/Turun
                  untuk mengurutkan.
                </p>
                <ol
                  className="mt-3 space-y-2"
                  onDragOver={(event) => event.preventDefault()}
                >
                  {activeField.options.map((option, index) => (
                    <li
                      key={`${activeField.id}-${index}`}
                      draggable
                      onDragStart={(event) =>
                        event.dataTransfer.setData("text/plain", String(index))
                      }
                      onDragEnd={() => setDragOverOptionIndex(null)}
                      onDragEnter={() => setDragOverOptionIndex(index)}
                      onDrop={(event) => {
                        const from = Number(
                          event.dataTransfer.getData("text/plain"),
                        );
                        if (Number.isInteger(from) && from !== index) {
                          updateField(activeField.id, {
                            options: moveItem(activeField.options, from, index),
                          });
                        }
                        setDragOverOptionIndex(null);
                      }}
                      className={`flex items-center gap-2 rounded-lg border p-2 ${
                        dragOverOptionIndex === index
                          ? "border-dashed border-[var(--kgj-accent)]"
                          : "border-border"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="cursor-grab text-[var(--kgj-accent)]"
                      >
                        <DragHandleIcon />
                      </span>
                      <input
                        aria-label={`Pilihan ${index + 1}`}
                        value={option}
                        onChange={(event) =>
                          updateField(
                            activeField.id,
                            {
                              options: activeField.options.map(
                                (item, itemIndex) =>
                                  itemIndex === index
                                    ? event.target.value
                                    : item,
                              ),
                            },
                            `form-field-${activeField.id}-options`,
                          )
                        }
                        onBlur={onEditEnd}
                        className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3"
                      />
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() =>
                          updateField(activeField.id, {
                            options: moveItem(
                              activeField.options,
                              index,
                              index - 1,
                            ),
                          })
                        }
                        className="min-h-10 px-1 text-xs font-bold disabled:opacity-40"
                        aria-label={`Naikkan pilihan ${index + 1}`}
                      >
                        Naik
                      </button>
                      <button
                        type="button"
                        disabled={index === activeField.options.length - 1}
                        onClick={() =>
                          updateField(activeField.id, {
                            options: moveItem(
                              activeField.options,
                              index,
                              index + 1,
                            ),
                          })
                        }
                        className="min-h-10 px-1 text-xs font-bold disabled:opacity-40"
                        aria-label={`Turunkan pilihan ${index + 1}`}
                      >
                        Turun
                      </button>
                      <button
                        type="button"
                        disabled={activeField.options.length <= 2}
                        onClick={() =>
                          updateField(activeField.id, {
                            options: activeField.options.filter(
                              (_, optionIndex) => optionIndex !== index,
                            ),
                          })
                        }
                        className="min-h-10 px-1 text-xs font-bold text-destructive disabled:opacity-40"
                        aria-label={`Hapus pilihan ${index + 1}`}
                      >
                        Hapus
                      </button>
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  disabled={activeField.options.length >= 20}
                  onClick={() =>
                    updateField(activeField.id, {
                      options: [
                        ...activeField.options,
                        nextOptionLabel(activeField.options),
                      ],
                    })
                  }
                  className="mt-3 min-h-10 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"
                >
                  Tambah pilihan
                </button>
                {optionError && (
                  <p
                    role="alert"
                    className="mt-2 text-xs leading-5 text-destructive"
                  >
                    {optionError}
                  </p>
                )}
              </fieldset>
            )}
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={activeField.required}
                onChange={(event) =>
                  updateField(activeField.id, {
                    required: event.target.checked,
                  })
                }
              />{" "}
              Wajib diisi
            </label>
            <details className="mt-3 border-t border-border pt-3">
              <summary className="cursor-pointer text-sm font-semibold">
                Pengaturan tambahan
              </summary>
              <div className="mt-3 space-y-3">
                <label className="block">
                  Contoh jawaban (opsional)
                  <input
                    value={activeField.placeholder}
                    onChange={(event) =>
                      updateField(
                        activeField.id,
                        { placeholder: event.target.value },
                        `form-field-${activeField.id}-placeholder`,
                      )
                    }
                    onBlur={onEditEnd}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  />
                </label>
                <label className="block">
                  Teks bantuan (opsional)
                  <input
                    value={activeField.help}
                    onChange={(event) =>
                      updateField(
                        activeField.id,
                        { help: event.target.value },
                        `form-field-${activeField.id}-help`,
                      )
                    }
                    onBlur={onEditEnd}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  />
                </label>
                <p className="text-xs leading-5 text-muted-foreground">
                  ID respons dibuat otomatis dan tidak berubah agar respons
                  serta ekspor lama tetap terbaca.
                </p>
              </div>
            </details>
            {form.fields.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  updateFields((fields) =>
                    fields.filter((field) => field.id !== activeField.id),
                  );
                  setSelectedFieldId(
                    form.fields[
                      activeFieldIndex === 0 ? 1 : activeFieldIndex - 1
                    ]?.id ?? null,
                  );
                }}
                className="mt-3 text-sm font-semibold text-destructive underline"
              >
                Hapus pertanyaan
              </button>
            )}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            {[
              ["Nama lengkap", "text", true],
              ["Nomor WhatsApp", "tel", true],
              ["Email", "email", false],
              ["Pertanyaan baru", "text", false],
              ["Pilihan", "select", false],
            ].map(([label, type, required]) => (
              <button
                key={String(label)}
                type="button"
                disabled={form.fields.length >= 20}
                onClick={() =>
                  addField(
                    label as string,
                    type as PageBuilderFormField["type"],
                    required as boolean,
                  )
                }
                className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"
              >
                + {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div hidden={group !== "style"} className="space-y-4">
        <fieldset className="space-y-3 border-b border-border pb-4">
          <legend className="font-semibold">Tampilan pengantar form</legend>
          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={showTitle}
                aria-describedby="form-show-title-help"
                onChange={(event) =>
                  onChange(
                    { showTitle: event.target.checked },
                    "form-show-title",
                  )
                }
                className="mt-1 size-4"
              />
              Tampilkan judul form
            </label>
            <p
              id="form-show-title-help"
              className="mt-1 pl-7 text-xs leading-5 text-muted-foreground"
            >
              Judul tetap tersimpan untuk nama aksesibel form.
            </p>
          </div>
          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={showDescription}
                aria-describedby="form-show-description-help"
                onChange={(event) =>
                  onChange(
                    { showDescription: event.target.checked },
                    "form-show-description",
                  )
                }
                className="mt-1 size-4"
              />
              Tampilkan deskripsi
            </label>
            <p
              id="form-show-description-help"
              className="mt-1 pl-7 text-xs leading-5 text-muted-foreground"
            >
              Deskripsi tetap tersimpan dan dapat ditampilkan kembali kapan
              saja.
            </p>
          </div>
        </fieldset>
        <fieldset className="space-y-3 border-y border-border py-4">
          <legend className="font-semibold">Tombol form</legend>
          <div>
            <span className="text-sm font-semibold">Posisi</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  ["left", "Kiri"],
                  ["center", "Tengah"],
                  ["right", "Kanan"],
                ] as const
              ).map(([value, label]) => (
                <ToggleButton
                  key={value}
                  pressed={(form.submitButtonAlign ?? "left") === value}
                  onClick={() =>
                    onChange(
                      { submitButtonAlign: value },
                      "form-submit-button-align",
                    )
                  }
                >
                  {label}
                </ToggleButton>
              ))}
            </div>
          </div>
          <div>
            <span className="text-sm font-semibold">Lebar</span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["auto", "Menyesuaikan isi"],
                  ["full", "Penuh"],
                ] as const
              ).map(([value, label]) => (
                <ToggleButton
                  key={value}
                  pressed={(form.submitButtonWidth ?? "auto") === value}
                  onClick={() =>
                    onChange(
                      { submitButtonWidth: value },
                      "form-submit-button-width",
                    )
                  }
                >
                  {label}
                </ToggleButton>
              ))}
            </div>
          </div>
          <div>
            <span className="text-sm font-semibold">Gaya</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  ["primary", "Utama gelap"],
                  ["soft", "Lembut"],
                  ["outline", "Outline"],
                ] as const
              ).map(([value, label]) => (
                <ToggleButton
                  key={value}
                  pressed={(form.submitButtonStyle ?? "primary") === value}
                  onClick={() =>
                    onChange(
                      { submitButtonStyle: value },
                      "form-submit-button-style",
                    )
                  }
                >
                  {label}
                </ToggleButton>
              ))}
            </div>
          </div>
        </fieldset>
      </div>
      <div hidden={group !== "delivery"} className="space-y-4">
        <section
          aria-label="Ringkasan konfigurasi Form"
          className="space-y-3 border-y border-border py-4"
        >
          <div>
            <h3 className="font-semibold">Konfigurasi Form</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Kelola penyimpanan respons, identitas pengisi, tracking Meta, dan
              pesan setelah Form dikirim dalam satu tempat.
            </p>
          </div>
          <ul className="space-y-1 text-sm leading-6">
            <li>
              <span className="font-semibold">Data: </span>
              {form.submissionDestination === "google_sheets"
                ? googleSheetsDestinationReady
                  ? `Sistem KGJ + Google Sheets · ${googleSheets.sheetName}`
                  : "Sistem KGJ + Google Sheets belum lengkap"
                : "Sistem KGJ (terenkripsi)"}
            </li>
            <li>
              <span className="font-semibold">Identitas: </span>
              {responseIdentity.nameField || responseIdentity.contactField
                ? [
                    nameFields.find(
                      (field) => field.name === responseIdentity.nameField,
                    )?.label,
                    contactFields.find(
                      (field) => field.name === responseIdentity.contactField,
                    )?.label,
                  ]
                    .filter(Boolean)
                    .join(" + ")
                : "Belum ditampilkan di daftar"}
            </li>
            <li>
              <span className="font-semibold">Tracking: </span>
              {form.metaEventName
                ? `${form.metaEventName} setelah respons tersimpan`
                : "Tidak mengirim event Meta"}
            </li>
            <li>
              <span className="font-semibold">Setelah dikirim: </span>
              Terima kasih lalu pilihan WhatsApp
            </li>
          </ul>
          <FormDialog
            title="Konfigurasi Form"
            triggerLabel="Atur konfigurasi Form"
            triggerId="builder-form-configuration-trigger"
            closeOnSave={false}
            initiallyOpen={initialConfigurationOpen}
          >
            <div className="space-y-6">
              <p className="text-sm leading-6 text-muted-foreground">
                Perubahan tersimpan otomatis dan langsung tayang. Form yang
                belum lengkap tidak ditampilkan di halaman publik.
              </p>
              <fieldset className="space-y-3 border-y border-border py-4">
                <legend className="font-semibold">
                  Identitas pada daftar respons
                </legend>
                <p className="text-xs leading-5 text-muted-foreground">
                  Pilih field yang akan membantu Marketing mengenali pengisi.
                  Nama tampil penuh, kontak disamarkan di daftar, dan jawaban
                  lengkap tetap hanya ada di detail respons.
                </p>
                <label className="block">
                  Nama pengisi
                  <select
                    value={responseIdentity.nameField ?? ""}
                    onChange={(event) =>
                      onChange(
                        {
                          responseIdentity: {
                            ...responseIdentity,
                            nameField: event.target.value || undefined,
                          },
                        },
                        "form-response-identity-name",
                      )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Tidak ditampilkan</option>
                    {nameFields.map((field) => (
                      <option key={field.id} value={field.name}>
                        {field.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  Kontak pengisi
                  <select
                    value={responseIdentity.contactField ?? ""}
                    onChange={(event) =>
                      onChange(
                        {
                          responseIdentity: {
                            ...responseIdentity,
                            contactField: event.target.value || undefined,
                          },
                        },
                        "form-response-identity-contact",
                      )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Tidak ditampilkan</option>
                    {contactFields.map((field) => (
                      <option
                        key={field.id}
                        value={field.name}
                        disabled={field.name === responseIdentity.nameField}
                      >
                        {field.label}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
              <fieldset className="space-y-3 border-y border-border py-4">
                <legend className="font-semibold">Penyimpanan respons</legend>
                <label className="block">
                  Tujuan data
                  <select
                    disabled={checkingSheets}
                    value={form.submissionDestination ?? "database"}
                    onChange={(event) => {
                      const submissionDestination = event.target.value as
                        "database" | "google_sheets";
                      onChange(
                        submissionDestination === "google_sheets"
                          ? {
                              submissionDestination,
                              googleSheets: {
                                ...googleSheets,
                                ...reconcileSheetColumns(
                                  form.fields,
                                  googleSheets.fieldMappings,
                                  googleSheets.retiredMappings,
                                ),
                              },
                            }
                          : { submissionDestination },
                        "form-submission-destination",
                      );
                    }}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="database">Sistem KGJ (terenkripsi)</option>
                    <option value="google_sheets">
                      Sistem KGJ + Google Sheets
                    </option>
                  </select>
                </label>
                <p className="text-xs leading-5 text-muted-foreground">
                  Respons selalu tersimpan terenkripsi di Sistem KGJ. Google
                  Sheets menerima salinan append-only setelahnya.
                </p>
                {form.submissionDestination === "google_sheets" && (
                  <div className="space-y-4 border-t border-border pt-4">
                    {googleSheetsServiceAccountEmail && (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold">
                          Akses Google Sheets
                        </p>
                        <p className="text-xs leading-5 text-muted-foreground">
                          Bagikan Spreadsheet sebagai Editor kepada akun layanan
                          KGJ.
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="min-w-0 break-all text-sm">
                            {googleSheetsServiceAccountEmail}
                          </code>
                          <button
                            type="button"
                            className="min-h-10 rounded-full border border-border px-4 text-sm font-bold"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  googleSheetsServiceAccountEmail,
                                );
                                setCopyEmailStatus("Email berhasil disalin.");
                              } catch {
                                setCopyEmailStatus(
                                  "Email belum dapat disalin. Salin alamat di atas secara manual.",
                                );
                              }
                            }}
                          >
                            Salin email
                          </button>
                        </div>
                        <p
                          role="status"
                          className="text-xs text-muted-foreground"
                        >
                          {copyEmailStatus}
                        </p>
                      </div>
                    )}
                    <p className="text-sm font-semibold">
                      {googleSheetsConfigurationVerified
                        ? "Kolom Form telah disiapkan"
                        : googleSheets.automatic &&
                            googleSheets.setupFingerprint ===
                              googleSheetsFingerprint
                          ? "Konfigurasi kolom tersimpan"
                          : googleSheetsConfigured
                            ? "Konfigurasi Google Sheets belum diverifikasi"
                            : "Akun layanan belum tersedia"}
                    </p>
                    <p className="-mt-3 text-xs leading-5 text-muted-foreground">
                      {googleSheetsConfigured
                        ? "Jangan edit tab saat penyiapan atau ubah baris judul setelahnya. Respons tetap tersimpan di Sistem KGJ."
                        : "Akun layanan belum dikonfigurasi. Minta admin teknis melengkapinya di Pengaturan Situs."}
                    </p>
                    <label className="block">
                      ID Spreadsheet
                      <input
                        aria-label="ID Spreadsheet"
                        disabled={checkingSheets}
                        value={spreadsheetId}
                        onChange={(event) => {
                          setSheetOptions(null);
                          setConnectionError(null);
                          setVerifiedGoogleSheetsFingerprint(null);
                          onChange(
                            {
                              googleSheets: {
                                ...googleSheets,
                                spreadsheetId: event.target.value.trim(),
                                spreadsheetUrl: "",
                              },
                            },
                            "form-google-sheets-id",
                          );
                        }}
                        onBlur={onEditEnd}
                        placeholder="Contoh: 1AbCdEf..."
                        className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                      />
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        Salin bagian URL yang berada setelah `/d/` pada Google
                        Sheets.
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={checkGoogleSheetsConnection}
                      disabled={checkingSheets || !googleSheetsConfigured}
                      className="min-h-11 rounded-full border border-border px-4 text-sm font-bold hover:bg-secondary disabled:opacity-50"
                    >
                      {checkingSheets
                        ? "Memeriksa koneksi..."
                        : "Periksa koneksi & pilih tab"}
                    </button>
                    {connectionError && (
                      <p role="alert" className="text-sm text-destructive">
                        {connectionError}
                      </p>
                    )}
                    {sheetOptions ? (
                      <label className="block">
                        Nama tab
                        <select
                          aria-label="Nama tab"
                          disabled={checkingSheets}
                          value={googleSheets.sheetName}
                          onChange={(event) => {
                            onChange(
                              {
                                googleSheets: {
                                  ...googleSheets,
                                  sheetName: event.target.value,
                                },
                              },
                              "form-google-sheets-tab",
                            );
                          }}
                          onBlur={onEditEnd}
                          className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                        >
                          <option value="">Pilih tab Spreadsheet</option>
                          {googleSheets.sheetName && !selectedSheet && (
                            <option value={googleSheets.sheetName} disabled>
                              Tab tersimpan tidak ditemukan:{" "}
                              {googleSheets.sheetName}
                            </option>
                          )}
                          {sheetOptions.map((sheet) => (
                            <option key={sheet.title} value={sheet.title}>
                              {sheet.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <label className="block">
                        Nama tab
                        <input
                          aria-label="Nama tab"
                          disabled={checkingSheets}
                          value={googleSheets.sheetName}
                          onChange={(event) =>
                            onChange(
                              {
                                googleSheets: {
                                  ...googleSheets,
                                  sheetName: event.target.value,
                                },
                              },
                              "form-google-sheets-tab",
                            )
                          }
                          onBlur={onEditEnd}
                          maxLength={100}
                          className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                        />
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                          Gunakan nama persis pada tab Spreadsheet, tanpa tanda
                          petik atau rentang seperti A:E.
                        </span>
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={prepareGoogleSheet}
                      disabled={
                        checkingSheets ||
                        !selectedSheet ||
                        !googleSheetsDestinationReady ||
                        hasDuplicateColumns
                      }
                      className="min-h-11 rounded-full border border-border px-4 text-sm font-bold hover:bg-secondary disabled:opacity-50"
                    >
                      {checkingSheets ? "Memeriksa..." : "Siapkan kolom Form"}
                    </button>
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold">
                        Kolom Form otomatis
                      </legend>
                      <p className="text-xs leading-5 text-muted-foreground">
                        Kolom mengikuti pertanyaan Form dan dipertahankan saat
                        urutan pertanyaan berubah.
                      </p>
                      {form.fields.map((field) => {
                        const mapping = googleSheets.fieldMappings.find(
                          (item) => item.fieldName === field.name,
                        ) ?? { fieldName: field.name, column: "" };
                        return (
                          <div
                            key={field.id}
                            className="flex items-center gap-3"
                          >
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                              {field.label}
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {mapping.column}
                            </span>
                          </div>
                        );
                      })}
                    </fieldset>
                    {hasDuplicateColumns && (
                      <p role="alert" className="text-sm text-destructive">
                        Setiap pertanyaan harus memakai kolom yang berbeda.
                      </p>
                    )}
                    {hasOutOfRangeColumn && !hasDuplicateColumns && (
                      <p className="text-xs text-muted-foreground">
                        Kolom tambahan akan dibuat saat penyiapan.
                      </p>
                    )}
                  </div>
                )}
              </fieldset>
              <fieldset className="space-y-3 border-b border-border pb-4">
                <legend className="font-semibold">Tracking Form</legend>
                <label className="block">
                  Sumber Meta Form
                  <select
                    disabled={!canManageFormMeta || metaPending}
                    value={metaMode}
                    onChange={(event) => {
                      const mode = event.target.value as
                        "inherit" | "disabled" | "custom";
                      setPendingCustomMode(
                        mode === "custom" ? { source: form.metaConfig } : null,
                      );
                      setMetaMessage("");
                      if (mode !== "custom")
                        onChange({ metaConfig: { mode } }, "form-meta-config");
                    }}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="inherit">Ikuti Meta cabang</option>
                    <option value="custom">Meta khusus Form</option>
                    <option value="disabled">Nonaktifkan Meta Form</option>
                  </select>
                </label>
                {!canManageFormMeta && (
                  <p className="text-xs text-muted-foreground">
                    Hanya admin teknis dapat mengubah konfigurasi Meta.
                  </p>
                )}
                {metaMode === "custom" && canManageFormMeta && (
                  <div className="space-y-3">
                    {form.metaConfig?.mode !== "custom" && (
                      <p className="text-sm text-muted-foreground">
                        Konfigurasi khusus belum disimpan.
                      </p>
                    )}
                    <label className="block">
                      Pixel ID
                      <input
                        value={metaPixelId}
                        onChange={(event) =>
                          setPixelInput({
                            source: form.metaConfig,
                            value: event.target.value,
                          })
                        }
                        inputMode="numeric"
                        className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                      />
                    </label>
                    <label className="block">
                      Token CAPI
                      <input
                        type="password"
                        autoComplete="off"
                        value={metaToken}
                        onChange={(event) => setMetaToken(event.target.value)}
                        className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                      />
                    </label>
                    <label className="block">
                      Test Event Code (opsional)
                      <input
                        value={metaTestCode}
                        onChange={(event) =>
                          setMetaTestCode(event.target.value)
                        }
                        className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      Token disimpan terenkripsi dan tidak ditampilkan kembali.
                      Masukkan token untuk menyimpan konfigurasi baru.
                    </p>
                    <button
                      type="button"
                      disabled={metaPending}
                      className="min-h-10 rounded-full border border-border px-4 font-semibold disabled:opacity-50"
                      onClick={async () => {
                        setMetaPending(true);
                        setMetaMessage("");
                        try {
                          const result = await saveFormMetaCredentials({
                            branchId,
                            formId: form.id,
                            pixelId: metaPixelId,
                            token: metaToken,
                            testCode: metaTestCode,
                          });
                          if (result.ok) {
                            setPendingCustomMode(null);
                            setPixelInput(null);
                            onChange(
                              {
                                metaConfig: {
                                  mode: "custom",
                                  configId: result.configId,
                                  pixelId: result.pixelId,
                                },
                              },
                              "form-meta-config",
                            );
                            setMetaToken("");
                            setMetaTestCode("");
                            setMetaMessage(
                              "Konfigurasi siap disimpan di draft. Pastikan draft tersimpan, lalu terbitkan.",
                            );
                          } else setMetaMessage(result.message);
                        } catch {
                          setMetaMessage(
                            "Konfigurasi Meta belum dapat disimpan. Coba lagi.",
                          );
                        } finally {
                          setMetaPending(false);
                        }
                      }}
                    >
                      {metaPending ? "Menyimpan..." : "Simpan Meta Form"}
                    </button>
                    {metaMessage && (
                      <p role="status" className="text-sm">
                        {metaMessage}
                      </p>
                    )}
                  </div>
                )}
                <label className="block">
                  Event Meta saat mulai mengisi
                  <select
                    value={
                      !form.startMetaEventName
                        ? ""
                        : isStandardFormSelection(
                              form.startMetaEventName,
                              form.metaStandardEvents?.start,
                            )
                          ? form.startMetaEventName
                          : "custom"
                    }
                    onChange={(event) =>
                      onChange(
                        {
                          metaStandardEvents: {
                            ...form.metaStandardEvents,
                            start:
                              event.target.value !== "custom" &&
                              event.target.value !== "",
                          },
                          startMetaEventName:
                            event.target.value === "custom"
                              ? "FormStarted"
                              : event.target.value || null,
                        },
                        "form-start-meta-event",
                      )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Jangan kirim event Meta</option>
                    {formMetaEventOptions.map((eventName) => (
                      <option key={eventName} value={eventName}>
                        {eventName}
                      </option>
                    ))}
                    <option value="custom">Event custom</option>
                  </select>
                </label>
                {form.startMetaEventName &&
                  !isStandardFormSelection(
                    form.startMetaEventName,
                    form.metaStandardEvents?.start,
                  ) && (
                    <Editor
                      label="Nama event custom mulai mengisi"
                      value={form.startMetaEventName}
                      onChange={(startMetaEventName) =>
                        onChange(
                          {
                            startMetaEventName,
                            metaStandardEvents: {
                              ...form.metaStandardEvents,
                              start: false,
                            },
                          },
                          "form-start-meta-event-custom",
                        )
                      }
                      onBlur={onEditEnd}
                    />
                  )}
                <label className="block">
                  Event Meta setelah respons tersimpan
                  <select
                    value={
                      !form.metaEventName
                        ? ""
                        : standardFormMetaEvent
                          ? form.metaEventName
                          : "custom"
                    }
                    onChange={(event) => {
                      const value = event.target.value;
                      onChange(
                        {
                          metaStandardEvents: {
                            ...form.metaStandardEvents,
                            submit: value !== "custom" && value !== "",
                          },
                          metaEventName:
                            value === ""
                              ? null
                              : value === "custom"
                                ? "FormSubmitted"
                                : value,
                        },
                        "form-meta-event",
                      );
                    }}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Jangan kirim event Meta</option>
                    {formMetaEventOptions.map((eventName) => (
                      <option key={eventName} value={eventName}>
                        {eventName}
                      </option>
                    ))}
                    <option value="custom">Event custom</option>
                  </select>
                </label>
                {!standardFormMetaEvent && form.metaEventName && (
                  <Editor
                    label="Nama event custom"
                    value={form.metaEventName}
                    onChange={(metaEventName) =>
                      onChange(
                        {
                          metaEventName,
                          metaStandardEvents: {
                            ...form.metaStandardEvents,
                            submit: false,
                          },
                        },
                        "form-meta-event-custom",
                      )
                    }
                    onBlur={onEditEnd}
                  />
                )}
                <label className="block">
                  Event Meta saat popup berhasil tampil
                  <select
                    value={
                      !form.thankYouMetaEventName
                        ? ""
                        : isStandardFormSelection(
                              form.thankYouMetaEventName,
                              form.metaStandardEvents?.thankYou,
                            )
                          ? form.thankYouMetaEventName
                          : "custom"
                    }
                    onChange={(event) =>
                      onChange(
                        {
                          metaStandardEvents: {
                            ...form.metaStandardEvents,
                            thankYou:
                              event.target.value !== "custom" &&
                              event.target.value !== "",
                          },
                          thankYouMetaEventName:
                            event.target.value === "custom"
                              ? "FormThankYou"
                              : event.target.value || null,
                        },
                        "form-thank-you-meta-event",
                      )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">Jangan kirim event Meta</option>
                    {formMetaEventOptions.map((eventName) => (
                      <option key={eventName} value={eventName}>
                        {eventName}
                      </option>
                    ))}
                    <option value="custom">Event custom</option>
                  </select>
                </label>
                {form.thankYouMetaEventName &&
                  !isStandardFormSelection(
                    form.thankYouMetaEventName,
                    form.metaStandardEvents?.thankYou,
                  ) && (
                    <Editor
                      label="Nama event custom popup"
                      value={form.thankYouMetaEventName}
                      onChange={(thankYouMetaEventName) =>
                        onChange(
                          {
                            thankYouMetaEventName,
                            metaStandardEvents: {
                              ...form.metaStandardEvents,
                              thankYou: false,
                            },
                          },
                          "form-thank-you-meta-event-custom",
                        )
                      }
                      onBlur={onEditEnd}
                    />
                  )}
                {(() => {
                  const names = [
                    form.startMetaEventName,
                    form.metaEventName,
                    form.thankYouMetaEventName,
                    form.whatsappMetaEventName,
                  ].filter(Boolean);
                  return new Set(names).size !== names.length;
                })() && (
                  <p className="text-xs text-muted-foreground">
                    Event yang sama pada beberapa tahap dapat menghitung
                    beberapa kejadian.
                  </p>
                )}
                <label className="block">
                  Event Meta saat menuju WhatsApp
                  <select
                    value={
                      !form.whatsappMetaEventName
                        ? ""
                        : isStandardFormSelection(
                              form.whatsappMetaEventName,
                              form.metaStandardEvents?.whatsapp,
                            )
                          ? form.whatsappMetaEventName
                          : "custom"
                    }
                    onChange={(event) =>
                      onChange(
                        {
                          metaStandardEvents: {
                            ...form.metaStandardEvents,
                            whatsapp:
                              event.target.value !== "custom" &&
                              event.target.value !== "",
                          },
                          whatsappMetaEventName:
                            event.target.value === "custom"
                              ? "FormWhatsapp"
                              : event.target.value || null,
                        },
                        "form-whatsapp-meta-event",
                      )
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  >
                    <option value="">
                      {form.metaConfig && form.metaConfig.mode !== "inherit"
                        ? "Jangan kirim event Meta"
                        : "Gunakan tracking klik WhatsApp biasa"}
                    </option>
                    {formMetaEventNames.map((eventName) => (
                      <option key={eventName} value={eventName}>
                        {eventName}
                      </option>
                    ))}
                    <option value="custom">Event custom</option>
                  </select>
                </label>
                {form.whatsappMetaEventName &&
                  !isStandardFormSelection(
                    form.whatsappMetaEventName,
                    form.metaStandardEvents?.whatsapp,
                  ) && (
                    <Editor
                      label="Nama event custom WhatsApp"
                      value={form.whatsappMetaEventName}
                      onChange={(whatsappMetaEventName) =>
                        onChange(
                          {
                            whatsappMetaEventName,
                            metaStandardEvents: {
                              ...form.metaStandardEvents,
                              whatsapp: false,
                            },
                          },
                          "form-whatsapp-meta-event-custom",
                        )
                      }
                      onBlur={onEditEnd}
                    />
                  )}
                <p className="text-xs leading-5 text-muted-foreground">
                  Untuk pengalihan otomatis, pilih event WhatsApp agar percobaan
                  pengalihan tercatat di Meta.
                </p>
                {[
                  form.startMetaEventName,
                  form.metaEventName,
                  form.thankYouMetaEventName,
                  form.whatsappMetaEventName,
                ].includes("Purchase") && (
                  <p className="text-xs text-muted-foreground">
                    Purchase digunakan untuk pembelian nyata; event Form tidak
                    mengirim nilai atau mata uang.
                  </p>
                )}
                <fieldset className="space-y-3 border-t border-border pt-4">
                  <legend className="text-sm font-semibold">
                    Pencocokan Meta (opsional)
                  </legend>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Pilih hanya data yang boleh digunakan untuk pengukuran iklan
                    Meta. Nilai diproses di server dan dikirim sebagai hash
                    setelah Form tersimpan. Pastikan pemberitahuan privasi
                    sesuai. Jika nama lengkap dipilih, hanya kata pertama
                    digunakan sebagai nama depan; nomor lokal 0 memakai kode
                    Indonesia. Event WhatsApp biasa tidak menyertakan data Form:
                    pilih event Meta WhatsApp untuk menggunakan pencocokan.
                  </p>
                  {(
                    [
                      ["emailField", "Email", "email"],
                      ["phoneField", "Telepon / WhatsApp", "tel"],
                      ["firstNameField", "Nama depan", "text"],
                    ] as const
                  ).map(([key, title, fieldType]) => (
                    <label key={key} className="block text-sm">
                      {title}
                      <select
                        value={form.metaMatching?.[key] ?? ""}
                        onChange={(event) =>
                          onChange(
                            {
                              metaMatching: {
                                ...form.metaMatching,
                                [key]: event.target.value || undefined,
                              },
                            },
                            "form-meta-matching",
                          )
                        }
                        className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3"
                      >
                        <option value="">Tidak digunakan</option>
                        {form.fields
                          .filter(
                            (field) =>
                              field.type === fieldType || field.type === "text",
                          )
                          .map((field) => (
                            <option key={field.id} value={field.name}>
                              {field.label}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </fieldset>
              </fieldset>
              <details className="border-t border-border pt-4" open>
                <summary className="cursor-pointer text-sm font-semibold">
                  Pesan setelah form dikirim
                </summary>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Ditampilkan saat data berhasil tersimpan, sebelum pengunjung
                  memilih untuk membuka WhatsApp.
                </p>
                <div className="mt-3 space-y-3">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.autoWhatsapp === true}
                      onChange={(event) =>
                        onChange(
                          { autoWhatsapp: event.target.checked },
                          "form-auto-whatsapp",
                        )
                      }
                    />
                    Buka WhatsApp otomatis setelah respons tersimpan
                  </label>
                  {form.autoWhatsapp && (
                    <p className="text-xs text-muted-foreground">
                      Pembukaan otomatis tidak dicatat sebagai klik WhatsApp;
                      Respons Form menandainya &quot;Dibuka otomatis&quot;.
                      Event Meta mengikuti pilihan event WhatsApp di atas.
                    </p>
                  )}
                  <Editor
                    label="Judul terima kasih"
                    value={form.thankYouTitle ?? "Terima kasih"}
                    onChange={(thankYouTitle) =>
                      onChange({ thankYouTitle }, "form-thank-you-title")
                    }
                    onBlur={onEditEnd}
                  />
                  <Editor
                    label="Pesan terima kasih"
                    value={
                      form.thankYouMessage ??
                      "Data Anda sudah kami terima. Lanjutkan ke WhatsApp untuk menghubungi cabang."
                    }
                    onChange={(thankYouMessage) =>
                      onChange({ thankYouMessage }, "form-thank-you-message")
                    }
                    onBlur={onEditEnd}
                  />
                  <Editor
                    label="Label tombol lanjut"
                    value={form.continueLabel ?? "Lanjut ke WhatsApp"}
                    onChange={(continueLabel) =>
                      onChange({ continueLabel }, "form-continue-label")
                    }
                    onBlur={onEditEnd}
                  />
                </div>
              </details>
            </div>
          </FormDialog>
        </section>
      </div>
    </div>
  );
}

function moveItem<T>(items: T[], from: number, to: number) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  )
    return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function SpacerEditor({
  spacer,
  onChange,
}: {
  spacer: Extract<PageBuilderBlock, { type: "spacer" }>;
  onChange: (patch: Pick<typeof spacer, "spacingPx" | "showDivider">) => void;
}) {
  const spacingPx = spacer.spacingPx ?? legacySpacerPx(spacer.size);

  function changeSpacing(value: number) {
    onChange({
      spacingPx: Math.max(0, Math.min(240, Math.round(value))),
      showDivider: spacer.showDivider,
    });
  }

  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-4">
      <legend className="px-1 font-semibold">Pemisah & jarak</legend>
      <label className="block">
        <span className="flex items-center justify-between gap-3">
          Jarak vertikal
          <output className="font-semibold tabular-nums">{spacingPx} px</output>
        </span>
        <input
          type="range"
          min="0"
          max="240"
          step="4"
          value={spacingPx}
          onChange={(event) => changeSpacing(event.currentTarget.valueAsNumber)}
          className="mt-3 w-full accent-[var(--kgj-accent)]"
        />
      </label>
      <label className="block">
        Isi jarak dalam piksel
        <input
          type="number"
          min="0"
          max="240"
          step="1"
          value={spacingPx}
          onChange={(event) => changeSpacing(event.currentTarget.valueAsNumber)}
          className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
        />
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={spacer.showDivider}
          onChange={(event) =>
            onChange({
              spacingPx,
              showDivider: event.currentTarget.checked,
            })
          }
        />
        Tampilkan garis pemisah
      </label>
      <p className="text-xs leading-5 text-muted-foreground">
        Garis, bila dipilih, berada di tengah ruang vertikal ini.
      </p>
    </fieldset>
  );
}

type BlockIconName =
  | "text"
  | "whatsapp"
  | "link"
  | "logo"
  | "profile"
  | "banner"
  | "image"
  | "gallery"
  | "faq"
  | "reviews"
  | "form"
  | "divider"
  | "footer"
  | "plus";

type BlockLibraryItem = {
  key:
    | "text"
    | "whatsapp"
    | "link"
    | "image"
    | "form"
    | "spacer"
    | SectionBlock["sectionKey"];
  label: string;
  description: string;
  icon: BlockIconName;
  sectionKey?: SectionBlock["sectionKey"];
  disabled?: boolean;
};

const blockLibrary: BlockLibraryItem[] = [
  {
    key: "text",
    label: "Teks",
    icon: "text",
    description: "Judul atau paragraf.",
  },
  {
    key: "whatsapp",
    label: "Tombol WhatsApp",
    icon: "whatsapp",
    description: "Produk menuju WhatsApp cabang.",
  },
  {
    key: "link",
    label: "Tautan",
    icon: "link",
    description: "Tautan tambahan dan media sosial.",
  },
  {
    key: "profile_logo",
    sectionKey: "profile_logo",
    label: "Logo",
    icon: "logo",
    description: "Logo bulat di atas profil.",
  },
  {
    key: "brand_header",
    sectionKey: "brand_header",
    label: "Profil",
    icon: "profile",
    description: "Nama, judul, dan deskripsi cabang.",
  },
  {
    key: "campaign_banner",
    sectionKey: "campaign_banner",
    label: "Banner",
    icon: "banner",
    description: "Konten unggulan yang sedang aktif.",
  },
  {
    key: "image",
    label: "Gambar",
    icon: "image",
    description: "Satu gambar unggahan.",
  },
  {
    key: "gallery",
    sectionKey: "gallery",
    label: "Galeri",
    icon: "gallery",
    description: "Koleksi foto produk cabang.",
  },
  {
    key: "faq",
    sectionKey: "faq",
    label: "FAQ",
    icon: "faq",
    description: "Tanya jawab yang dapat dibuka.",
  },
  {
    key: "google_reviews",
    sectionKey: "google_reviews",
    label: "Ulasan Google",
    icon: "reviews",
    description: "Ulasan pelanggan pilihan.",
  },
  {
    key: "form",
    label: "Form",
    icon: "form",
    description: "Kumpulkan data lalu lanjut ke WhatsApp.",
  },
  {
    key: "spacer",
    label: "Pemisah",
    icon: "divider",
    description: "Jarak atau garis antarblok.",
  },
  {
    key: "footer",
    sectionKey: "footer",
    label: "Footer",
    icon: "footer",
    description: "Informasi legal di akhir halaman.",
  },
];

function BlockLibraryDialog({
  items,
  onSelect,
  onClose,
}: {
  items: BlockLibraryItem[];
  onSelect: (item: BlockLibraryItem) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="block-library-title"
      aria-describedby="block-library-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="kgj-admin-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border-0 bg-card p-0 text-foreground shadow-[0_24px_80px_-24px_rgba(40,33,28,0.5)] backdrop:bg-[rgba(40,33,28,0.6)]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-card px-6 py-4 sm:px-8">
        <div>
          <h2
            id="block-library-title"
            className="font-serif text-2xl font-bold"
          >
            Blok baru
          </h2>
          <p
            id="block-library-description"
            className="mt-1 text-sm text-muted-foreground"
          >
            Blok ditambahkan di akhir halaman.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground hover:bg-[var(--kgj-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-label="Tutup dialog"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="size-5"
          >
            <path d="M5 5 19 19 M19 5 5 19" />
          </svg>
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 px-6 py-6 sm:grid-cols-3 sm:px-8">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            aria-labelledby={`block-library-${item.key}-label`}
            aria-describedby={`block-library-${item.key}-description`}
            onClick={() => onSelect(item)}
            className="group flex min-h-36 flex-col items-center justify-start gap-2 rounded-xl border border-border bg-background px-3 py-4 text-center transition-colors hover:border-[var(--kgj-accent)] hover:bg-[var(--kgj-accent-soft)]/40 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-secondary disabled:hover:border-border"
          >
            <BlockIcon
              name={item.icon}
              className={`size-9 ${
                item.disabled
                  ? "text-muted-foreground"
                  : "text-[var(--kgj-accent)]"
              }`}
            />
            <span
              id={`block-library-${item.key}-label`}
              className="text-sm font-bold"
            >
              {item.label}
            </span>
            <span
              id={`block-library-${item.key}-description`}
              className="text-xs leading-5 text-muted-foreground"
            >
              {item.description}
            </span>
          </button>
        ))}
      </div>
    </dialog>
  );
}

const sectionCanvasDetails: Record<
  SectionBlock["sectionKey"],
  { icon: BlockIconName; detail: string }
> = {
  profile_logo: { icon: "logo", detail: "Logo profil cabang" },
  brand_header: { icon: "profile", detail: "Nama, judul, dan deskripsi" },
  campaign_banner: { icon: "banner", detail: "Konten unggulan aktif" },
  gallery: { icon: "gallery", detail: "Galeri produk cabang" },
  products: { icon: "text", detail: "Judul di atas tombol WhatsApp" },
  google_reviews: { icon: "reviews", detail: "Ulasan Google pilihan" },
  faq: { icon: "faq", detail: "Daftar tanya jawab" },
  secondary_links: { icon: "text", detail: "Judul di atas tautan" },
  social_links: { icon: "text", detail: "Judul di atas media sosial" },
  footer: { icon: "footer", detail: "Informasi legal halaman" },
};

function textAlignClass(align: "left" | "center" | "right" | undefined) {
  return align === "center"
    ? "text-center"
    : align === "right"
      ? "text-right"
      : "text-left";
}

const canvasRatioClasses = {
  original: "min-h-20",
  "1:1": "aspect-square",
  "4:5": "aspect-[4/5]",
  "16:9": "aspect-video",
} as const;

// Mirrors the public button presets in KGJ colours.
const canvasButtonClasses = {
  primary: "bg-foreground text-background",
  soft: "bg-[var(--kgj-accent-soft)] text-foreground",
  outline: "border border-foreground bg-transparent text-foreground",
  card: "rounded-xl border border-border bg-card text-foreground shadow-sm",
} as const;

function canvasTypographyStyle(
  block: Extract<PageBuilderBlock, { type: "rich_text" | "heading" }>,
) {
  const unset = block.fontSize === undefined && block.lineHeight === undefined;
  return {
    // Capped so a large size still fits the phone-width canvas.
    fontSize:
      block.fontSize === undefined
        ? undefined
        : `min(${block.fontSize}${block.fontUnit ?? "px"}, 2.5rem)`,
    lineHeight: unset
      ? undefined
      : (block.lineHeight ?? (block.type === "heading" ? 1.2 : 1.5)),
    fontWeight: block.type === "rich_text" && block.isBold ? 700 : undefined,
    fontStyle: block.isItalic ? ("italic" as const) : undefined,
  };
}

const sizeWords = { sm: "kecil", md: "sedang", lg: "besar" } as const;
const alignWords = { left: "kiri", center: "tengah", right: "kanan" } as const;
const alignItems = {
  left: "items-start",
  center: "items-center",
  right: "items-end",
} as const;

function CanvasBar({ className }: { className: string }) {
  return <span className={`block rounded-full ${className}`} />;
}

function sectionCanvasLook(
  sectionKey: SectionBlock["sectionKey"],
  appearance: SectionAppearance,
): { visual: ReactNode; summary: string } | null {
  switch (sectionKey) {
    case "profile_logo": {
      const size = appearance.logoSize ?? "md";
      const shape = appearance.logoShape ?? "circle";
      return {
        visual: (
          <span className="flex justify-center">
            <span
              className={`block bg-foreground/80 ${
                { sm: "size-8", md: "size-11", lg: "size-14" }[size]
              } ${shape === "circle" ? "rounded-full" : "rounded-xl"}`}
            />
          </span>
        ),
        summary: `Logo ${sizeWords[size]} · ${shape === "circle" ? "bulat" : "sudut membulat"}`,
      };
    }
    case "brand_header": {
      const size = appearance.nameSize ?? "md";
      const align = appearance.textAlign ?? "center";
      return {
        visual: (
          <span className={`flex flex-col gap-1.5 ${alignItems[align]}`}>
            <CanvasBar
              className={`bg-foreground/80 ${
                { sm: "h-2.5 w-20", md: "h-3 w-28", lg: "h-4 w-36" }[size]
              }`}
            />
            <CanvasBar className="h-1.5 w-40 max-w-full bg-foreground/30" />
          </span>
        ),
        summary: `Nama ${sizeWords[size]} · rata ${alignWords[align]}`,
      };
    }
    case "campaign_banner": {
      const ratio = appearance.imageRatio ?? "4:5";
      const showTitle = appearance.showTitle ?? true;
      const showDescription = appearance.showDescription ?? true;
      return {
        visual: (
          <span className="flex items-end gap-2">
            <span
              className={`block w-14 rounded-lg bg-foreground/25 ${canvasRatioClasses[ratio]}`}
            />
            <span className="flex flex-1 flex-col gap-1.5">
              {showTitle && (
                <CanvasBar className="h-2.5 w-24 bg-foreground/70" />
              )}
              {showDescription && (
                <CanvasBar className="h-1.5 w-32 max-w-full bg-foreground/30" />
              )}
            </span>
          </span>
        ),
        summary: [
          ratio === "original" ? "Rasio asli" : `Rasio ${ratio}`,
          showTitle && showDescription
            ? "judul dan deskripsi tampil"
            : showTitle
              ? "tanpa deskripsi"
              : showDescription
                ? "tanpa judul"
                : "tanpa judul dan deskripsi",
        ].join(" · "),
      };
    }
    case "gallery": {
      const grid = appearance.galleryLayout === "grid";
      const count = appearance.galleryInitialCount ?? 6;
      const tiles = Array.from({ length: grid ? Math.min(count, 6) : 3 });
      return {
        visual: grid ? (
          <span className="grid grid-cols-3 gap-1">
            {tiles.map((_, index) => (
              <span
                key={index}
                className="block aspect-square rounded-md bg-foreground/25"
              />
            ))}
          </span>
        ) : (
          <span className="flex gap-1 overflow-hidden">
            {tiles.map((_, index) => (
              <span
                key={index}
                className="block aspect-[4/5] w-2/5 shrink-0 rounded-md bg-foreground/25"
              />
            ))}
          </span>
        ),
        summary: grid
          ? `Grid · ${count} foto awal`
          : `Geser · ${count} foto awal${
              appearance.galleryAutoplay === false ? "" : " · geser otomatis"
            }`,
      };
    }
    case "google_reviews":
      return {
        visual: null,
        summary: appearance.reviewLimit
          ? `${appearance.reviewLimit} ulasan tampil`
          : "Semua ulasan pilihan tampil",
      };
    case "faq": {
      const line = appearance.faqStyle === "line";
      const openFirst = appearance.faqOpenFirst ?? false;
      return {
        visual: (
          <span className="flex flex-col gap-1">
            {[0, 1].map((index) => (
              <span
                key={index}
                className={`flex flex-col gap-1 px-2 py-1.5 ${
                  line
                    ? "border-b border-foreground/20"
                    : "rounded-md bg-background"
                }`}
              >
                <CanvasBar className="h-1.5 w-28 bg-foreground/60" />
                {index === 0 && openFirst && (
                  <CanvasBar className="h-1.5 w-36 max-w-full bg-foreground/25" />
                )}
              </span>
            ))}
          </span>
        ),
        summary: `${line ? "Garis" : "Kartu"}${
          openFirst ? " · pertanyaan pertama terbuka" : ""
        }`,
      };
    }
    case "footer": {
      const center = appearance.footerLayout === "center";
      const privacy = appearance.showPrivacyLink ?? true;
      return {
        visual: (
          <span
            className={`flex gap-1.5 border-t border-foreground/20 pt-2 ${
              center ? "flex-col items-center" : "items-center justify-between"
            }`}
          >
            <CanvasBar className="h-1.5 w-20 bg-foreground/50" />
            {privacy && <CanvasBar className="h-1.5 w-12 bg-foreground/30" />}
          </span>
        ),
        summary: `${center ? "Tengah" : "Kiri-kanan"} · tautan privasi ${
          privacy ? "tampil" : "disembunyikan"
        }`,
      };
    }
    default:
      return null;
  }
}

function BlockCanvasPreview({
  block,
  catalog,
}: {
  block: PageBuilderBlock;
  catalog: Catalog;
}) {
  switch (block.type) {
    case "rich_text":
      return (
        <span
          className={`line-clamp-3 block text-sm leading-6 whitespace-pre-line ${textAlignClass(block.textAlign)}`}
          style={canvasTypographyStyle(block)}
        >
          {block.text || "Teks masih kosong"}
        </span>
      );
    case "heading":
      return (
        <span
          className={`line-clamp-2 block font-serif text-lg leading-snug font-bold text-balance ${textAlignClass(block.textAlign)}`}
          style={canvasTypographyStyle(block)}
        >
          {block.text}
        </span>
      );
    case "html":
      return (
        <span className="block text-sm text-muted-foreground">
          Konten HTML lama, hanya dapat dibaca.
        </span>
      );
    case "image": {
      const ratio = block.aspectRatio ?? "original";
      return (
        <span className="block">
          <span
            className={`flex items-center justify-center gap-2 bg-secondary px-3 text-center text-sm text-muted-foreground ${
              canvasRatioClasses[ratio]
            } ${block.corner === "square" ? "rounded-none" : "rounded-xl"}`}
          >
            <BlockIcon name="image" className="size-5 shrink-0" />
            {block.path ? block.alt || "Gambar diunggah" : "Belum ada gambar"}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {ratio === "original" ? "Rasio asli" : `Rasio ${ratio}`}
            {block.corner === "square" ? " · sudut kotak" : ""}
          </span>
          {block.caption && (
            <span className="mt-1 block text-center text-xs text-foreground">
              {block.caption}
            </span>
          )}
        </span>
      );
    }
    case "spacer": {
      const spacing = block.spacingPx ?? legacySpacerPx(block.size);
      return (
        <span className="flex items-center gap-3 text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className={`flex-1 ${block.showDivider ? "h-px bg-foreground/40" : "border-t border-dashed border-border"}`}
          />
          {block.showDivider ? "Garis" : "Jarak"} {spacing} px
          <span
            aria-hidden="true"
            className={`flex-1 ${block.showDivider ? "h-px bg-foreground/40" : "border-t border-dashed border-border"}`}
          />
        </span>
      );
    }
    case "product_cta":
      return (
        <span className="block">
          <span
            aria-hidden="true"
            className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold ${
              canvasButtonClasses[block.buttonStyle ?? "primary"]
            }`}
          >
            <BlockIcon name="whatsapp" className="size-5 shrink-0" />
            <span
              className={`min-w-0 flex-1 truncate ${textAlignClass(block.textAlign ?? "center")}`}
            >
              {label(block, catalog)}
            </span>
          </span>
          {block.showDescription === false && (
            <span className="mt-1 block text-xs text-muted-foreground">
              Tanpa deskripsi
            </span>
          )}
        </span>
      );
    case "link":
      return (
        <span
          aria-hidden="true"
          className={`flex min-h-11 items-center px-4 text-sm font-bold ${
            block.buttonStyle
              ? canvasButtonClasses[block.buttonStyle]
              : "rounded-full border border-border bg-background"
          } ${block.buttonStyle === "card" ? "" : "rounded-full"}`}
        >
          <span
            className={`min-w-0 flex-1 truncate ${textAlignClass(
              block.textAlign ?? (block.buttonStyle ? "left" : "center"),
            )}`}
          >
            {label(block, catalog)}
          </span>
        </span>
      );
    case "form":
      return (
        <span className="block rounded-xl bg-secondary px-3 py-2 text-sm">
          <span className="block font-bold">Form</span>
          <span className="block text-xs text-muted-foreground">
            {block.fields.length} pertanyaan, lalu lanjut ke WhatsApp
          </span>
        </span>
      );
    case "section": {
      const details = sectionCanvasDetails[block.sectionKey];
      const look = sectionCanvasLook(block.sectionKey, block.appearance ?? {});
      return (
        <span className="block rounded-xl bg-secondary px-3 py-2 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <BlockIcon
              name={details.icon}
              className="size-5 shrink-0 text-foreground"
            />
            {details.detail}
          </span>
          {look && (
            <>
              <span aria-hidden="true" className="mt-2 block">
                {look.visual}
              </span>
              <span className="mt-2 block text-xs">{look.summary}</span>
            </>
          )}
        </span>
      );
    }
  }
}

const blockIconPaths: Record<BlockIconName, ReactNode> = {
  text: (
    <path d="M3.5 19 8.5 5l5 14M5.4 14h6.2M15.5 19v-5a2.5 2.5 0 0 1 5 0v5M15.5 16.5h5" />
  ),
  whatsapp: (
    <>
      <path d="M4 20.5 5.4 16.4A8.5 8.5 0 1 1 8 19.2Z" />
      <path d="M9.4 8.6c.3 2.9 3 5.6 5.9 5.9l1-1.3-1.9-1-1 .8a4.4 4.4 0 0 1-2.4-2.4l.8-1-1-1.9Z" />
    </>
  ),
  link: (
    <path d="M10.5 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
  ),
  logo: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  banner: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M5 16l4-4 3.5 3.5 2.5-2.5 4 4" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="M3 17l5-5 4 4 3-3 6 6" />
    </>
  ),
  gallery: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  faq: (
    <>
      <path d="M4 5h16v11H9.5L4 20Z" />
      <path d="M10 9a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9M12 13.6v.1" />
    </>
  ),
  reviews: (
    <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
  ),
  form: (
    <>
      <rect x="4.5" y="3" width="15" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  divider: <path d="M4 12h16M9 6.5l3-3 3 3M9 17.5l3 3 3-3" />,
  footer: (
    <>
      <rect x="4.5" y="3" width="15" height="18" rx="2" />
      <path d="M4.5 16h15" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
};

function BlockIcon({
  name,
  className,
}: {
  name: BlockIconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {blockIconPaths[name]}
    </svg>
  );
}

function DragHandleIcon() {
  return (
    <svg viewBox="0 0 12 20" className="size-4 shrink-0" fill="currentColor">
      <circle cx="3" cy="3" r="1.25" />
      <circle cx="9" cy="3" r="1.25" />
      <circle cx="3" cy="10" r="1.25" />
      <circle cx="9" cy="10" r="1.25" />
      <circle cx="3" cy="17" r="1.25" />
      <circle cx="9" cy="17" r="1.25" />
    </svg>
  );
}

function ImageBlockEditor({
  branchId,
  path,
  onUploaded,
}: {
  branchId: string;
  path: string;
  onUploaded: (path: string) => void;
}) {
  const [state, action, pending] = useActionState(uploadPageBuilderImage, {
    ok: false,
    message: "",
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadedPathRef = useRef<string | null>(null);
  const [selected, setSelected] = useState<{
    name: string;
    size: number;
    url: string;
    width?: number;
    height?: number;
  } | null>(null);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    if (!selected?.url) return;
    return () => URL.revokeObjectURL(selected.url);
  }, [selected?.url]);

  useEffect(() => {
    if (!state.ok || state.path === uploadedPathRef.current) return;
    uploadedPathRef.current = state.path;
    onUploaded(state.path);
  }, [onUploaded, state]);

  function selectFile(file: File) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size === 0 ||
      file.size > maxImageBytes
    ) {
      if (inputRef.current) inputRef.current.value = "";
      setSelected(null);
      setFileError("Gunakan JPEG, PNG, atau WebP maksimal 5 MB.");
      return;
    }
    setFileError("");
    setSelected({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
    });
  }

  const selectedWidth = selected?.width ?? 0;
  const selectedHeight = selected?.height ?? 0;
  const hasDimensions = Boolean(selectedWidth && selectedHeight);
  const ratioDiffers =
    hasDimensions && Math.abs(selectedWidth / selectedHeight - 4 / 5) > 0.03;
  const isSmall =
    hasDimensions && (selectedWidth < 1080 || selectedHeight < 1350);

  return (
    <form action={action} className="space-y-3" aria-busy={pending}>
      <input type="hidden" name="branchId" value={branchId} />
      <label className="block">
        Unggah gambar
        <input
          ref={inputRef}
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          disabled={pending}
          className="mt-1 block w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-background file:px-3 file:py-1.5 file:font-medium"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) selectFile(file);
          }}
        />
      </label>
      <p className="text-xs leading-5 text-muted-foreground">
        Disarankan 1080 × 1350 px (4:5). JPEG, PNG, atau WebP; maksimal 5 MB.
      </p>
      {selected ? (
        <div className="rounded-xl border border-border bg-background p-3">
          <Image
            src={selected.url}
            alt="Pratinjau gambar yang dipilih"
            width={1080}
            height={1350}
            unoptimized
            className="aspect-[4/5] w-full rounded-lg bg-secondary object-cover"
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              setSelected((current) =>
                current?.url === selected.url
                  ? { ...current, width: naturalWidth, height: naturalHeight }
                  : current,
              );
            }}
            onError={() => {
              if (inputRef.current) inputRef.current.value = "";
              setSelected(null);
              setFileError("Gambar tidak dapat dibuka. Pilih file lain.");
            }}
          />
          <p
            className="mt-2 truncate text-sm font-medium"
            title={selected.name}
          >
            {selected.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {selected.width && selected.height
              ? `${selected.width} × ${selected.height} px`
              : "Membaca dimensi..."}
          </p>
          {ratioDiffers ? (
            <p role="status" className="mt-2 text-xs text-[var(--kgj-accent)]">
              Rasio berbeda dari 4:5; gambar dapat terpotong pada halaman.
            </p>
          ) : null}
          {isSmall ? (
            <p role="status" className="mt-2 text-xs text-[var(--kgj-accent)]">
              Resolusi di bawah ukuran yang disarankan; gambar mungkin kurang
              tajam.
            </p>
          ) : null}
        </div>
      ) : null}
      {fileError ? (
        <p role="alert" className="text-sm text-destructive">
          {fileError}
        </p>
      ) : null}
      {path ? (
        <p className="text-sm text-muted-foreground">Gambar telah diunggah.</p>
      ) : null}
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-sm ${state.ok ? "text-muted-foreground" : "text-destructive"}`}
        >
          {state.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending || Boolean(fileError)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      >
        {pending ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 animate-spin motion-reduce:animate-none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray="42"
              strokeDashoffset="12"
            />
          </svg>
        ) : null}
        {pending ? "Mengunggah..." : path ? "Ganti gambar" : "Unggah gambar"}
      </button>
    </form>
  );
}

function Editor({
  label,
  value,
  onChange,
  onBlur,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  return (
    <label className="block">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className="mt-1 min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2"
      />
    </label>
  );
}

function sectionTitleTextAlign(sectionKey: string): SectionTitle["textAlign"] {
  return sectionKey === "gallery" ? "center" : "left";
}

function SectionTitleEditor({
  part,
  block,
  sourceTitle,
  label,
  onChange,
}: {
  /** content: which title shows; style: how it looks. */
  part: "content" | "style";
  block: SectionBlock;
  sourceTitle: string | null;
  label: string;
  onChange: (title: SectionTitle) => void;
}) {
  const title: SectionTitle = block.title ?? {
    mode: "inherit",
    level: "h2",
    isBold: true,
    isItalic: false,
    textAlign: sectionTitleTextAlign(block.sectionKey),
  };
  const update = (patch: Partial<SectionTitle>) =>
    onChange({ ...title, ...patch });
  const titleTextError =
    title.mode === "custom" && !title.text?.trim()
      ? "Judul kustom tidak boleh kosong."
      : null;
  const titleInputId = `section-title-${block.id}`;
  const titleTextErrorId = `${titleInputId}-error`;

  if (part === "style")
    return title.mode === "hidden" ? (
      <p className="text-sm leading-6 text-muted-foreground">
        Judul bagian disembunyikan. Tampilkan lagi lewat tab Isi.
      </p>
    ) : (
      <fieldset className="space-y-4">
        <legend className="font-semibold">Tampilan judul bagian</legend>
        <label className="block">
          Level judul bagian
          <select
            value={title.level}
            onChange={(event) =>
              update({
                level: event.target.value as SectionTitle["level"],
              })
            }
            className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
          >
            <option value="h2">H2</option>
            <option value="h3">H3</option>
            <option value="h4">H4</option>
            <option value="h5">H5</option>
            <option value="h6">H6</option>
          </select>
        </label>
        <TypographyEditor
          key={`${block.id}-${title.mode}`}
          typography={title}
          showFontSize
          labelSuffix="judul bagian"
          onChange={update}
        />
      </fieldset>
    );

  return (
    <fieldset className="space-y-4 border-t border-border pt-4">
      <legend className="font-semibold">Judul bagian</legend>
      <label className="block">
        Mode judul bagian
        <select
          value={title.mode}
          onChange={(event) => {
            const mode = event.target.value as SectionTitle["mode"];
            update({
              mode,
              text:
                mode === "custom"
                  ? (title.text ?? sourceTitle ?? label)
                  : title.text,
            });
          }}
          className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
        >
          <option value="inherit">Gunakan judul bawaan</option>
          <option value="custom">Judul kustom</option>
          <option value="hidden">Sembunyikan judul</option>
        </select>
      </label>
      {title.mode === "inherit" && (
        <p className="text-xs leading-5 text-muted-foreground">
          {sourceTitle
            ? `Judul bawaan saat ini: ${sourceTitle}`
            : "Belum ada judul bawaan. Pilih Judul kustom untuk menambahkannya."}
        </p>
      )}
      {title.mode === "custom" && (
        <div>
          <label htmlFor={titleInputId} className="block">
            Teks judul bagian
          </label>
          <input
            id={titleInputId}
            value={title.text ?? ""}
            maxLength={160}
            onChange={(event) => update({ text: event.target.value })}
            aria-invalid={Boolean(titleTextError)}
            aria-describedby={titleTextError ? titleTextErrorId : undefined}
            className={`mt-1 min-h-11 w-full rounded-lg border bg-background px-3 py-2 ${
              titleTextError ? "border-destructive" : "border-border"
            }`}
          />
          {titleTextError ? (
            <p
              id={titleTextErrorId}
              role="alert"
              className="mt-1 text-xs leading-5 text-destructive"
            >
              {titleTextError}
            </p>
          ) : (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Judul kustom tidak mengikuti perubahan judul di Sumber Data
              Halaman.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}

function TypographyEditor({
  typography,
  showFontSize = false,
  labelSuffix,
  onChange,
}: {
  typography: TypographyValues;
  showFontSize?: boolean;
  labelSuffix?: string;
  onChange: (patch: Partial<TypographyValues>) => void;
}) {
  const textLabel = labelSuffix ? `Ukuran ${labelSuffix}` : "Ukuran teks";
  const unitLabel = labelSuffix ? `Unit ${labelSuffix}` : "Unit";
  const lineHeightLabel = labelSuffix
    ? `Jarak baris ${labelSuffix}`
    : "Jarak baris";
  const displayLabel = labelSuffix
    ? `Tampilan ${labelSuffix}`
    : "Tampilan teks";
  const [fontSizeValue, setFontSizeValue] = useState(
    showFontSize ? String(typography.fontSize ?? 16) : "",
  );
  const [lineHeightValue, setLineHeightValue] = useState(
    showFontSize ? String(typography.lineHeight ?? 1.5) : "",
  );
  const [fontSizeError, setFontSizeError] = useState<string | null>(null);
  const [lineHeightError, setLineHeightError] = useState<string | null>(null);

  function updateFontSize(value: string) {
    setFontSizeValue(value);
    const size = Number(value);
    if (!Number.isInteger(size) || size < 8 || size > 200) {
      setFontSizeError(`${textLabel} harus antara 8 dan 200.`);
      return;
    }
    setFontSizeError(null);
    onChange({ fontSize: size });
  }

  function updateLineHeight(value: string) {
    setLineHeightValue(value);
    const lineHeight = Number(value);
    if (!Number.isFinite(lineHeight) || lineHeight < 1 || lineHeight > 2.5) {
      setLineHeightError(`${lineHeightLabel} harus antara 1 dan 2,5.`);
      return;
    }
    setLineHeightError(null);
    onChange({ lineHeight });
  }

  return (
    <fieldset className="space-y-3 border-t border-border pt-4">
      <legend className="font-semibold">{displayLabel}</legend>
      {showFontSize && (
        <div className="grid gap-3">
          <label className="block">
            {textLabel}
            <input
              type="number"
              min={8}
              max={200}
              value={fontSizeValue}
              onChange={(event) => updateFontSize(event.target.value)}
              aria-invalid={Boolean(fontSizeError)}
              aria-describedby={fontSizeError ? "font-size-error" : undefined}
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            {fontSizeError && (
              <span
                id="font-size-error"
                className="mt-1 block text-xs text-destructive"
              >
                {fontSizeError}
              </span>
            )}
          </label>
          <label className="block">
            {unitLabel}
            <select
              value={typography.fontUnit ?? "px"}
              onChange={(event) =>
                onChange({ fontUnit: event.target.value as "px" | "pt" })
              }
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              <option value="px">px</option>
              <option value="pt">pt</option>
            </select>
          </label>
          <label className="block">
            {lineHeightLabel}
            <input
              type="number"
              min={1}
              max={2.5}
              step={0.1}
              value={lineHeightValue}
              onChange={(event) => updateLineHeight(event.target.value)}
              aria-invalid={Boolean(lineHeightError)}
              aria-describedby={
                lineHeightError ? "line-height-error" : undefined
              }
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            {lineHeightError && (
              <span
                id="line-height-error"
                className="mt-1 block text-xs text-destructive"
              >
                {lineHeightError}
              </span>
            )}
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <ToggleButton
          pressed={typography.isBold ?? false}
          onClick={() => onChange({ isBold: !(typography.isBold ?? false) })}
        >
          Tebal
        </ToggleButton>
        <ToggleButton
          pressed={typography.isItalic ?? false}
          onClick={() =>
            onChange({ isItalic: !(typography.isItalic ?? false) })
          }
        >
          Miring
        </ToggleButton>
      </div>
      <div
        className="grid grid-cols-3 gap-2"
        aria-label={labelSuffix ? `Perataan ${labelSuffix}` : "Perataan teks"}
      >
        {(
          [
            ["left", "Kiri"],
            ["center", "Tengah"],
            ["right", "Kanan"],
          ] as const
        ).map(([value, label]) => (
          <ToggleButton
            key={value}
            pressed={(typography.textAlign ?? "left") === value}
            onClick={() => onChange({ textAlign: value })}
          >
            {label}
          </ToggleButton>
        ))}
      </div>
    </fieldset>
  );
}

function ToggleButton({
  children,
  pressed,
  onClick,
}: {
  children: ReactNode;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-10 rounded-lg border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${
        pressed
          ? "border-[var(--kgj-accent)] bg-secondary"
          : "border-border bg-background hover:bg-secondary"
      }`}
    >
      {children}
    </button>
  );
}

function legacySpacerPx(size: "sm" | "md" | "lg" | undefined) {
  return size === "sm" ? 16 : size === "lg" ? 64 : 32;
}

function unavailableReferenceIssue(
  blocks: PageBuilderBlock[],
  catalog: Catalog,
) {
  for (const block of blocks) {
    const issue = sourceReferenceIssue(block, catalog);
    if (issue) return issue;
  }
  return null;
}

function validationMessage(
  issue: { code: string; message: string; path: PropertyKey[] } | undefined,
) {
  if (issue?.code === "custom") return issue.message;
  const field = issue?.path.at(-1);
  if (field === "title") return "Isi judul Form.";
  if (field === "text") return "Isi teks blok.";
  if (field === "label") return "Isi nama pertanyaan Form.";
  if (field === "submitLabel") return "Isi label tombol kirim Form.";
  if (field === "privacyNotice") return "Isi pemberitahuan privasi Form.";
  if (field === "fields") return "Tambahkan minimal satu pertanyaan Form.";
  if (field === "options" || typeof field === "number")
    return "Periksa pilihan pada pertanyaan Form.";
  return "Lengkapi pengaturan blok yang masih belum valid.";
}

function sourceReferenceIssue(block: PageBuilderBlock, catalog: Catalog) {
  if (
    (block.type === "product_cta" || block.type === "form") &&
    !catalog.products.some(
      (product) => product.assignment?.id === block.assignmentId,
    )
  ) {
    const target =
      block.type === "form"
        ? `Tombol WhatsApp untuk form ${block.title}`
        : "Tombol WhatsApp";
    return `${target} tidak aktif. Atur data terkait.`;
  }
  if (
    block.type === "link" &&
    !catalog.links.some((link) => link.id === block.linkId)
  )
    return "Tautan tidak aktif. Atur data terkait.";
  if (
    block.type === "section" &&
    !catalog.sections.some((section) => section.sectionKey === block.sectionKey)
  )
    return "Section belum aktif. Pilih Aktifkan section.";
  return null;
}

// Sections the public page leaves out while their data is empty.
const emptySectionMessages: Partial<
  Record<SectionBlock["sectionKey"], { summaryId: string; message: string }>
> = {
  campaign_banner: {
    summaryId: "campaign",
    message: "belum ada konten unggulan aktif dengan banner.",
  },
  gallery: { summaryId: "gallery", message: "belum ada foto galeri aktif." },
  google_reviews: {
    summaryId: "reviews",
    message: "belum ada ulasan Google yang ditampilkan.",
  },
  faq: { summaryId: "faq", message: "belum ada FAQ aktif." },
};

function emptySectionIssue(block: PageBuilderBlock, catalog: Catalog) {
  if (block.type !== "section") return null;
  const empty = emptySectionMessages[block.sectionKey];
  if (!empty) return null;
  const summary = catalog.sourceSummary.find(
    (item) => item.id === empty.summaryId,
  );
  return summary?.ready === false ? empty.message : null;
}

function sourceDataContext(
  block: PageBuilderBlock,
  catalog: Catalog,
): PageDataContext | null {
  if (block.type === "section") return sectionDataContexts[block.sectionKey];
  if (block.type === "product_cta") {
    const product = catalog.products.find(
      (item) => item.assignment?.id === block.assignmentId,
    );
    return {
      actions: [
        {
          tool: "cta",
          label: product ? `Tombol ${product.name}` : "Tombol WhatsApp",
          target: { kind: "assignment", id: block.assignmentId },
        },
      ],
    };
  }
  if (block.type === "link") {
    return {
      actions: [
        {
          tool: "links",
          label: "Tautan & sosial",
          target: { kind: "link", id: block.linkId },
        },
      ],
    };
  }
  return null;
}

function pageDataToolLabel(tool: PageDataToolKey) {
  return (
    {
      identity: "Profil & logo",
      campaigns: "konten unggulan",
      gallery: "galeri produk",
      cta: "tombol WhatsApp",
      reviews: "ulasan Google",
      faq: "FAQ",
      links: "tautan & sosial",
      tracking: "Tracking Meta",
    } satisfies Record<PageDataToolKey, string>
  )[tool];
}

function label(block: PageBuilderBlock, catalog: Catalog) {
  if (block.type === "rich_text") return "Teks";
  if (block.type === "heading") return "Judul";
  if (block.type === "html") return "HTML lama";
  if (block.type === "image") return "Gambar";
  if (block.type === "spacer") return "Pemisah & jarak";
  if (block.type === "section") {
    if (block.sectionKey === "products") return "Judul daftar WhatsApp";
    if (block.sectionKey === "secondary_links") return "Judul daftar tautan";
    if (block.sectionKey === "social_links") return "Judul daftar media sosial";
    return (
      catalog.sections.find((item) => item.sectionKey === block.sectionKey)
        ?.label ?? "Section"
    );
  }
  if (block.type === "product_cta") {
    return (
      catalog.products.find(
        (item) => item.assignment?.id === block.assignmentId,
      )?.name ??
      catalog.inactiveNames?.[block.assignmentId] ??
      "Tombol WhatsApp"
    );
  }
  if (block.type === "form") return block.title;
  return (
    catalog.links.find((item) => item.id === block.linkId)?.label ??
    catalog.inactiveNames?.[block.linkId] ??
    "Tautan"
  );
}

function blockConfigurationIssue(block: PageBuilderBlock) {
  if (block.type === "image" && !block.path) return "Gambar belum diunggah";
  if (block.type === "image" && !block.alt)
    return "Teks alternatif gambar belum diisi";
  return null;
}
