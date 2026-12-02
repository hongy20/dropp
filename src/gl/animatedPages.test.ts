import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ANIMATED_FRAME_MS,
  MAX_ANIMATED_FRAME_MS,
  MIN_ANIMATED_FRAME_MS,
  createAnimatedPageRefresher,
  isAnimatedPageElement,
  readAnimatedPageFrameMs,
} from "./animatedPages";

interface FakeTimerEntry {
  readonly id: number;
  readonly callback: () => void;
  readonly fireAt: number;
  active: boolean;
}

function createFakeElement(options?: {
  animated?: boolean;
  frameMs?: string;
  childAnimated?: boolean;
  childFrameMs?: string;
}): HTMLElement {
  const child = options?.childAnimated
    ? ({
        getAttribute: (name: string) => {
          if (name === "data-animated") return "true";
          if (name === "data-frame-ms") return options.childFrameMs ?? null;
          return null;
        },
        querySelector: () => null,
      } as unknown as Element)
    : null;

  return {
    getAttribute: (name: string) => {
      if (name === "data-animated") return options?.animated ? "true" : null;
      if (name === "data-frame-ms") return options?.frameMs ?? null;
      return null;
    },
    querySelector: (selector: string) => (selector === '[data-animated="true"]' ? child : null),
  } as unknown as HTMLElement;
}

function createFakeClock() {
  let timeMs = 0;
  let nextId = 1;
  const timers: FakeTimerEntry[] = [];

  return {
    now: () => timeMs,
    setTimeoutFn: (callback: () => void, delayMs: number) => {
      const entry: FakeTimerEntry = {
        id: nextId++,
        callback,
        fireAt: timeMs + delayMs,
        active: true,
      };
      timers.push(entry);
      return entry.id;
    },
    clearTimeoutFn: (id: number) => {
      const match = timers.find((t) => t.id === id);
      if (match) {
        match.active = false;
      }
    },
    activeTimerCount: () => timers.filter((t) => t.active).length,
    stepBy(ms: number) {
      timeMs += ms;
      while (true) {
        const ready = timers.filter((t) => t.active && t.fireAt <= timeMs);
        if (ready.length === 0) {
          break;
        }
        ready.sort((a, b) => a.fireAt - b.fireAt);
        const next = ready[0];
        next.active = false;
        next.callback();
      }
    },
  };
}

describe("isAnimatedPageElement & readAnimatedPageFrameMs", () => {
  it("detects animated attributes on page or child SVG and clamps frame interval", () => {
    const staticEl = createFakeElement();
    const directEl = createFakeElement({ animated: true, frameMs: "80" });
    const childEl = createFakeElement({ childAnimated: true, childFrameMs: "10" });
    const slowChildEl = createFakeElement({ childAnimated: true, childFrameMs: "1200" });

    expect(isAnimatedPageElement(staticEl)).toBe(false);
    expect(isAnimatedPageElement(directEl)).toBe(true);
    expect(isAnimatedPageElement(childEl)).toBe(true);

    expect(readAnimatedPageFrameMs(staticEl)).toBe(DEFAULT_ANIMATED_FRAME_MS);
    expect(readAnimatedPageFrameMs(directEl)).toBe(80);
    expect(readAnimatedPageFrameMs(childEl)).toBe(MIN_ANIMATED_FRAME_MS);
    expect(readAnimatedPageFrameMs(slowChildEl)).toBe(MAX_ANIMATED_FRAME_MS);
  });
});

describe("createAnimatedPageRefresher", () => {
  it("stays completely idle when no animated pages are visible", () => {
    const clock = createFakeClock();
    const requestPaint = vi.fn();
    const refresher = createAnimatedPageRefresher({
      requestPaint,
      isDocumentVisible: () => true,
      now: clock.now,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    refresher.setVisibleAnimatedPages([]);
    expect(clock.activeTimerCount()).toBe(0);
    expect(requestPaint).not.toHaveBeenCalled();

    clock.stepBy(500);
    expect(requestPaint).not.toHaveBeenCalled();
    expect(refresher.onPaintEvent(undefined)).toEqual([]);
  });

  it("triggers fallback requestPaint and returns forced elements when native paint ticks do not arrive", () => {
    const clock = createFakeClock();
    const page1 = createFakeElement({ childAnimated: true, childFrameMs: "80" });
    const page2 = createFakeElement({ childAnimated: true, childFrameMs: "120" });
    const requestPaint = vi.fn();

    const refresher = createAnimatedPageRefresher({
      requestPaint,
      isDocumentVisible: () => true,
      now: clock.now,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    refresher.setVisibleAnimatedPages([page1, page1, page2]);
    expect(clock.activeTimerCount()).toBe(1);

    clock.stepBy(80);
    expect(requestPaint).toHaveBeenCalledTimes(1);

    // Simulate Chrome firing paint without changedElements containing page1/page2
    const forced = refresher.onPaintEvent(undefined);
    expect(forced).toEqual([page1, page2]);

    // Subsequent paint without a forced tick returns empty forced list
    expect(refresher.onPaintEvent(undefined)).toEqual([]);
  });

  it("suppresses fallback requestPaint when native paint events arrive for active animated pages", () => {
    const clock = createFakeClock();
    const page1 = createFakeElement({ childAnimated: true, childFrameMs: "80" });
    const requestPaint = vi.fn();

    const refresher = createAnimatedPageRefresher({
      requestPaint,
      isDocumentVisible: () => true,
      now: clock.now,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    refresher.setVisibleAnimatedPages([page1]);
    clock.stepBy(40);
    // Native paint arrives from browser
    expect(refresher.onPaintEvent([page1])).toEqual([]);

    clock.stepBy(40);
    expect(requestPaint).not.toHaveBeenCalled();
  });

  it("pauses on hidden visibility and cleans up on dispose", () => {
    const clock = createFakeClock();
    const page1 = createFakeElement({ childAnimated: true, childFrameMs: "80" });
    const requestPaint = vi.fn();
    let visible = true;

    const refresher = createAnimatedPageRefresher({
      requestPaint,
      isDocumentVisible: () => visible,
      now: clock.now,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    refresher.setVisibleAnimatedPages([page1]);
    expect(clock.activeTimerCount()).toBe(1);

    visible = false;
    refresher.onVisibilityChange();
    expect(clock.activeTimerCount()).toBe(0);

    clock.stepBy(200);
    expect(requestPaint).not.toHaveBeenCalled();

    visible = true;
    refresher.onVisibilityChange();
    expect(clock.activeTimerCount()).toBe(1);

    refresher.dispose();
    expect(clock.activeTimerCount()).toBe(0);
    clock.stepBy(200);
    expect(requestPaint).not.toHaveBeenCalled();
  });
});
