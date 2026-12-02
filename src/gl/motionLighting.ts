export type LightVec3 = readonly [number, number, number];

export interface OrientationReading {
  readonly beta: number | null;
  readonly gamma: number | null;
}

export interface MotionLightingPreset {
  readonly alpha: number;
  readonly epsilon: number;
}

export type MotionLightingPresetName = "balanced" | "snappy" | "gentle";

export const MOTION_LIGHTING_PRESETS: Record<MotionLightingPresetName, MotionLightingPreset> = {
  balanced: { alpha: 0.15, epsilon: 0.015 },
  snappy: { alpha: 0.25, epsilon: 0.008 },
  gentle: { alpha: 0.08, epsilon: 0.03 },
};

export const DEFAULT_MOTION_LIGHTING_PRESET: MotionLightingPresetName = "balanced";

export const DEFAULT_STATIC_LIGHT_POS: LightVec3 = [-0.6, 1.0, 3.0];

export const LIGHT_POS_BOUNDS = {
  minX: -3.2,
  maxX: 3.2,
  minY: -2.5,
  maxY: 3.2,
  minZ: 1.5,
  maxZ: 3.5,
} as const;

export const MAX_GAMMA_DEG = 60;
export const MAX_BETA_DEG = 90;

const LIGHT_X_RANGE = 2.8;
const LIGHT_Y_RANGE = 2.2;
const LIGHT_Z_DROP = 0.8;

export interface MotionLightFilterState {
  readonly smoothed: LightVec3;
  readonly committed: LightVec3;
}

export interface MotionLightStepResult {
  readonly state: MotionLightFilterState;
  readonly changed: boolean;
  readonly lightPos: LightVec3;
}

export interface DeviceOrientationEventLike {
  readonly beta: number | null;
  readonly gamma: number | null;
}

export interface DeviceOrientationEventCtorLike {
  requestPermission?: () => Promise<"granted" | "denied">;
}

export interface MotionWindowLike {
  readonly DeviceOrientationEvent?: DeviceOrientationEventCtorLike;
  addEventListener(
    type: "deviceorientation",
    listener: (event: DeviceOrientationEventLike) => void,
  ): void;
  removeEventListener(
    type: "deviceorientation",
    listener: (event: DeviceOrientationEventLike) => void,
  ): void;
}

export interface MotionDocumentLike {
  readonly hidden: boolean;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export interface MotionLightingControllerOptions {
  readonly baseLightPos?: LightVec3;
  readonly preset?: MotionLightingPresetName | MotionLightingPreset;
  readonly onLightPos: (pos: LightVec3) => void;
  readonly targetWindow?: MotionWindowLike | null;
  readonly targetDocument?: MotionDocumentLike | null;
  readonly orientationEventCtor?: DeviceOrientationEventCtorLike | null;
}

export interface MotionLightingController {
  readonly isSupported: boolean;
  isEnabled(): boolean;
  enable(): Promise<boolean>;
  disable(): void;
  toggle(): Promise<boolean>;
  dispose(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function sanitizeAxis(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function sanitizeBaseLight(baseLightPos: LightVec3): LightVec3 {
  return [
    sanitizeAxis(baseLightPos[0], DEFAULT_STATIC_LIGHT_POS[0]),
    sanitizeAxis(baseLightPos[1], DEFAULT_STATIC_LIGHT_POS[1]),
    clamp(
      sanitizeAxis(baseLightPos[2], DEFAULT_STATIC_LIGHT_POS[2]),
      LIGHT_POS_BOUNDS.minZ,
      LIGHT_POS_BOUNDS.maxZ,
    ),
  ];
}

function sanitizeAngle(value: number | null): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Returns true when a DeviceOrientationEvent carries at least one finite tilt axis.
 * Desktop browsers without sensors often fire `{ beta: null, gamma: null }`.
 */
export function hasValidOrientationReading(reading: OrientationReading): boolean {
  return (
    (typeof reading.beta === "number" && Number.isFinite(reading.beta)) ||
    (typeof reading.gamma === "number" && Number.isFinite(reading.gamma))
  );
}

/**
 * Pure bounded mapper converting device orientation (`beta`, `gamma` degrees) into
 * world-space `u_lightPos` around `baseLightPos` with strictly positive `z`.
 */
export function motionToLightPos(
  reading: OrientationReading,
  baseLightPos: LightVec3 = DEFAULT_STATIC_LIGHT_POS,
): LightVec3 {
  const [baseX, baseY, baseZ] = sanitizeBaseLight(baseLightPos);
  const gammaDeg = clamp(sanitizeAngle(reading.gamma), -MAX_GAMMA_DEG, MAX_GAMMA_DEG);
  const betaDeg = clamp(sanitizeAngle(reading.beta), -MAX_BETA_DEG, MAX_BETA_DEG);

  const nx = gammaDeg / MAX_GAMMA_DEG;
  const ny = betaDeg / MAX_BETA_DEG;

  const x = normalizeZero(
    clamp(baseX - nx * LIGHT_X_RANGE, LIGHT_POS_BOUNDS.minX, LIGHT_POS_BOUNDS.maxX),
  );
  const y = normalizeZero(
    clamp(baseY + ny * LIGHT_Y_RANGE, LIGHT_POS_BOUNDS.minY, LIGHT_POS_BOUNDS.maxY),
  );
  const tiltEnergy = Math.min(1, (nx * nx + ny * ny) * 0.5);
  const z = normalizeZero(
    clamp(baseZ - LIGHT_Z_DROP * tiltEnergy, LIGHT_POS_BOUNDS.minZ, LIGHT_POS_BOUNDS.maxZ),
  );

  return [x, y, z];
}

export function euclideanDistance3(a: LightVec3, b: LightVec3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.hypot(dx, dy, dz);
}

export function createMotionLightFilterState(
  initialLightPos: LightVec3 = DEFAULT_STATIC_LIGHT_POS,
): MotionLightFilterState {
  const safeInitial = sanitizeBaseLight(initialLightPos);
  return {
    smoothed: safeInitial,
    committed: safeInitial,
  };
}

/**
 * Advances low-pass exponential smoothing and gates uniform commits behind an
 * Euclidean deadband threshold so stationary jitter triggers zero redraws.
 */
export function stepMotionLightFilter(
  state: MotionLightFilterState,
  target: LightVec3,
  preset: MotionLightingPreset = MOTION_LIGHTING_PRESETS[DEFAULT_MOTION_LIGHTING_PRESET],
): MotionLightStepResult {
  const alpha = Number.isFinite(preset.alpha) ? clamp(preset.alpha, 0, 1) : 1;
  const epsilon = Number.isFinite(preset.epsilon) ? Math.max(0, preset.epsilon) : 0;

  const safeTarget = sanitizeBaseLight(target);
  const nextSmoothed: LightVec3 = [
    normalizeZero(state.smoothed[0] + alpha * (safeTarget[0] - state.smoothed[0])),
    normalizeZero(state.smoothed[1] + alpha * (safeTarget[1] - state.smoothed[1])),
    normalizeZero(state.smoothed[2] + alpha * (safeTarget[2] - state.smoothed[2])),
  ];

  if (euclideanDistance3(nextSmoothed, state.committed) > epsilon) {
    return {
      state: {
        smoothed: nextSmoothed,
        committed: nextSmoothed,
      },
      changed: true,
      lightPos: nextSmoothed,
    };
  }

  return {
    state: {
      smoothed: nextSmoothed,
      committed: state.committed,
    },
    changed: false,
    lightPos: state.committed,
  };
}

function resolvePreset(
  preset?: MotionLightingPresetName | MotionLightingPreset,
): MotionLightingPreset {
  if (!preset) {
    return MOTION_LIGHTING_PRESETS[DEFAULT_MOTION_LIGHTING_PRESET];
  }
  if (typeof preset === "string") {
    return MOTION_LIGHTING_PRESETS[preset];
  }
  return preset;
}

/**
 * Manages opt-in DeviceOrientationEvent acquisition, iOS permission requests,
 * hidden-tab pausing, and silent fallback to static default lighting.
 */
export function createMotionLightingController(
  options: MotionLightingControllerOptions,
): MotionLightingController {
  const baseLightPos = sanitizeBaseLight(options.baseLightPos ?? DEFAULT_STATIC_LIGHT_POS);
  const preset = resolvePreset(options.preset);
  const targetWindow: MotionWindowLike | null =
    options.targetWindow !== undefined
      ? options.targetWindow
      : typeof window !== "undefined"
        ? (window as unknown as MotionWindowLike)
        : null;
  const targetDocument: MotionDocumentLike | null =
    options.targetDocument !== undefined
      ? options.targetDocument
      : typeof document !== "undefined"
        ? document
        : null;
  const orientationEventCtor: DeviceOrientationEventCtorLike | null =
    options.orientationEventCtor !== undefined
      ? options.orientationEventCtor
      : (targetWindow?.DeviceOrientationEvent ?? null);

  const isSupported = targetWindow !== null && orientationEventCtor !== null;

  let enabled = false;
  let disposed = false;
  let listeningOrientation = false;
  let listeningVisibility = false;
  let pendingEnable: Promise<boolean> | null = null;
  let filterState = createMotionLightFilterState(baseLightPos);

  const onDeviceOrientation = (event: DeviceOrientationEventLike): void => {
    if (!enabled || disposed || targetDocument?.hidden) {
      return;
    }
    if (!hasValidOrientationReading(event)) {
      return;
    }
    const targetPos = motionToLightPos(event, baseLightPos);
    const step = stepMotionLightFilter(filterState, targetPos, preset);
    filterState = step.state;
    if (step.changed) {
      options.onLightPos(step.lightPos);
    }
  };

  const attachOrientation = (): void => {
    if (!targetWindow || listeningOrientation || !enabled || disposed || targetDocument?.hidden) {
      return;
    }
    targetWindow.addEventListener("deviceorientation", onDeviceOrientation);
    listeningOrientation = true;
  };

  const detachOrientation = (): void => {
    if (!targetWindow || !listeningOrientation) {
      return;
    }
    targetWindow.removeEventListener("deviceorientation", onDeviceOrientation);
    listeningOrientation = false;
  };

  const onVisibilityChange = (): void => {
    if (!enabled || disposed) {
      return;
    }
    if (targetDocument?.hidden) {
      detachOrientation();
    } else {
      attachOrientation();
    }
  };

  const attachVisibility = (): void => {
    if (!targetDocument || listeningVisibility) {
      return;
    }
    targetDocument.addEventListener("visibilitychange", onVisibilityChange);
    listeningVisibility = true;
  };

  const detachVisibility = (): void => {
    if (!targetDocument || !listeningVisibility) {
      return;
    }
    targetDocument.removeEventListener("visibilitychange", onVisibilityChange);
    listeningVisibility = false;
  };

  const enable = (): Promise<boolean> => {
    if (disposed || !isSupported || !orientationEventCtor) {
      return Promise.resolve(false);
    }
    if (enabled) {
      return Promise.resolve(true);
    }
    if (pendingEnable) {
      return pendingEnable;
    }

    const run = async (): Promise<boolean> => {
      if (typeof orientationEventCtor.requestPermission === "function") {
        try {
          const permission = await orientationEventCtor.requestPermission();
          if (permission !== "granted" || disposed) {
            return false;
          }
        } catch {
          return false;
        }
      }

      if (disposed) {
        return false;
      }

      filterState = createMotionLightFilterState(baseLightPos);
      enabled = true;
      attachVisibility();
      attachOrientation();
      return true;
    };

    pendingEnable = run().finally(() => {
      pendingEnable = null;
    });
    return pendingEnable;
  };

  const disable = (): void => {
    if (!enabled && !listeningOrientation && !listeningVisibility) {
      return;
    }
    enabled = false;
    detachOrientation();
    detachVisibility();
    filterState = createMotionLightFilterState(baseLightPos);
    if (!disposed) {
      options.onLightPos(baseLightPos);
    }
  };

  const toggle = async (): Promise<boolean> => {
    if (enabled) {
      disable();
      return false;
    }
    return enable();
  };

  const dispose = (): void => {
    disposed = true;
    enabled = false;
    detachOrientation();
    detachVisibility();
  };

  return {
    isSupported,
    isEnabled: () => enabled,
    enable,
    disable,
    toggle,
    dispose,
  };
}
