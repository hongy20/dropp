import { describe, expect, it } from "vitest";
import {
  PAGE_INDICATOR_BOOKMARKED_CLASS,
  PAGE_INDICATOR_IDLE_CLASS,
  PAGE_INDICATOR_IDLE_MS,
  createPageIndicatorController,
  formatPageIndicator,
} from "./pageIndicator";

function createFakeClock() {
  let timeMs = 0;
  let nextId = 1;
  const timers: Array<{
    readonly id: number;
    readonly callback: () => void;
    readonly fireAt: number;
    active: boolean;
  }> = [];

  return {
    setTimeoutFn: (callback: () => void, delayMs: number) => {
      const entry = { id: nextId++, callback, fireAt: timeMs + delayMs, active: true };
      timers.push(entry);
      return entry.id;
    },
    clearTimeoutFn: (id: number) => {
      const match = timers.find((t) => t.id === id);
      if (match) {
        match.active = false;
      }
    },
    activeCount: () => timers.filter((t) => t.active).length,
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

describe("formatPageIndicator", () => {
  it("formats single pages, landscape spreads, and deduplicates/sorts inputs", () => {
    expect(formatPageIndicator([1], 18)).toBe("Page 1 / 18");
    expect(formatPageIndicator([2, 3], 18)).toBe("Pages 2–3 / 18");
    expect(formatPageIndicator([5, 4, 4], 18)).toBe("Pages 4–5 / 18");
    expect(formatPageIndicator([4], 4)).toBe("Page 4 / 4");
    expect(formatPageIndicator([], 4)).toBe("");
    expect(formatPageIndicator([0, 99], 4)).toBe("");
    expect(formatPageIndicator([1], 0)).toBe("");
  });
});

describe("createPageIndicatorController", () => {
  it("updates label, fades out after 2500 ms idle, wakes on reveal, and cleans up on dispose", () => {
    const clock = createFakeClock();
    const classes = new Set<string>();
    const element = {
      textContent: null as string | null,
      classList: {
        toggle(token: string, force?: boolean) {
          if (force === undefined) {
            if (classes.has(token)) classes.delete(token);
            else classes.add(token);
          } else if (force) {
            classes.add(token);
          } else {
            classes.delete(token);
          }
        },
      },
    };

    const controller = createPageIndicatorController({
      element,
      totalPages: 4,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    controller.updatePages([2, 3]);
    expect(element.textContent).toBe("Pages 2–3 / 4");
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);

    clock.stepBy(PAGE_INDICATOR_IDLE_MS - 100);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);

    // Interaction wakes / resets timer
    controller.reveal();
    clock.stepBy(PAGE_INDICATOR_IDLE_MS - 100);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);

    clock.stepBy(100);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(true);

    // Page update wakes indicator again
    controller.updatePages([4]);
    expect(element.textContent).toBe("Page 4 / 4");
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);

    controller.dispose();
    expect(clock.activeCount()).toBe(0);
    clock.stepBy(5000);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);
  });

  it("supports bookmarked state, separate label/live targets, and pausing idle auto-fade while popover is open", () => {
    const clock = createFakeClock();
    const classes = new Set<string>();
    const element = {
      textContent: null as string | null,
      classList: {
        toggle(token: string, force?: boolean) {
          if (force === undefined) {
            if (classes.has(token)) classes.delete(token);
            else classes.add(token);
          } else if (force) {
            classes.add(token);
          } else {
            classes.delete(token);
          }
        },
      },
    };
    const labelElement = { textContent: null as string | null };
    const liveElement = { textContent: null as string | null };

    const controller = createPageIndicatorController({
      element,
      labelElement,
      liveElement,
      totalPages: 18,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    controller.updatePages([5]);
    expect(labelElement.textContent).toBe("Page 5 / 18");
    expect(liveElement.textContent).toBe("Page 5 / 18");
    expect(element.textContent).toBeNull();

    controller.setBookmarked(true);
    expect(classes.has(PAGE_INDICATOR_BOOKMARKED_CLASS)).toBe(true);
    controller.setBookmarked(false);
    expect(classes.has(PAGE_INDICATOR_BOOKMARKED_CLASS)).toBe(false);

    controller.setPaused(true);
    clock.stepBy(PAGE_INDICATOR_IDLE_MS * 3);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);

    controller.setPaused(false);
    clock.stepBy(PAGE_INDICATOR_IDLE_MS - 10);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(false);
    clock.stepBy(10);
    expect(classes.has(PAGE_INDICATOR_IDLE_CLASS)).toBe(true);

    controller.dispose();
  });
});
