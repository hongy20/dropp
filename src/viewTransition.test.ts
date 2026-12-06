import { describe, expect, it } from "vitest";
import {
  ACTIVE_BOOK_COVER_TRANSITION_NAME,
  type NavigationActivationLike,
  type PageRevealEventLike,
  type PageSwapEventLike,
  type ViewTransitionElementLike,
  type ViewTransitionLike,
  type ViewTransitionShelfLike,
  type ViewTransitionWindowLike,
  attachLibraryViewTransitions,
  attachReaderViewTransitions,
  isLibraryPathname,
  isLibraryUrl,
  resolveTransitionBookId,
} from "./viewTransition";

interface DeferredTransition {
  readonly transition: ViewTransitionLike;
  resolve(): void;
  reject(reason?: unknown): void;
}

function createDeferredTransition(): DeferredTransition {
  let resolveFn!: (value?: unknown) => void;
  let rejectFn!: (reason?: unknown) => void;
  const finished = new Promise<unknown>((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  return {
    transition: { finished },
    resolve() {
      resolveFn();
    },
    reject(reason = new Error("aborted")) {
      rejectFn(reason);
    },
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function createFakeWindow(
  options: { reducedMotion?: boolean; revealFromUrl?: string | null } = {},
) {
  let reducedMotion = options.reducedMotion ?? false;
  let revealFromUrl: string | null = options.revealFromUrl ?? null;

  const pageSwapListeners = new Set<(event: PageSwapEventLike) => void>();
  const pageRevealListeners = new Set<(event: PageRevealEventLike) => void>();

  const navigation: { activation: NavigationActivationLike | null } = {
    activation: revealFromUrl !== null ? { from: { url: revealFromUrl } } : null,
  };

  const win: ViewTransitionWindowLike = {
    navigation,
    matchMedia(query: string) {
      return {
        matches: query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false,
      };
    },
    addEventListener(type: "pageswap" | "pagereveal", listener: (...args: never[]) => void) {
      if (type === "pageswap") {
        pageSwapListeners.add(listener as (event: PageSwapEventLike) => void);
      } else {
        pageRevealListeners.add(listener as (event: PageRevealEventLike) => void);
      }
    },
    removeEventListener(type: "pageswap" | "pagereveal", listener: (...args: never[]) => void) {
      if (type === "pageswap") {
        pageSwapListeners.delete(listener as (event: PageSwapEventLike) => void);
      } else {
        pageRevealListeners.delete(listener as (event: PageRevealEventLike) => void);
      }
    },
  };

  return {
    win,
    setReducedMotion(next: boolean) {
      reducedMotion = next;
    },
    setRevealFromUrl(next: string | null) {
      revealFromUrl = next;
      navigation.activation = next !== null ? { from: { url: next } } : null;
    },
    dispatchPageSwap(event: PageSwapEventLike) {
      for (const listener of pageSwapListeners) {
        listener(event);
      }
    },
    dispatchPageReveal(event: PageRevealEventLike) {
      for (const listener of pageRevealListeners) {
        listener(event);
      }
    },
  };
}

function createFakeShelf(bookIds: readonly string[]) {
  const covers = new Map<string, ViewTransitionElementLike>();
  for (const id of bookIds) {
    covers.set(id, { style: { viewTransitionName: "" } });
  }

  const shelf: ViewTransitionShelfLike = {
    querySelector(selector: string): unknown {
      const match = /^\.book-card\[data-book-id="([^"]+)"\] \.book-card__cover$/.exec(selector);
      if (!match) {
        return null;
      }
      const unescaped = match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      return covers.get(unescaped) ?? null;
    },
  };

  return {
    shelf,
    coverFor(id: string): ViewTransitionElementLike {
      const cover = covers.get(id);
      if (!cover) {
        throw new Error(`Missing fake cover for ${id}`);
      }
      return cover;
    },
  };
}

describe("resolveTransitionBookId", () => {
  it("extracts explicit ?book= across root, subpath, and relative reader URLs", () => {
    expect(resolveTransitionBookId("/reader.html?book=celestia", "malaga")).toBe("celestia");
    expect(
      resolveTransitionBookId(
        "https://hongy20.github.io/dropp/reader.html?book=daily-prophet",
        "malaga",
      ),
    ).toBe("daily-prophet");
    expect(resolveTransitionBookId("./reader.html?book=celestia#page-3", "malaga")).toBe(
      "celestia",
    );
  });

  it("falls back to defaultBookId when ?book= is omitted or blank", () => {
    expect(resolveTransitionBookId("/reader.html", "malaga")).toBe("malaga");
    expect(resolveTransitionBookId("https://hongy20.github.io/dropp/reader.html", "malaga")).toBe(
      "malaga",
    );
    expect(resolveTransitionBookId("/reader.html?book=", "malaga")).toBe("malaga");
    expect(resolveTransitionBookId("/reader.html?book=%20%20", "malaga")).toBe("malaga");
  });

  it("excludes settings.html, library URLs, and empty inputs", () => {
    expect(resolveTransitionBookId("/settings.html", "malaga")).toBeNull();
    expect(
      resolveTransitionBookId("https://hongy20.github.io/dropp/settings.html", "malaga"),
    ).toBeNull();
    expect(
      resolveTransitionBookId(
        "https://hongy20.github.io/dropp/settings.html?book=celestia",
        "malaga",
      ),
    ).toBeNull();
    expect(resolveTransitionBookId("/", "malaga")).toBeNull();
    expect(resolveTransitionBookId("/index.html", "malaga")).toBeNull();
    expect(resolveTransitionBookId("https://hongy20.github.io/dropp/", "malaga")).toBeNull();
    expect(
      resolveTransitionBookId("https://hongy20.github.io/dropp/index.html", "malaga"),
    ).toBeNull();
    expect(resolveTransitionBookId("", "malaga")).toBeNull();
    expect(resolveTransitionBookId(null, "malaga")).toBeNull();
    expect(resolveTransitionBookId(undefined, "malaga")).toBeNull();
  });
});

describe("isLibraryUrl & isLibraryPathname", () => {
  it("recognizes root, index.html, and /dropp/ subpath library URLs", () => {
    expect(isLibraryPathname("/")).toBe(true);
    expect(isLibraryPathname("/dropp/")).toBe(true);
    expect(isLibraryPathname("/index.html")).toBe(true);
    expect(isLibraryPathname("/dropp/index.html")).toBe(true);
    expect(isLibraryPathname("")).toBe(false);

    expect(isLibraryUrl("/")).toBe(true);
    expect(isLibraryUrl("/index.html")).toBe(true);
    expect(isLibraryUrl("https://hongy20.github.io/dropp/")).toBe(true);
    expect(isLibraryUrl("https://hongy20.github.io/dropp/index.html")).toBe(true);
    expect(isLibraryUrl("./")).toBe(true);
    expect(isLibraryUrl("./index.html")).toBe(true);
  });

  it("rejects reader.html, settings.html, and empty inputs", () => {
    expect(isLibraryUrl("/reader.html")).toBe(false);
    expect(isLibraryUrl("https://hongy20.github.io/dropp/reader.html?book=malaga")).toBe(false);
    expect(isLibraryUrl("/settings.html")).toBe(false);
    expect(isLibraryUrl("https://hongy20.github.io/dropp/settings.html")).toBe(false);
    expect(isLibraryUrl("")).toBe(false);
    expect(isLibraryUrl(null)).toBe(false);
    expect(isLibraryUrl(undefined)).toBe(false);
  });
});

describe("attachLibraryViewTransitions", () => {
  it("names target cover on pageswap to reader.html and clears on finished", async () => {
    const env = createFakeWindow();
    const { shelf, coverFor } = createFakeShelf(["malaga", "daily-prophet", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const deferred = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: deferred.transition,
      activation: { entry: { url: "https://hongy20.github.io/dropp/reader.html?book=celestia" } },
    });

    expect(coverFor("celestia").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);
    expect(coverFor("malaga").style.viewTransitionName).toBe("");
    expect(coverFor("daily-prophet").style.viewTransitionName).toBe("");

    deferred.resolve();
    await flushMicrotasks();
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("falls back to defaultBookId when ?book= is omitted", async () => {
    const env = createFakeWindow();
    const { shelf, coverFor } = createFakeShelf(["malaga", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const deferred = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: deferred.transition,
      activation: { entry: { url: "/reader.html" } },
    });

    expect(coverFor("malaga").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    deferred.resolve();
    await flushMicrotasks();
    expect(coverFor("malaga").style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("ignores settings.html navigations", () => {
    const env = createFakeWindow();
    const { shelf, coverFor } = createFakeShelf(["malaga", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const deferred = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: deferred.transition,
      activation: { entry: { url: "https://hongy20.github.io/dropp/settings.html" } },
    });

    expect(coverFor("malaga").style.viewTransitionName).toBe("");
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("names matching cover on pagereveal from reader.html and clears on resolve and reject", async () => {
    const env = createFakeWindow({
      revealFromUrl: "https://hongy20.github.io/dropp/reader.html?book=daily-prophet",
    });
    const { shelf, coverFor } = createFakeShelf(["malaga", "daily-prophet", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const first = createDeferredTransition();
    env.dispatchPageReveal({ viewTransition: first.transition });
    expect(coverFor("daily-prophet").style.viewTransitionName).toBe(
      ACTIVE_BOOK_COVER_TRANSITION_NAME,
    );

    first.resolve();
    await flushMicrotasks();
    expect(coverFor("daily-prophet").style.viewTransitionName).toBe("");

    // Rejection of finished promise must also clean up without unhandled rejections.
    env.setRevealFromUrl("/reader.html?book=celestia");
    const second = createDeferredTransition();
    env.dispatchPageReveal({ viewTransition: second.transition });
    expect(coverFor("celestia").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    second.reject(new Error("skipped"));
    await flushMicrotasks();
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("does not clear a newer transition when an older transition settles later", async () => {
    const env = createFakeWindow();
    const { shelf, coverFor } = createFakeShelf(["malaga", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const first = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: first.transition,
      activation: { entry: { url: "/reader.html?book=malaga" } },
    });
    expect(coverFor("malaga").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    const second = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: second.transition,
      activation: { entry: { url: "/reader.html?book=celestia" } },
    });
    expect(coverFor("malaga").style.viewTransitionName).toBe("");
    expect(coverFor("celestia").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    first.resolve();
    await flushMicrotasks();
    expect(coverFor("celestia").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    second.resolve();
    await flushMicrotasks();
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("suppresses assignment under prefers-reduced-motion: reduce and cleans up on null transition or dispose", () => {
    const env = createFakeWindow({
      reducedMotion: true,
      revealFromUrl: "/reader.html?book=celestia",
    });
    const { shelf, coverFor } = createFakeShelf(["malaga", "celestia"]);
    const controller = attachLibraryViewTransitions(shelf, "malaga", env.win);

    const suppressedSwap = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: suppressedSwap.transition,
      activation: { entry: { url: "/reader.html?book=celestia" } },
    });
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    const suppressedReveal = createDeferredTransition();
    env.dispatchPageReveal({ viewTransition: suppressedReveal.transition });
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    // Re-enable motion, start transition, verify null transition clears stale inline name.
    env.setReducedMotion(false);
    const active = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: active.transition,
      activation: { entry: { url: "/reader.html?book=malaga" } },
    });
    expect(coverFor("malaga").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    env.dispatchPageReveal({ viewTransition: null });
    expect(coverFor("malaga").style.viewTransitionName).toBe("");

    // Dispose clears active name and detaches listeners.
    const beforeDispose = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: beforeDispose.transition,
      activation: { entry: { url: "/reader.html?book=celestia" } },
    });
    expect(coverFor("celestia").style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    controller.dispose();
    expect(coverFor("celestia").style.viewTransitionName).toBe("");

    const afterDispose = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: afterDispose.transition,
      activation: { entry: { url: "/reader.html?book=celestia" } },
    });
    expect(coverFor("celestia").style.viewTransitionName).toBe("");
  });
});

describe("attachReaderViewTransitions", () => {
  it("names canvas on pagereveal from library URLs and clears on resolve and reject", async () => {
    const env = createFakeWindow({ revealFromUrl: "/" });
    const canvas: ViewTransitionElementLike = { style: { viewTransitionName: "" } };
    const controller = attachReaderViewTransitions(canvas, env.win);

    const first = createDeferredTransition();
    env.dispatchPageReveal({ viewTransition: first.transition });
    expect(canvas.style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    first.resolve();
    await flushMicrotasks();
    expect(canvas.style.viewTransitionName).toBe("");

    env.setRevealFromUrl("https://hongy20.github.io/dropp/index.html");
    const second = createDeferredTransition();
    env.dispatchPageReveal({ viewTransition: second.transition });
    expect(canvas.style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    second.reject(new Error("aborted"));
    await flushMicrotasks();
    expect(canvas.style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("names canvas on pageswap back to library subpath and ignores settings.html or reader.html", async () => {
    const env = createFakeWindow();
    const canvas: ViewTransitionElementLike = { style: { viewTransitionName: "" } };
    const controller = attachReaderViewTransitions(canvas, env.win);

    const deferred = createDeferredTransition();
    env.dispatchPageSwap({
      viewTransition: deferred.transition,
      activation: { entry: { url: "https://hongy20.github.io/dropp/" } },
    });
    expect(canvas.style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    deferred.resolve();
    await flushMicrotasks();
    expect(canvas.style.viewTransitionName).toBe("");

    // Non-library targets/origins must not receive viewTransitionName.
    env.dispatchPageSwap({
      viewTransition: createDeferredTransition().transition,
      activation: { entry: { url: "/settings.html" } },
    });
    expect(canvas.style.viewTransitionName).toBe("");

    env.setRevealFromUrl("/reader.html?book=malaga");
    env.dispatchPageReveal({ viewTransition: createDeferredTransition().transition });
    expect(canvas.style.viewTransitionName).toBe("");

    controller.dispose();
  });

  it("respects prefers-reduced-motion: reduce and cleans up on dispose", () => {
    const env = createFakeWindow({ reducedMotion: true, revealFromUrl: "/" });
    const canvas: ViewTransitionElementLike = { style: { viewTransitionName: "" } };
    const controller = attachReaderViewTransitions(canvas, env.win);

    env.dispatchPageReveal({ viewTransition: createDeferredTransition().transition });
    expect(canvas.style.viewTransitionName).toBe("");

    env.dispatchPageSwap({
      viewTransition: createDeferredTransition().transition,
      activation: { entry: { url: "./" } },
    });
    expect(canvas.style.viewTransitionName).toBe("");

    env.setReducedMotion(false);
    env.dispatchPageSwap({
      viewTransition: createDeferredTransition().transition,
      activation: { entry: { url: "./" } },
    });
    expect(canvas.style.viewTransitionName).toBe(ACTIVE_BOOK_COVER_TRANSITION_NAME);

    controller.dispose();
    expect(canvas.style.viewTransitionName).toBe("");

    env.dispatchPageReveal({ viewTransition: createDeferredTransition().transition });
    expect(canvas.style.viewTransitionName).toBe("");
  });
});
