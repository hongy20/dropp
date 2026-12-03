import { describe, expect, it } from "vitest";
import { CHROME_IDLE_CLASS, CHROME_IDLE_MS, createChromeIdleController } from "./chromeIdle";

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

describe("createChromeIdleController", () => {
  it("fades out after 2500 ms, wakes on reveal, holds while hovered/focused, and cleans up on dispose", () => {
    const clock = createFakeClock();
    const classes = new Set<string>();
    const element = {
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

    const controller = createChromeIdleController({
      element,
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    });

    expect(classes.has(CHROME_IDLE_CLASS)).toBe(false);
    clock.stepBy(CHROME_IDLE_MS - 100);
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(false);

    clock.stepBy(100);
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(true);

    // Interaction wakes chrome and resets timer
    controller.reveal();
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(false);

    // Holding prevents hiding across arbitrary idle intervals
    controller.setHeld(true);
    expect(controller.isHeld()).toBe(true);
    clock.stepBy(CHROME_IDLE_MS * 3);
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(false);

    // Releasing resumes countdown
    controller.setHeld(false);
    expect(controller.isHeld()).toBe(false);
    clock.stepBy(CHROME_IDLE_MS - 50);
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(false);
    clock.stepBy(50);
    expect(classes.has(CHROME_IDLE_CLASS)).toBe(true);

    controller.dispose();
    expect(clock.activeCount()).toBe(0);
    controller.reveal();
    expect(clock.activeCount()).toBe(0);
  });
});
