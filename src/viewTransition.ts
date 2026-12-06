export const ACTIVE_BOOK_COVER_TRANSITION_NAME = "active-book-cover";

export interface ViewTransitionLike {
  readonly finished: Promise<unknown>;
}

export interface NavigationHistoryEntryLike {
  readonly url?: string | null;
}

export interface NavigationActivationLike {
  readonly from?: NavigationHistoryEntryLike | null;
  readonly entry?: NavigationHistoryEntryLike | null;
  readonly navigationType?: string;
}

export interface PageSwapEventLike {
  readonly viewTransition?: ViewTransitionLike | null;
  readonly activation?: NavigationActivationLike | null;
}

export interface PageRevealEventLike {
  readonly viewTransition?: ViewTransitionLike | null;
  readonly activation?: NavigationActivationLike | null;
}

export interface ViewTransitionElementLike {
  readonly style: {
    viewTransitionName: string;
  };
}

export interface ViewTransitionShelfLike {
  querySelector(selector: string): unknown;
}

export interface ViewTransitionWindowLike {
  readonly navigation?: {
    readonly activation?: NavigationActivationLike | null;
  } | null;
  matchMedia?(query: string): { readonly matches: boolean };
  addEventListener(type: "pageswap", listener: (event: PageSwapEventLike) => void): void;
  addEventListener(type: "pagereveal", listener: (event: PageRevealEventLike) => void): void;
  removeEventListener(type: "pageswap", listener: (event: PageSwapEventLike) => void): void;
  removeEventListener(type: "pagereveal", listener: (event: PageRevealEventLike) => void): void;
}

export interface ViewTransitionController {
  clear(): void;
  dispose(): void;
}

function parseUrl(url: string | URL | null | undefined): URL | null {
  if (url instanceof URL) {
    return url;
  }
  if (typeof url !== "string" || url.trim().length === 0) {
    return null;
  }
  try {
    return new URL(url, "https://dropp.invalid/");
  } catch {
    return null;
  }
}

/**
 * Returns `true` when `pathname` identifies the bookshelf library document (`/` or `index.html`,
 * including subpath deployments such as `/dropp/` or `/dropp/index.html`).
 */
export function isLibraryPathname(pathname: string): boolean {
  if (pathname.length === 0) {
    return false;
  }
  return pathname === "/" || pathname.endsWith("/") || /(?:^|\/)index\.html$/i.test(pathname);
}

/**
 * Returns `true` when `url` resolves to the bookshelf library page.
 */
export function isLibraryUrl(url: string | URL | null | undefined): boolean {
  const parsed = parseUrl(url);
  if (!parsed) {
    return false;
  }
  return isLibraryPathname(parsed.pathname);
}

/**
 * Extracts the target book ID from a `reader.html` URL, falling back to `defaultBookId` when
 * `?book=` is omitted or blank, and returning `null` for non-reader URLs (such as `settings.html`
 * or `index.html`).
 */
export function resolveTransitionBookId(
  url: string | URL | null | undefined,
  defaultBookId: string,
): string | null {
  const parsed = parseUrl(url);
  if (!parsed) {
    return null;
  }
  if (!/(?:^|\/)reader\.html$/i.test(parsed.pathname)) {
    return null;
  }
  const bookParam = parsed.searchParams.get("book")?.trim() ?? "";
  if (bookParam.length > 0) {
    return bookParam;
  }
  const fallback = defaultBookId.trim();
  return fallback.length > 0 ? fallback : null;
}

function prefersReducedMotion(win: ViewTransitionWindowLike): boolean {
  return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function resolveRevealFromUrl(
  event: PageRevealEventLike,
  win: ViewTransitionWindowLike,
): string | null {
  return win.navigation?.activation?.from?.url ?? event.activation?.from?.url ?? null;
}

function asStyleElement(node: unknown): ViewTransitionElementLike | null {
  if (!node || typeof node !== "object") {
    return null;
  }
  const candidate = node as { style?: unknown };
  if (!candidate.style || typeof candidate.style !== "object") {
    return null;
  }
  return node as ViewTransitionElementLike;
}

function findBookCover(
  shelfEl: ViewTransitionShelfLike,
  bookId: string | null,
): ViewTransitionElementLike | null {
  if (!bookId) {
    return null;
  }
  const escaped = bookId.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  try {
    return asStyleElement(
      shelfEl.querySelector(`.book-card[data-book-id="${escaped}"] .book-card__cover`),
    );
  } catch {
    return null;
  }
}

interface TransientTransitionState {
  clear(): void;
  assign(el: ViewTransitionElementLike, transition: ViewTransitionLike): void;
}

function createTransientTransitionState(): TransientTransitionState {
  let activeElement: ViewTransitionElementLike | null = null;
  let activeTransition: ViewTransitionLike | null = null;

  const clear = (): void => {
    if (activeElement) {
      activeElement.style.viewTransitionName = "";
    }
    activeElement = null;
    activeTransition = null;
  };

  const assign = (el: ViewTransitionElementLike, transition: ViewTransitionLike): void => {
    clear();
    el.style.viewTransitionName = ACTIVE_BOOK_COVER_TRANSITION_NAME;
    activeElement = el;
    activeTransition = transition;
    const cleanup = (): void => {
      if (activeTransition === transition) {
        clear();
      }
    };
    void transition.finished.then(cleanup, cleanup);
  };

  return { clear, assign };
}

function defaultViewTransitionWindow(): ViewTransitionWindowLike | null {
  return typeof window !== "undefined" ? (window as unknown as ViewTransitionWindowLike) : null;
}

/**
 * Participates in cross-document View Transitions on the bookshelf (`index.html`), transiently
 * naming the target book's `.book-card__cover` during `pageswap` to `reader.html` and
 * `pagereveal` from `reader.html`, and clearing it once `viewTransition.finished` settles.
 */
export function attachLibraryViewTransitions(
  shelfEl: ViewTransitionShelfLike,
  defaultBookId: string,
  win: ViewTransitionWindowLike | null = defaultViewTransitionWindow(),
): ViewTransitionController {
  if (!win) {
    return { clear() {}, dispose() {} };
  }

  const state = createTransientTransitionState();
  let disposed = false;

  const onPageSwap = (event: PageSwapEventLike): void => {
    if (disposed) {
      return;
    }
    const transition = event.viewTransition;
    if (!transition || prefersReducedMotion(win)) {
      state.clear();
      return;
    }
    const bookId = resolveTransitionBookId(event.activation?.entry?.url ?? null, defaultBookId);
    const cover = findBookCover(shelfEl, bookId);
    if (cover) {
      state.assign(cover, transition);
    } else {
      state.clear();
    }
  };

  const onPageReveal = (event: PageRevealEventLike): void => {
    if (disposed) {
      return;
    }
    const transition = event.viewTransition;
    if (!transition || prefersReducedMotion(win)) {
      state.clear();
      return;
    }
    const bookId = resolveTransitionBookId(resolveRevealFromUrl(event, win), defaultBookId);
    const cover = findBookCover(shelfEl, bookId);
    if (cover) {
      state.assign(cover, transition);
    } else {
      state.clear();
    }
  };

  win.addEventListener("pageswap", onPageSwap);
  win.addEventListener("pagereveal", onPageReveal);

  return {
    clear: state.clear,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      state.clear();
      win.removeEventListener("pageswap", onPageSwap);
      win.removeEventListener("pagereveal", onPageReveal);
    },
  };
}

/**
 * Participates in cross-document View Transitions on the reader (`reader.html`), transiently
 * naming `#book-canvas` during library-to-reader (`pagereveal`) and reader-to-library
 * (`pageswap`) navigations, and clearing it once `viewTransition.finished` settles.
 */
export function attachReaderViewTransitions(
  canvasEl: ViewTransitionElementLike,
  win: ViewTransitionWindowLike | null = defaultViewTransitionWindow(),
): ViewTransitionController {
  if (!win) {
    return { clear() {}, dispose() {} };
  }

  const state = createTransientTransitionState();
  let disposed = false;

  const onPageSwap = (event: PageSwapEventLike): void => {
    if (disposed) {
      return;
    }
    const transition = event.viewTransition;
    if (!transition || prefersReducedMotion(win)) {
      state.clear();
      return;
    }
    if (isLibraryUrl(event.activation?.entry?.url ?? null)) {
      state.assign(canvasEl, transition);
    } else {
      state.clear();
    }
  };

  const onPageReveal = (event: PageRevealEventLike): void => {
    if (disposed) {
      return;
    }
    const transition = event.viewTransition;
    if (!transition || prefersReducedMotion(win)) {
      state.clear();
      return;
    }
    if (isLibraryUrl(resolveRevealFromUrl(event, win))) {
      state.assign(canvasEl, transition);
    } else {
      state.clear();
    }
  };

  win.addEventListener("pageswap", onPageSwap);
  win.addEventListener("pagereveal", onPageReveal);

  return {
    clear: state.clear,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      state.clear();
      win.removeEventListener("pageswap", onPageSwap);
      win.removeEventListener("pagereveal", onPageReveal);
    },
  };
}
