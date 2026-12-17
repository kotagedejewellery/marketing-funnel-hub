"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

export type PageDataToolKey =
  | "identity"
  | "campaigns"
  | "gallery"
  | "cta"
  | "reviews"
  | "faq"
  | "links"
  | "formResponses"
  | "tracking";

export type PageDataSelection = {
  tool: PageDataToolKey;
  target?: { kind: "assignment" | "link"; id: string };
};

export type PageDataCanvasBlock =
  | { type: "product_cta"; assignmentId: string }
  | { type: "link"; linkId: string };

type PageDataManagerContextValue = {
  selection: PageDataSelection | null;
  select?: (selection: PageDataSelection) => void;
  addToCanvas?: (block: PageDataCanvasBlock) => void;
  placeWhenReady?: (block: PageDataCanvasBlock) => void;
  isOnCanvas?: (block: PageDataCanvasBlock) => boolean;
};

const PageDataManagerContext =
  createContext<PageDataManagerContextValue | null>(null);

export function PageDataManagerProvider({
  selection,
  onSelect,
  onAddToCanvas,
  onPlaceWhenReady,
  isOnCanvas,
  children,
}: {
  selection: PageDataSelection | null;
  onSelect?: (selection: PageDataSelection) => void;
  onAddToCanvas?: (block: PageDataCanvasBlock) => void;
  onPlaceWhenReady?: (block: PageDataCanvasBlock) => void;
  isOnCanvas?: (block: PageDataCanvasBlock) => boolean;
  children: ReactNode;
}) {
  return (
    <PageDataManagerContext.Provider
      value={{
        selection,
        select: onSelect,
        addToCanvas: onAddToCanvas,
        placeWhenReady: onPlaceWhenReady,
        isOnCanvas,
      }}
    >
      {children}
    </PageDataManagerContext.Provider>
  );
}

export function usePageDataManager() {
  return useContext(PageDataManagerContext)?.selection ?? null;
}

export function useSelectPageDataManager() {
  return useContext(PageDataManagerContext)?.select;
}

export function useAddPageDataToCanvas() {
  return useContext(PageDataManagerContext)?.addToCanvas;
}

/**
 * For data just created in a manager: the builder places it on the canvas
 * (above the Footer) as soon as its refreshed data includes it, and keeps the
 * manager open. Outside the builder this is undefined.
 */
export function usePlaceNewPageDataOnCanvas() {
  return useContext(PageDataManagerContext)?.placeWhenReady;
}

type PlaceableState = {
  ok?: boolean;
  placeOnCanvas?: PageDataCanvasBlock;
};

/**
 * Wraps a manager form's server action so newly created data is handed to the
 * builder as soon as the action returns. This runs inside the action, because
 * the form itself may unmount in the same update (the last product added).
 */
export function usePlacingAction<State extends PlaceableState>(
  action: (previous: State, formData: FormData) => Promise<State>,
) {
  const placeWhenReady = usePlaceNewPageDataOnCanvas();
  const placeRef = useRef(placeWhenReady);
  useEffect(() => {
    placeRef.current = placeWhenReady;
  });
  return useCallback(
    async (previous: State, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.ok && result.placeOnCanvas)
        placeRef.current?.(result.placeOnCanvas);
      return result;
    },
    [action],
  );
}

export function useIsPageDataOnCanvas() {
  return useContext(PageDataManagerContext)?.isOnCanvas;
}
