import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MOTION_LIGHTING_PRESET,
  DEFAULT_STATIC_LIGHT_POS,
  type DeviceOrientationEventLike,
  LIGHT_POS_BOUNDS,
  type LightVec3,
  MOTION_LIGHTING_PRESETS,
  type MotionDocumentLike,
  type MotionWindowLike,
  createMotionLightFilterState,
  createMotionLightingController,
  euclideanDistance3,
  hasValidOrientationReading,
  motionToLightPos,
  stepMotionLightFilter,
} from "./motionLighting";

function createMockEnvironment(options?: {
  requestPermission?: () => Promise<"granted" | "denied">;
  hidden?: boolean;
}) {
  const orientationListeners = new Set<(event: DeviceOrientationEventLike) => void>();
  const visibilityListeners = new Set<() => void>();

  const targetWindow: MotionWindowLike = {
    DeviceOrientationEvent: options?.requestPermission
      ? { requestPermission: options.requestPermission }
      : {},
    addEventListener(_type, listener) {
      orientationListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      orientationListeners.delete(listener);
    },
  };

  const targetDocument = {
    hidden: options?.hidden ?? false,
    addEventListener(_type: "visibilitychange", listener: () => void) {
      visibilityListeners.add(listener);
    },
    removeEventListener(_type: "visibilitychange", listener: () => void) {
      visibilityListeners.delete(listener);
    },
  } satisfies MotionDocumentLike;

  const emitOrientation = (event: DeviceOrientationEventLike): void => {
    for (const listener of orientationListeners) {
      listener(event);
    }
  };

  const setHidden = (hidden: boolean): void => {
    targetDocument.hidden = hidden;
    for (const listener of visibilityListeners) {
      listener();
    }
  };

  return {
    targetWindow,
    targetDocument,
    orientationListeners,
    visibilityListeners,
    emitOrientation,
    setHidden,
  };
}

describe("motionToLightPos", () => {
  it("returns base light position at neutral (0, 0) tilt", () => {
    expect(motionToLightPos({ beta: 0, gamma: 0 })).toEqual(DEFAULT_STATIC_LIGHT_POS);
    const customBase: LightVec3 = [0.25, 0.75, 2.8];
    expect(motionToLightPos({ beta: 0, gamma: 0 }, customBase)).toEqual(customBase);
  });

  it("shifts light in expected directions across beta and gamma axes", () => {
    const neutral = motionToLightPos({ beta: 0, gamma: 0 });
    const tiltRight = motionToLightPos({ beta: 0, gamma: 30 });
    const tiltLeft = motionToLightPos({ beta: 0, gamma: -30 });
    const tiltUp = motionToLightPos({ beta: 45, gamma: 0 });
    const tiltDown = motionToLightPos({ beta: -45, gamma: 0 });

    expect(tiltRight[0]).toBeLessThan(neutral[0]);
    expect(tiltLeft[0]).toBeGreaterThan(neutral[0]);
    expect(tiltUp[1]).toBeGreaterThan(neutral[1]);
    expect(tiltDown[1]).toBeLessThan(neutral[1]);
    expect(tiltRight[2]).toBeLessThan(neutral[2]);
    expect(tiltRight[2]).toBeGreaterThan(0);
  });

  it("clamps extreme and non-finite inputs within finite bounds and positive z", () => {
    const cases = [
      { beta: 180, gamma: 180 },
      { beta: -180, gamma: -180 },
      { beta: 9999, gamma: -9999 },
      { beta: null, gamma: null },
      { beta: Number.NaN, gamma: Number.POSITIVE_INFINITY },
    ];

    for (const reading of cases) {
      const [x, y, z] = motionToLightPos(reading);
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(Number.isFinite(z)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(LIGHT_POS_BOUNDS.minX);
      expect(x).toBeLessThanOrEqual(LIGHT_POS_BOUNDS.maxX);
      expect(y).toBeGreaterThanOrEqual(LIGHT_POS_BOUNDS.minY);
      expect(y).toBeLessThanOrEqual(LIGHT_POS_BOUNDS.maxY);
      expect(z).toBeGreaterThanOrEqual(LIGHT_POS_BOUNDS.minZ);
      expect(z).toBeLessThanOrEqual(LIGHT_POS_BOUNDS.maxZ);
      expect(z).toBeGreaterThan(0);
    }

    expect(motionToLightPos({ beta: 180, gamma: 180 })).toEqual(
      motionToLightPos({ beta: 90, gamma: 60 }),
    );
    expect(motionToLightPos({ beta: -180, gamma: -180 })).toEqual(
      motionToLightPos({ beta: -90, gamma: -60 }),
    );
  });

  it("identifies valid vs empty orientation readings", () => {
    expect(hasValidOrientationReading({ beta: null, gamma: null })).toBe(false);
    expect(hasValidOrientationReading({ beta: Number.NaN, gamma: Number.POSITIVE_INFINITY })).toBe(
      false,
    );
    expect(hasValidOrientationReading({ beta: 10, gamma: null })).toBe(true);
    expect(hasValidOrientationReading({ beta: null, gamma: -12 })).toBe(true);
    expect(hasValidOrientationReading({ beta: 0, gamma: 0 })).toBe(true);
  });
});

describe("stepMotionLightFilter & presets", () => {
  it("defines balanced, snappy, and gentle presets with balanced as default", () => {
    expect(DEFAULT_MOTION_LIGHTING_PRESET).toBe("balanced");
    expect(MOTION_LIGHTING_PRESETS.balanced).toEqual({ alpha: 0.15, epsilon: 0.015 });
    expect(MOTION_LIGHTING_PRESETS.snappy.alpha).toBeGreaterThan(
      MOTION_LIGHTING_PRESETS.balanced.alpha,
    );
    expect(MOTION_LIGHTING_PRESETS.gentle.alpha).toBeLessThan(
      MOTION_LIGHTING_PRESETS.balanced.alpha,
    );
    expect(MOTION_LIGHTING_PRESETS.snappy.epsilon).toBeLessThan(
      MOTION_LIGHTING_PRESETS.balanced.epsilon,
    );
    expect(MOTION_LIGHTING_PRESETS.gentle.epsilon).toBeGreaterThan(
      MOTION_LIGHTING_PRESETS.balanced.epsilon,
    );
  });

  it("smooths faster in snappy than balanced and gentle presets", () => {
    const target: LightVec3 = [1.0, 2.0, 2.5];
    const start = createMotionLightFilterState(DEFAULT_STATIC_LIGHT_POS);

    const snappy = stepMotionLightFilter(start, target, MOTION_LIGHTING_PRESETS.snappy);
    const balanced = stepMotionLightFilter(start, target, MOTION_LIGHTING_PRESETS.balanced);
    const gentle = stepMotionLightFilter(start, target, MOTION_LIGHTING_PRESETS.gentle);

    expect(snappy.changed).toBe(true);
    expect(balanced.changed).toBe(true);
    expect(gentle.changed).toBe(true);

    const snappyDist = euclideanDistance3(snappy.lightPos, target);
    const balancedDist = euclideanDistance3(balanced.lightPos, target);
    const gentleDist = euclideanDistance3(gentle.lightPos, target);
    expect(snappyDist).toBeLessThan(balancedDist);
    expect(balancedDist).toBeLessThan(gentleDist);
  });

  it("suppresses updates within the Euclidean deadband", () => {
    for (const preset of Object.values(MOTION_LIGHTING_PRESETS)) {
      const state = createMotionLightFilterState(DEFAULT_STATIC_LIGHT_POS);
      const jitterTarget: LightVec3 = [
        DEFAULT_STATIC_LIGHT_POS[0] + preset.epsilon * 0.2,
        DEFAULT_STATIC_LIGHT_POS[1] - preset.epsilon * 0.2,
        DEFAULT_STATIC_LIGHT_POS[2],
      ];

      const step = stepMotionLightFilter(state, jitterTarget, preset);
      expect(step.changed).toBe(false);
      expect(step.lightPos).toEqual(DEFAULT_STATIC_LIGHT_POS);
      expect(step.state.committed).toEqual(DEFAULT_STATIC_LIGHT_POS);
    }
  });
});

describe("createMotionLightingController", () => {
  it("falls back silently when DeviceOrientationEvent is unsupported", async () => {
    const onLightPos = vi.fn();
    const controller = createMotionLightingController({
      onLightPos,
      targetWindow: null,
      targetDocument: null,
      orientationEventCtor: null,
    });

    expect(controller.isSupported).toBe(false);
    expect(await controller.enable()).toBe(false);
    expect(controller.isEnabled()).toBe(false);
    expect(onLightPos).not.toHaveBeenCalled();
  });

  it("invokes requestPermission() and enables only when granted", async () => {
    const requestDenied = vi.fn(async () => "denied" as const);
    const envDenied = createMockEnvironment({ requestPermission: requestDenied });
    const onDenied = vi.fn();
    const deniedController = createMotionLightingController({
      onLightPos: onDenied,
      targetWindow: envDenied.targetWindow,
      targetDocument: envDenied.targetDocument,
      orientationEventCtor: envDenied.targetWindow.DeviceOrientationEvent,
    });

    expect(await deniedController.enable()).toBe(false);
    expect(requestDenied).toHaveBeenCalledTimes(1);
    expect(deniedController.isEnabled()).toBe(false);
    expect(envDenied.orientationListeners.size).toBe(0);

    const requestThrows = vi.fn(async () => {
      throw new Error("Permission dismissed");
    });
    const envThrows = createMockEnvironment({ requestPermission: requestThrows });
    const throwingController = createMotionLightingController({
      onLightPos: vi.fn(),
      targetWindow: envThrows.targetWindow,
      targetDocument: envThrows.targetDocument,
      orientationEventCtor: envThrows.targetWindow.DeviceOrientationEvent,
    });
    expect(await throwingController.enable()).toBe(false);

    const requestGranted = vi.fn(async () => "granted" as const);
    const envGranted = createMockEnvironment({ requestPermission: requestGranted });
    const onGranted = vi.fn();
    const grantedController = createMotionLightingController({
      onLightPos: onGranted,
      targetWindow: envGranted.targetWindow,
      targetDocument: envGranted.targetDocument,
      orientationEventCtor: envGranted.targetWindow.DeviceOrientationEvent,
    });

    expect(await grantedController.enable()).toBe(true);
    expect(grantedController.isEnabled()).toBe(true);
    expect(envGranted.orientationListeners.size).toBe(1);
  });

  it("ignores desktop null readings and stationary micro-jitter without redrawing", async () => {
    const env = createMockEnvironment();
    const onLightPos = vi.fn();
    const controller = createMotionLightingController({
      onLightPos,
      targetWindow: env.targetWindow,
      targetDocument: env.targetDocument,
      orientationEventCtor: env.targetWindow.DeviceOrientationEvent,
    });

    await controller.enable();

    env.emitOrientation({ beta: null, gamma: null });
    expect(onLightPos).not.toHaveBeenCalled();

    // Small stationary jitter near neutral tilt stays inside deadband.
    env.emitOrientation({ beta: 0.1, gamma: -0.1 });
    env.emitOrientation({ beta: -0.05, gamma: 0.08 });
    expect(onLightPos).not.toHaveBeenCalled();

    // Significant tilt updates u_lightPos cleanly.
    env.emitOrientation({ beta: 25, gamma: 20 });
    expect(onLightPos).toHaveBeenCalledTimes(1);
    const [updatedPos] = onLightPos.mock.calls[0] as [LightVec3];
    expect(updatedPos[2]).toBeGreaterThan(0);

    // Let smoothing converge to the stationary tilted position, then verify jitter causes 0 calls.
    for (let i = 0; i < 60; i += 1) {
      env.emitOrientation({ beta: 25, gamma: 20 });
    }
    const settledCallCount = onLightPos.mock.calls.length;
    env.emitOrientation({ beta: 25.05, gamma: 19.95 });
    env.emitOrientation({ beta: 24.96, gamma: 20.04 });
    expect(onLightPos.mock.calls.length).toBe(settledCallCount);
  });

  it("pauses orientation listener while document.hidden is true and restores default on disable", async () => {
    const env = createMockEnvironment();
    const onLightPos = vi.fn();
    const controller = createMotionLightingController({
      onLightPos,
      targetWindow: env.targetWindow,
      targetDocument: env.targetDocument,
      orientationEventCtor: env.targetWindow.DeviceOrientationEvent,
    });

    await controller.enable();
    expect(env.orientationListeners.size).toBe(1);

    env.setHidden(true);
    expect(env.orientationListeners.size).toBe(0);
    env.emitOrientation({ beta: 40, gamma: -30 });
    expect(onLightPos).not.toHaveBeenCalled();

    env.setHidden(false);
    expect(env.orientationListeners.size).toBe(1);
    env.emitOrientation({ beta: 40, gamma: -30 });
    expect(onLightPos).toHaveBeenCalledTimes(1);

    controller.disable();
    expect(controller.isEnabled()).toBe(false);
    expect(env.orientationListeners.size).toBe(0);
    expect(env.visibilityListeners.size).toBe(0);
    expect(onLightPos).toHaveBeenLastCalledWith(DEFAULT_STATIC_LIGHT_POS);
  });
});
