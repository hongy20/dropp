import { describe, expect, it, vi } from "vitest";
import {
  type SpotlightCardLike,
  type SpotlightClickEventLike,
  type SpotlightDocumentLike,
  type SpotlightKeyEventLike,
  type SpotlightPointerEventLike,
  type SpotlightRootLike,
  type SpotlightTargetLike,
  type SpotlightWindowLike,
  attachTouchSpotlight,
} from "./shelfSpotlight";

interface FakeCard extends SpotlightCardLike, SpotlightTargetLike {
  readonly child: SpotlightTargetLike;
}

function createFakeCard(inRoot = true): FakeCard {
  const card: FakeCard = {
    dataset: {},
    closest(selector: string) {
      return selector === ".book-card" ? card : null;
    },
    child: {
      closest(selector: string) {
        return selector === ".book-card" ? card : null;
      },
    },
  };
  void inRoot;
  return card;
}

function createFakeEnv() {
  const cardsInRoot = new Set<SpotlightCardLike>();
  const rootClickListeners = new Set<(event: SpotlightClickEventLike) => void>();
  const docClickListeners = new Set<(event: SpotlightClickEventLike) => void>();
  const pointerDownListeners = new Set<(event: SpotlightPointerEventLike) => void>();
  const pointerMoveListeners = new Set<(event: SpotlightPointerEventLike) => void>();
  const keyDownListeners = new Set<(event: SpotlightKeyEventLike) => void>();
  const pageShowListeners = new Set<() => void>();

  const root: SpotlightRootLike = {
    contains(node) {
      return cardsInRoot.has(node as SpotlightCardLike);
    },
    addEventListener(_type, listener) {
      rootClickListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      rootClickListeners.delete(listener);
    },
  };

  const doc: SpotlightDocumentLike = {
    addEventListener(type: string, listener: (...args: never[]) => void) {
      if (type === "click") {
        docClickListeners.add(listener as (event: SpotlightClickEventLike) => void);
      } else if (type === "pointerdown") {
        pointerDownListeners.add(listener as (event: SpotlightPointerEventLike) => void);
      } else if (type === "pointermove") {
        pointerMoveListeners.add(listener as (event: SpotlightPointerEventLike) => void);
      } else if (type === "keydown") {
        keyDownListeners.add(listener as (event: SpotlightKeyEventLike) => void);
      }
    },
    removeEventListener(type: string, listener: (...args: never[]) => void) {
      if (type === "click") {
        docClickListeners.delete(listener as (event: SpotlightClickEventLike) => void);
      } else if (type === "pointerdown") {
        pointerDownListeners.delete(listener as (event: SpotlightPointerEventLike) => void);
      } else if (type === "pointermove") {
        pointerMoveListeners.delete(listener as (event: SpotlightPointerEventLike) => void);
      } else if (type === "keydown") {
        keyDownListeners.delete(listener as (event: SpotlightKeyEventLike) => void);
      }
    },
  };

  const win: SpotlightWindowLike = {
    addEventListener(_type, listener) {
      pageShowListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      pageShowListeners.delete(listener);
    },
  };

  function dispatchClick(
    target: unknown,
    options: { pointerType?: string; detail?: number; insideRoot?: boolean } = {},
  ) {
    const preventDefault = vi.fn();
    const event: SpotlightClickEventLike = {
      target,
      pointerType: options.pointerType,
      detail: options.detail,
      preventDefault,
    };
    if (options.insideRoot ?? true) {
      for (const listener of rootClickListeners) {
        listener(event);
      }
    }
    for (const listener of docClickListeners) {
      listener(event);
    }
    return { preventDefault };
  }

  function dispatchPointerDown(pointerType?: string) {
    for (const listener of pointerDownListeners) {
      listener({ pointerType });
    }
  }

  function dispatchPointerMove(pointerType?: string) {
    for (const listener of pointerMoveListeners) {
      listener({ pointerType });
    }
  }

  function dispatchKeyDown(key: string) {
    for (const listener of keyDownListeners) {
      listener({ key });
    }
  }

  function dispatchPageShow() {
    for (const listener of pageShowListeners) {
      listener();
    }
  }

  return {
    root,
    doc,
    win,
    addCard(card: SpotlightCardLike) {
      cardsInRoot.add(card);
    },
    dispatchClick,
    dispatchPointerDown,
    dispatchPointerMove,
    dispatchKeyDown,
    dispatchPageShow,
  };
}

describe("attachTouchSpotlight", () => {
  it("activates spotlight on first touch tap and allows navigation on second touch tap", () => {
    const env = createFakeEnv();
    const card = createFakeCard();
    env.addCard(card);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    // First tap on nested cover element illuminates card and prevents navigation.
    const first = env.dispatchClick(card.child, { pointerType: "touch", detail: 1 });
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(card.dataset.spotlight).toBe("true");
    expect(controller.getActiveCard()).toBe(card);

    // Second tap on active card lets native anchor navigation proceed.
    const second = env.dispatchClick(card.child, { pointerType: "touch", detail: 1 });
    expect(second.preventDefault).not.toHaveBeenCalled();
    expect(card.dataset.spotlight).toBe("true");
    controller.dispose();
  });

  it("moves spotlight between books on touch tap without navigating", () => {
    const env = createFakeEnv();
    const cardA = createFakeCard();
    const cardB = createFakeCard();
    env.addCard(cardA);
    env.addCard(cardB);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    const tapA = env.dispatchClick(cardA, { pointerType: "touch" });
    expect(tapA.preventDefault).toHaveBeenCalledTimes(1);
    expect(cardA.dataset.spotlight).toBe("true");

    const tapB = env.dispatchClick(cardB, { pointerType: "touch" });
    expect(tapB.preventDefault).toHaveBeenCalledTimes(1);
    expect(cardA.dataset.spotlight).toBeUndefined();
    expect(cardB.dataset.spotlight).toBe("true");
    expect(controller.getActiveCard()).toBe(cardB);
    controller.dispose();
  });

  it("supports legacy MouseEvent click fallback via passive pointerdown tracking", () => {
    const env = createFakeEnv();
    const card = createFakeCard();
    env.addCard(card);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    env.dispatchPointerDown("touch");
    const first = env.dispatchClick(card, { detail: 1 });
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(card.dataset.spotlight).toBe("true");

    // Keyboard activation (detail: 0) never falls back to stale touch state.
    env.dispatchKeyDown("Enter");
    const keyClick = env.dispatchClick(card, { detail: 0 });
    expect(keyClick.preventDefault).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("dismisses spotlight on outside click and Escape key", () => {
    const env = createFakeEnv();
    const card = createFakeCard();
    env.addCard(card);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    env.dispatchClick(card, { pointerType: "touch" });
    expect(card.dataset.spotlight).toBe("true");

    // Click on cabinet/header outside any card dismisses spotlight.
    const outsideTarget: SpotlightTargetLike = {
      closest: () => null,
    };
    const outside = env.dispatchClick(outsideTarget, {
      pointerType: "touch",
      insideRoot: false,
    });
    expect(outside.preventDefault).not.toHaveBeenCalled();
    expect(card.dataset.spotlight).toBeUndefined();
    expect(controller.getActiveCard()).toBeNull();

    // Re-activate then dismiss with Escape.
    env.dispatchClick(card, { pointerType: "touch" });
    expect(card.dataset.spotlight).toBe("true");
    env.dispatchKeyDown("Escape");
    expect(card.dataset.spotlight).toBeUndefined();
    expect(controller.getActiveCard()).toBeNull();
    controller.dispose();
  });

  it("passes through mouse clicks and keyboard clicks directly on first activation", () => {
    const env = createFakeEnv();
    const card = createFakeCard();
    env.addCard(card);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    const mouseClick = env.dispatchClick(card, { pointerType: "mouse", detail: 1 });
    expect(mouseClick.preventDefault).not.toHaveBeenCalled();
    expect(card.dataset.spotlight).toBeUndefined();

    const keyboardClick = env.dispatchClick(card, { pointerType: "", detail: 0 });
    expect(keyboardClick.preventDefault).not.toHaveBeenCalled();
    expect(card.dataset.spotlight).toBeUndefined();
    controller.dispose();
  });

  it("clears lingering spotlight on mouse pointermove and pageshow, and detaches on dispose", () => {
    const env = createFakeEnv();
    const card = createFakeCard();
    env.addCard(card);
    const controller = attachTouchSpotlight(env.root, env.doc, env.win);

    env.dispatchClick(card, { pointerType: "touch" });
    expect(card.dataset.spotlight).toBe("true");
    env.dispatchPointerMove("mouse");
    expect(card.dataset.spotlight).toBeUndefined();

    env.dispatchClick(card, { pointerType: "touch" });
    expect(card.dataset.spotlight).toBe("true");
    env.dispatchPageShow();
    expect(card.dataset.spotlight).toBeUndefined();

    env.dispatchClick(card, { pointerType: "touch" });
    expect(card.dataset.spotlight).toBe("true");
    controller.dispose();
    expect(card.dataset.spotlight).toBeUndefined();
    expect(controller.getActiveCard()).toBeNull();

    // Listeners no longer intercept after dispose.
    const afterDispose = env.dispatchClick(card, { pointerType: "touch" });
    expect(afterDispose.preventDefault).not.toHaveBeenCalled();
    expect(card.dataset.spotlight).toBeUndefined();
  });
});
