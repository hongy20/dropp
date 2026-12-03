export const CHROME_IDLE_MS = 2500;
export const CHROME_IDLE_CLASS = "reader-chrome--idle";

export interface ChromeIdleElementLike {
  readonly classList: {
    toggle(token: string, force?: boolean): void;
  };
}

export interface ChromeIdleControllerOptions {
  readonly element: ChromeIdleElementLike;
  readonly idleMs?: number;
  readonly setTimeoutFn?: (callback: () => void, delayMs: number) => number;
  readonly clearTimeoutFn?: (timerId: number) => void;
}

export interface ChromeIdleController {
  reveal(): void;
  setHeld(held: boolean): void;
  isHeld(): boolean;
  dispose(): void;
}

/**
 * Manages the 2500 ms auto-fade timer for reader corner controls, waking on
 * interaction and staying visible while hovered or keyboard-focused.
 */
export function createChromeIdleController(
  options: ChromeIdleControllerOptions,
): ChromeIdleController {
  const { element } = options;
  const idleMs =
    options.idleMs !== undefined && Number.isFinite(options.idleMs) && options.idleMs > 0
      ? options.idleMs
      : CHROME_IDLE_MS;
  const setTimeoutFn = options.setTimeoutFn ?? ((cb, ms) => window.setTimeout(cb, ms));
  const clearTimeoutFn = options.clearTimeoutFn ?? ((id) => window.clearTimeout(id));

  let timerId: number | null = null;
  let held = false;
  let disposed = false;

  function clearTimer(): void {
    if (timerId !== null) {
      clearTimeoutFn(timerId);
      timerId = null;
    }
  }

  function scheduleHide(): void {
    clearTimer();
    if (disposed || held) {
      return;
    }
    timerId = setTimeoutFn(() => {
      timerId = null;
      if (!disposed && !held) {
        element.classList.toggle(CHROME_IDLE_CLASS, true);
      }
    }, idleMs);
  }

  function reveal(): void {
    if (disposed) {
      return;
    }
    element.classList.toggle(CHROME_IDLE_CLASS, false);
    scheduleHide();
  }

  // Start the initial idle countdown immediately upon creation.
  scheduleHide();

  return {
    reveal,
    setHeld(nextHeld) {
      if (disposed) {
        return;
      }
      held = nextHeld;
      if (held) {
        element.classList.toggle(CHROME_IDLE_CLASS, false);
        clearTimer();
      } else {
        scheduleHide();
      }
    },
    isHeld: () => held,
    dispose() {
      disposed = true;
      clearTimer();
    },
  };
}
