export interface SpotlightCardLike {
  readonly dataset: Record<string, string | undefined>;
}

export interface SpotlightTargetLike {
  closest?(selector: string): SpotlightCardLike | null;
  readonly parentElement?: SpotlightTargetLike | null;
}

export interface SpotlightClickEventLike {
  readonly target: unknown;
  readonly pointerType?: string;
  readonly detail?: number;
  preventDefault(): void;
}

export interface SpotlightPointerEventLike {
  readonly pointerType?: string;
}

export interface SpotlightKeyEventLike {
  readonly key: string;
}

export interface SpotlightRootLike {
  contains(node: unknown): boolean;
  addEventListener(type: "click", listener: (event: SpotlightClickEventLike) => void): void;
  removeEventListener(type: "click", listener: (event: SpotlightClickEventLike) => void): void;
}

export interface SpotlightDocumentLike {
  addEventListener(type: "click", listener: (event: SpotlightClickEventLike) => void): void;
  addEventListener(
    type: "pointerdown" | "pointermove",
    listener: (event: SpotlightPointerEventLike) => void,
    options?: AddEventListenerOptions,
  ): void;
  addEventListener(type: "keydown", listener: (event: SpotlightKeyEventLike) => void): void;
  removeEventListener(type: "click", listener: (event: SpotlightClickEventLike) => void): void;
  removeEventListener(
    type: "pointerdown" | "pointermove",
    listener: (event: SpotlightPointerEventLike) => void,
  ): void;
  removeEventListener(type: "keydown", listener: (event: SpotlightKeyEventLike) => void): void;
}

export interface SpotlightWindowLike {
  addEventListener(type: "pageshow", listener: () => void): void;
  removeEventListener(type: "pageshow", listener: () => void): void;
}

export interface TouchSpotlightController {
  getActiveCard(): SpotlightCardLike | null;
  clear(): void;
  dispose(): void;
}

function findBookCard(target: unknown, root: SpotlightRootLike): SpotlightCardLike | null {
  if (!target || typeof target !== "object") {
    return null;
  }
  const node = target as SpotlightTargetLike;
  const closestOwner = typeof node.closest === "function" ? node : node.parentElement;
  if (!closestOwner || typeof closestOwner.closest !== "function") {
    return null;
  }
  const card = closestOwner.closest(".book-card");
  if (!card || !root.contains(card)) {
    return null;
  }
  return card;
}

/**
 * Enables two-tap touch spotlight preview on `.book-card` anchors inside `root`
 * while keeping mouse clicks, keyboard activation, and native touch scrolling direct.
 */
export function attachTouchSpotlight(
  root: SpotlightRootLike,
  doc: SpotlightDocumentLike | null = typeof document !== "undefined"
    ? (document as unknown as SpotlightDocumentLike)
    : null,
  win: SpotlightWindowLike | null = typeof window !== "undefined"
    ? (window as unknown as SpotlightWindowLike)
    : null,
): TouchSpotlightController {
  let activeCard: SpotlightCardLike | null = null;
  let lastPointerType: string | null = null;
  let disposed = false;

  const clear = (): void => {
    if (!activeCard) {
      return;
    }
    delete activeCard.dataset.spotlight;
    activeCard = null;
  };

  const resolveClickPointerType = (event: SpotlightClickEventLike): string => {
    if (typeof event.pointerType === "string") {
      return event.pointerType;
    }
    if (event.detail === 0) {
      return "";
    }
    return lastPointerType ?? "";
  };

  const onRootClick = (event: SpotlightClickEventLike): void => {
    if (disposed) {
      return;
    }
    const card = findBookCard(event.target, root);
    if (!card) {
      return;
    }
    if (resolveClickPointerType(event) !== "touch") {
      return;
    }
    if (activeCard === card && card.dataset.spotlight === "true") {
      return;
    }
    event.preventDefault();
    clear();
    card.dataset.spotlight = "true";
    activeCard = card;
  };

  const onDocumentClick = (event: SpotlightClickEventLike): void => {
    if (disposed || !activeCard) {
      return;
    }
    if (!findBookCard(event.target, root)) {
      clear();
    }
  };

  const onPointerDown = (event: SpotlightPointerEventLike): void => {
    lastPointerType = event.pointerType ?? null;
  };

  const onPointerMove = (event: SpotlightPointerEventLike): void => {
    if (event.pointerType === "mouse") {
      lastPointerType = "mouse";
      clear();
    }
  };

  const onKeyDown = (event: SpotlightKeyEventLike): void => {
    lastPointerType = null;
    if (event.key === "Escape") {
      clear();
    }
  };

  const onPageShow = (): void => {
    clear();
  };

  root.addEventListener("click", onRootClick);
  doc?.addEventListener("click", onDocumentClick);
  doc?.addEventListener("pointerdown", onPointerDown, { passive: true });
  doc?.addEventListener("pointermove", onPointerMove, { passive: true });
  doc?.addEventListener("keydown", onKeyDown);
  win?.addEventListener("pageshow", onPageShow);

  return {
    getActiveCard: () => activeCard,
    clear,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      clear();
      root.removeEventListener("click", onRootClick);
      doc?.removeEventListener("click", onDocumentClick);
      doc?.removeEventListener("pointerdown", onPointerDown);
      doc?.removeEventListener("pointermove", onPointerMove);
      doc?.removeEventListener("keydown", onKeyDown);
      win?.removeEventListener("pageshow", onPageShow);
    },
  };
}
