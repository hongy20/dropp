export interface FullscreenButtonLike {
  hidden: boolean;
  readonly dataset: Record<string, string | undefined>;
  setAttribute(name: string, value: string): void;
  addEventListener(type: "click", listener: () => void): void;
  removeEventListener(type: "click", listener: () => void): void;
}

export interface FullscreenTargetLike {
  requestFullscreen(): Promise<void>;
}

export interface FullscreenDocumentLike {
  readonly fullscreenEnabled?: boolean;
  readonly fullscreenElement?: Element | null;
  readonly documentElement?: FullscreenTargetLike | null;
  exitFullscreen?(): Promise<void>;
  addEventListener(type: "fullscreenchange", listener: () => void): void;
  removeEventListener(type: "fullscreenchange", listener: () => void): void;
}

export interface FullscreenKeyEventLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly defaultPrevented?: boolean;
  readonly target: EventTarget | null;
}

export interface FullscreenWindowLike {
  addEventListener(type: "keydown", listener: (event: FullscreenKeyEventLike) => void): void;
  removeEventListener(type: "keydown", listener: (event: FullscreenKeyEventLike) => void): void;
}

export interface FullscreenControllerOptions {
  readonly button: FullscreenButtonLike;
  readonly targetDocument?: FullscreenDocumentLike | null;
  readonly targetWindow?: FullscreenWindowLike | null;
  readonly targetElement?: FullscreenTargetLike | null;
}

export interface FullscreenController {
  readonly isSupported: boolean;
  isFullscreen(): boolean;
  toggle(): Promise<boolean>;
  dispose(): void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }
  const el = target as {
    readonly tagName?: string;
    readonly isContentEditable?: boolean;
  };
  if (el.isContentEditable) {
    return true;
  }
  const tag = (el.tagName ?? "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Coordinates native Fullscreen API button state, `fullscreenchange` synchronization,
 * and the optional `f` keyboard shortcut.
 */
export function createFullscreenController(
  options: FullscreenControllerOptions,
): FullscreenController {
  const { button } = options;
  const doc: FullscreenDocumentLike | null =
    options.targetDocument !== undefined
      ? options.targetDocument
      : typeof document !== "undefined"
        ? (document as unknown as FullscreenDocumentLike)
        : null;
  const win: FullscreenWindowLike | null =
    options.targetWindow !== undefined
      ? options.targetWindow
      : typeof window !== "undefined"
        ? (window as unknown as FullscreenWindowLike)
        : null;
  const targetElement: FullscreenTargetLike | null =
    options.targetElement !== undefined ? options.targetElement : (doc?.documentElement ?? null);

  const isSupported = Boolean(
    doc?.fullscreenEnabled &&
    targetElement &&
    typeof targetElement.requestFullscreen === "function",
  );

  if (!isSupported || !doc || !targetElement) {
    button.hidden = true;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", "Enter fullscreen");
    button.dataset.fullscreen = "false";
    return {
      isSupported: false,
      isFullscreen: () => false,
      toggle: async () => false,
      dispose: () => {},
    };
  }

  let disposed = false;

  const isFullscreen = (): boolean => Boolean(doc.fullscreenElement);

  const syncState = (): void => {
    const active = isFullscreen();
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen");
    button.dataset.fullscreen = String(active);
  };

  const toggle = async (): Promise<boolean> => {
    if (disposed) {
      return false;
    }
    try {
      if (isFullscreen()) {
        if (typeof doc.exitFullscreen === "function") {
          await doc.exitFullscreen();
        }
      } else {
        await targetElement.requestFullscreen();
      }
      syncState();
      return isFullscreen();
    } catch {
      syncState();
      return isFullscreen();
    }
  };

  const onButtonClick = (): void => {
    void toggle();
  };

  const onFullscreenChange = (): void => {
    syncState();
  };

  const onKeyDown = (event: FullscreenKeyEventLike): void => {
    if (
      disposed ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isEditableTarget(event.target)
    ) {
      return;
    }
    if (event.key.toLowerCase() === "f") {
      void toggle();
    }
  };

  button.hidden = false;
  syncState();
  button.addEventListener("click", onButtonClick);
  doc.addEventListener("fullscreenchange", onFullscreenChange);
  win?.addEventListener("keydown", onKeyDown);

  return {
    isSupported: true,
    isFullscreen,
    toggle,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      button.removeEventListener("click", onButtonClick);
      doc.removeEventListener("fullscreenchange", onFullscreenChange);
      win?.removeEventListener("keydown", onKeyDown);
    },
  };
}
