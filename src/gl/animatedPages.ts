export const DEFAULT_ANIMATED_FRAME_MS = 80;
export const MIN_ANIMATED_FRAME_MS = 33;
export const MAX_ANIMATED_FRAME_MS = 500;

export interface AnimatedPageRefresherOptions {
  readonly requestPaint: () => void;
  readonly isDocumentVisible: () => boolean;
  readonly now?: () => number;
  readonly setTimeoutFn?: (callback: () => void, delayMs: number) => number;
  readonly clearTimeoutFn?: (timerId: number) => void;
}

export interface AnimatedPageRefresher {
  setVisibleAnimatedPages(elements: ReadonlyArray<HTMLElement>): void;
  onPaintEvent(changedElements: ReadonlyArray<Element> | undefined): ReadonlyArray<HTMLElement>;
  onVisibilityChange(): void;
  dispose(): void;
}

function findAnimatedNode(el: Element): Element | null {
  if (el.getAttribute("data-animated") === "true") {
    return el;
  }
  return el.querySelector('[data-animated="true"]');
}

/**
 * Returns true if the page element or an inline SVG child declares `data-animated="true"`.
 */
export function isAnimatedPageElement(el: Element): boolean {
  return findAnimatedNode(el) !== null;
}

/**
 * Reads the target frame interval in milliseconds for an animated page element,
 * clamping to `[MIN_ANIMATED_FRAME_MS, MAX_ANIMATED_FRAME_MS]`.
 */
export function readAnimatedPageFrameMs(el: Element): number {
  const animatedNode = findAnimatedNode(el);
  if (!animatedNode) {
    return DEFAULT_ANIMATED_FRAME_MS;
  }
  const raw = animatedNode.getAttribute("data-frame-ms");
  if (!raw) {
    return DEFAULT_ANIMATED_FRAME_MS;
  }
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_ANIMATED_FRAME_MS;
  }
  return Math.min(MAX_ANIMATED_FRAME_MS, Math.max(MIN_ANIMATED_FRAME_MS, Math.round(parsed)));
}

/**
 * Schedules `requestPaint()` refreshes solely for visible animated pages when
 * native `paint` events do not arrive on animation ticks, remaining idle on static pages.
 */
export function createAnimatedPageRefresher(
  options: AnimatedPageRefresherOptions,
): AnimatedPageRefresher {
  const now = options.now ?? (() => performance.now());
  const setTimeoutFn = options.setTimeoutFn ?? ((cb, ms) => window.setTimeout(cb, ms));
  const clearTimeoutFn = options.clearTimeoutFn ?? ((id) => window.clearTimeout(id));

  let activeAnimatedElements: HTMLElement[] = [];
  let frameMs = DEFAULT_ANIMATED_FRAME_MS;
  let pendingForcedElements: HTMLElement[] | null = null;
  let lastNativeAnimatedPaintAt = Number.NEGATIVE_INFINITY;
  let timerId: number | null = null;
  let disposed = false;

  function cancelTimer(): void {
    if (timerId !== null) {
      clearTimeoutFn(timerId);
      timerId = null;
    }
  }

  function scheduleTick(): void {
    if (
      disposed ||
      timerId !== null ||
      activeAnimatedElements.length === 0 ||
      !options.isDocumentVisible()
    ) {
      return;
    }
    timerId = setTimeoutFn(onTimerTick, frameMs);
  }

  function onTimerTick(): void {
    timerId = null;
    if (disposed || activeAnimatedElements.length === 0 || !options.isDocumentVisible()) {
      return;
    }
    const elapsedSinceNative = now() - lastNativeAnimatedPaintAt;
    if (elapsedSinceNative >= frameMs * 1.5) {
      pendingForcedElements = [...activeAnimatedElements];
      options.requestPaint();
    }
    scheduleTick();
  }

  return {
    setVisibleAnimatedPages(elements) {
      const deduped: HTMLElement[] = [];
      const seen = new Set<HTMLElement>();
      for (const el of elements) {
        if (!seen.has(el)) {
          seen.add(el);
          deduped.push(el);
        }
      }

      activeAnimatedElements = deduped;
      if (deduped.length === 0 || !options.isDocumentVisible()) {
        cancelTimer();
        pendingForcedElements = null;
        return;
      }

      let nextFrameMs = DEFAULT_ANIMATED_FRAME_MS;
      for (let i = 0; i < deduped.length; i += 1) {
        const ms = readAnimatedPageFrameMs(deduped[i]);
        nextFrameMs = i === 0 ? ms : Math.min(nextFrameMs, ms);
      }

      if (nextFrameMs !== frameMs) {
        frameMs = nextFrameMs;
        cancelTimer();
      }
      scheduleTick();
    },

    onPaintEvent(changedElements) {
      const forced = pendingForcedElements;
      pendingForcedElements = null;

      if (forced === null) {
        if (changedElements && changedElements.length > 0 && activeAnimatedElements.length > 0) {
          const activeSet = new Set<Element>(activeAnimatedElements);
          for (const el of changedElements) {
            if (activeSet.has(el)) {
              lastNativeAnimatedPaintAt = now();
              break;
            }
          }
        }
        return [];
      }

      if (!changedElements || changedElements.length === 0) {
        return forced;
      }
      const changedSet = new Set<Element>(changedElements);
      return forced.filter((el) => !changedSet.has(el));
    },

    onVisibilityChange() {
      if (disposed) {
        return;
      }
      if (!options.isDocumentVisible() || activeAnimatedElements.length === 0) {
        cancelTimer();
        pendingForcedElements = null;
        return;
      }
      scheduleTick();
    },

    dispose() {
      disposed = true;
      cancelTimer();
      pendingForcedElements = null;
      activeAnimatedElements = [];
    },
  };
}
