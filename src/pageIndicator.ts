export const PAGE_INDICATOR_IDLE_MS = 2500;
export const PAGE_INDICATOR_IDLE_CLASS = "page-indicator--idle";
export const PAGE_INDICATOR_BOOKMARKED_CLASS = "page-indicator--bookmarked";

export interface PageIndicatorElementLike {
  textContent: string | null;
  readonly classList: {
    toggle(token: string, force?: boolean): void;
  };
}

export interface PageIndicatorTextElementLike {
  textContent: string | null;
}

export interface PageIndicatorControllerOptions {
  readonly element: PageIndicatorElementLike;
  readonly labelElement?: PageIndicatorTextElementLike | null;
  readonly liveElement?: PageIndicatorTextElementLike | null;
  readonly totalPages: number;
  readonly idleMs?: number;
  readonly setTimeoutFn?: (callback: () => void, delayMs: number) => number;
  readonly clearTimeoutFn?: (timerId: number) => void;
}

export interface PageIndicatorController {
  updatePages(pageNumbers: ReadonlyArray<number>): void;
  setBookmarked(bookmarked: boolean): void;
  setPaused(paused: boolean): void;
  reveal(): void;
  dispose(): void;
}

/**
 * Formats 1-based active page numbers as `Page N / Total` or `Pages L–R / Total`.
 */
export function formatPageIndicator(
  pageNumbers: ReadonlyArray<number>,
  totalPages: number,
): string {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return "";
  }
  const safeTotal = Math.floor(totalPages);
  const unique = new Set<number>();
  for (const raw of pageNumbers) {
    if (Number.isInteger(raw) && raw >= 1 && raw <= safeTotal) {
      unique.add(raw);
    }
  }
  if (unique.size === 0) {
    return "";
  }
  const sorted = Array.from(unique).sort((a, b) => a - b);
  if (sorted.length === 1) {
    return `Page ${sorted[0]} / ${safeTotal}`;
  }
  return `Pages ${sorted[0]}–${sorted[sorted.length - 1]} / ${safeTotal}`;
}

/**
 * Controls the floating bottom page indicator text and idle auto-fade timer.
 */
export function createPageIndicatorController(
  options: PageIndicatorControllerOptions,
): PageIndicatorController {
  const { element, labelElement, liveElement, totalPages } = options;
  const idleMs =
    options.idleMs !== undefined && Number.isFinite(options.idleMs) && options.idleMs > 0
      ? options.idleMs
      : PAGE_INDICATOR_IDLE_MS;
  const setTimeoutFn = options.setTimeoutFn ?? ((cb, ms) => window.setTimeout(cb, ms));
  const clearTimeoutFn = options.clearTimeoutFn ?? ((id) => window.clearTimeout(id));

  let timerId: number | null = null;
  let paused = false;
  let disposed = false;

  function clearTimer(): void {
    if (timerId !== null) {
      clearTimeoutFn(timerId);
      timerId = null;
    }
  }

  function reveal(): void {
    if (disposed) {
      return;
    }
    element.classList.toggle(PAGE_INDICATOR_IDLE_CLASS, false);
    clearTimer();
    if (paused) {
      return;
    }
    timerId = setTimeoutFn(() => {
      timerId = null;
      if (!disposed && !paused) {
        element.classList.toggle(PAGE_INDICATOR_IDLE_CLASS, true);
      }
    }, idleMs);
  }

  return {
    updatePages(pageNumbers) {
      if (disposed) {
        return;
      }
      const label = formatPageIndicator(pageNumbers, totalPages);
      if (label.length > 0) {
        if (labelElement) {
          labelElement.textContent = label;
        } else {
          element.textContent = label;
        }
        if (liveElement) {
          liveElement.textContent = label;
        }
        reveal();
      }
    },
    setBookmarked(bookmarked) {
      if (disposed) {
        return;
      }
      element.classList.toggle(PAGE_INDICATOR_BOOKMARKED_CLASS, bookmarked);
    },
    setPaused(nextPaused) {
      if (disposed) {
        return;
      }
      paused = nextPaused;
      if (paused) {
        element.classList.toggle(PAGE_INDICATOR_IDLE_CLASS, false);
        clearTimer();
      } else {
        reveal();
      }
    },
    reveal,
    dispose() {
      disposed = true;
      clearTimer();
    },
  };
}
