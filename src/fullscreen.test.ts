import { describe, expect, it, vi } from "vitest";
import {
  type FullscreenButtonLike,
  type FullscreenDocumentLike,
  type FullscreenKeyEventLike,
  type FullscreenWindowLike,
  createFullscreenController,
} from "./fullscreen";

function createFakeButton(): FullscreenButtonLike & {
  readonly attrs: Map<string, string>;
  click(): void;
} {
  const attrs = new Map<string, string>();
  const listeners = new Set<() => void>();
  return {
    hidden: false,
    dataset: {},
    attrs,
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
    click() {
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

function createFakeEnv(fullscreenEnabled = true, rejectRequest = false) {
  let fullscreenElement: Element | null = null;
  const fsListeners = new Set<() => void>();
  const keyListeners = new Set<(event: FullscreenKeyEventLike) => void>();

  const targetElement = {
    requestFullscreen: vi.fn(async () => {
      if (rejectRequest) {
        throw new Error("Denied");
      }
      fullscreenElement = {} as Element;
      for (const listener of fsListeners) {
        listener();
      }
    }),
  };

  const targetDocument: FullscreenDocumentLike = {
    fullscreenEnabled,
    get fullscreenElement() {
      return fullscreenElement;
    },
    documentElement: targetElement,
    exitFullscreen: vi.fn(async () => {
      fullscreenElement = null;
      for (const listener of fsListeners) {
        listener();
      }
    }),
    addEventListener(_type, listener) {
      fsListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      fsListeners.delete(listener);
    },
  };

  const targetWindow: FullscreenWindowLike = {
    addEventListener(_type, listener) {
      keyListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      keyListeners.delete(listener);
    },
  };

  return {
    targetDocument,
    targetWindow,
    targetElement,
    dispatchKey(partial: Partial<FullscreenKeyEventLike> & { key: string }) {
      const evt: FullscreenKeyEventLike = {
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        defaultPrevented: false,
        target: null,
        ...partial,
      };
      for (const listener of keyListeners) {
        listener(evt);
      }
    },
    setExternalFullscreen(active: boolean) {
      fullscreenElement = active ? ({} as Element) : null;
      for (const listener of fsListeners) {
        listener();
      }
    },
  };
}

describe("createFullscreenController", () => {
  it("hides the button when fullscreenEnabled is false", () => {
    const button = createFakeButton();
    const env = createFakeEnv(false);
    const controller = createFullscreenController({
      button,
      targetDocument: env.targetDocument,
      targetWindow: env.targetWindow,
    });

    expect(controller.isSupported).toBe(false);
    expect(controller.isFullscreen()).toBe(false);
    expect(button.hidden).toBe(true);
    expect(button.attrs.get("aria-pressed")).toBe("false");
  });

  it("toggles fullscreen via button click, syncs ARIA attributes, and respects fullscreenchange", async () => {
    const button = createFakeButton();
    const env = createFakeEnv(true);
    const controller = createFullscreenController({
      button,
      targetDocument: env.targetDocument,
      targetWindow: env.targetWindow,
    });

    expect(controller.isSupported).toBe(true);
    expect(button.hidden).toBe(false);
    expect(button.attrs.get("aria-label")).toBe("Enter fullscreen");
    expect(button.attrs.get("aria-pressed")).toBe("false");
    expect(button.dataset.fullscreen).toBe("false");

    await controller.toggle();
    expect(controller.isFullscreen()).toBe(true);
    expect(button.attrs.get("aria-label")).toBe("Exit fullscreen");
    expect(button.attrs.get("aria-pressed")).toBe("true");
    expect(button.dataset.fullscreen).toBe("true");

    // External exit (e.g. Escape key in browser)
    env.setExternalFullscreen(false);
    expect(controller.isFullscreen()).toBe(false);
    expect(button.attrs.get("aria-label")).toBe("Enter fullscreen");
    expect(button.attrs.get("aria-pressed")).toBe("false");

    // Button click enters fullscreen
    button.click();
    await Promise.resolve();
    expect(env.targetElement.requestFullscreen).toHaveBeenCalledTimes(2);
    expect(controller.isFullscreen()).toBe(true);
    controller.dispose();
  });

  it("toggles on unmodified 'f' key outside editable inputs and ignores modifier/input events", async () => {
    const button = createFakeButton();
    const env = createFakeEnv(true);
    const controller = createFullscreenController({
      button,
      targetDocument: env.targetDocument,
      targetWindow: env.targetWindow,
    });

    env.dispatchKey({ key: "f", ctrlKey: true });
    env.dispatchKey({ key: "f", metaKey: true });
    env.dispatchKey({ key: "f", altKey: true });
    env.dispatchKey({ key: "f", target: { tagName: "INPUT" } as unknown as EventTarget });
    env.dispatchKey({
      key: "f",
      target: { tagName: "DIV", isContentEditable: true } as unknown as EventTarget,
    });
    expect(env.targetElement.requestFullscreen).not.toHaveBeenCalled();

    env.dispatchKey({ key: "f" });
    await Promise.resolve();
    expect(env.targetElement.requestFullscreen).toHaveBeenCalledTimes(1);

    controller.dispose();
    env.dispatchKey({ key: "F" });
    await Promise.resolve();
    expect(env.targetDocument.exitFullscreen).not.toHaveBeenCalled();
  });

  it("catches rejected fullscreen promises without throwing", async () => {
    const button = createFakeButton();
    const env = createFakeEnv(true, true);
    const controller = createFullscreenController({
      button,
      targetDocument: env.targetDocument,
      targetWindow: env.targetWindow,
    });

    await expect(controller.toggle()).resolves.toBe(false);
    expect(controller.isFullscreen()).toBe(false);
    controller.dispose();
  });
});
