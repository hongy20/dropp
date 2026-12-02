export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
export const SNAP_TO_ONE_THRESHOLD = 1.08;
export const DOUBLE_TAP_ZOOM_SCALE = 2.25;
export const ZOOM_EPS = 1e-4;

export interface ZoomPanState {
  readonly scale: number;
  readonly panX: number;
  readonly panY: number;
}

export interface ZoomBounds {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly contentWidth: number;
  readonly contentHeight: number;
}

export const IDENTITY_ZOOM_PAN: ZoomPanState = {
  scale: MIN_SCALE,
  panX: 0,
  panY: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function sanitizePositive(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Returns true when the reader is zoomed past identity (`scale > 1 + ZOOM_EPS`).
 */
export function isZoomed(state: ZoomPanState): boolean {
  return Number.isFinite(state.scale) && state.scale > MIN_SCALE + ZOOM_EPS;
}

/**
 * Computes symmetric maximum pan offsets around the centered viewport so content
 * stays bounded to visible page edges.
 */
export function getMaxPanOffsets(
  scale: number,
  bounds: ZoomBounds,
): { readonly maxPanX: number; readonly maxPanY: number } {
  const safeScale = Number.isFinite(scale) ? clamp(scale, MIN_SCALE, MAX_SCALE) : MIN_SCALE;
  const viewportWidth = sanitizePositive(bounds.viewportWidth);
  const viewportHeight = sanitizePositive(bounds.viewportHeight);
  const contentWidth = sanitizePositive(bounds.contentWidth);
  const contentHeight = sanitizePositive(bounds.contentHeight);

  const maxPanX = Math.max(0, (contentWidth * safeScale - viewportWidth) * 0.5);
  const maxPanY = Math.max(0, (contentHeight * safeScale - viewportHeight) * 0.5);

  return { maxPanX, maxPanY };
}

/**
 * Clamps scale to `[1, 4]` and pan offsets to `getMaxPanOffsets`, returning
 * exact identity when `scale <= 1`.
 */
export function clampZoomPan(state: ZoomPanState, bounds: ZoomBounds): ZoomPanState {
  const safeScale = Number.isFinite(state.scale)
    ? clamp(state.scale, MIN_SCALE, MAX_SCALE)
    : MIN_SCALE;
  if (safeScale <= MIN_SCALE) {
    return IDENTITY_ZOOM_PAN;
  }

  const { maxPanX, maxPanY } = getMaxPanOffsets(safeScale, bounds);
  const safePanX = Number.isFinite(state.panX) ? clamp(state.panX, -maxPanX, maxPanX) : 0;
  const safePanY = Number.isFinite(state.panY) ? clamp(state.panY, -maxPanY, maxPanY) : 0;

  return {
    scale: safeScale,
    panX: normalizeZero(safePanX),
    panY: normalizeZero(safePanY),
  };
}

/**
 * Adjusts scale to `nextScale` while anchoring the point at `(focalX, focalY)`
 * in canvas CSS pixels and applying optional midpoint translation `(deltaX, deltaY)`.
 */
export function zoomAtPoint(
  state: ZoomPanState,
  nextScale: number,
  focalX: number,
  focalY: number,
  bounds: ZoomBounds,
  deltaX = 0,
  deltaY = 0,
): ZoomPanState {
  const prevScale = Number.isFinite(state.scale)
    ? clamp(state.scale, MIN_SCALE, MAX_SCALE)
    : MIN_SCALE;
  const targetScale = Number.isFinite(nextScale)
    ? clamp(nextScale, MIN_SCALE, MAX_SCALE)
    : prevScale;
  if (targetScale <= MIN_SCALE) {
    return IDENTITY_ZOOM_PAN;
  }

  const viewportWidth = sanitizePositive(bounds.viewportWidth);
  const viewportHeight = sanitizePositive(bounds.viewportHeight);
  const safeFocalX = Number.isFinite(focalX) ? focalX : viewportWidth * 0.5;
  const safeFocalY = Number.isFinite(focalY) ? focalY : viewportHeight * 0.5;
  const safeDeltaX = Number.isFinite(deltaX) ? deltaX : 0;
  const safeDeltaY = Number.isFinite(deltaY) ? deltaY : 0;

  const dx = safeFocalX - viewportWidth * 0.5;
  const dy = safeFocalY - viewportHeight * 0.5;
  const ratio = targetScale / prevScale;

  const panX = dx + safeDeltaX - (dx - state.panX) * ratio;
  const panY = dy + safeDeltaY - (dy - state.panY) * ratio;

  return clampZoomPan({ scale: targetScale, panX, panY }, bounds);
}

/**
 * Translates a zoomed view by `(deltaX, deltaY)` CSS pixels, clamped to page bounds.
 */
export function panBy(
  state: ZoomPanState,
  deltaX: number,
  deltaY: number,
  bounds: ZoomBounds,
): ZoomPanState {
  if (!isZoomed(state)) {
    return IDENTITY_ZOOM_PAN;
  }
  const safeDeltaX = Number.isFinite(deltaX) ? deltaX : 0;
  const safeDeltaY = Number.isFinite(deltaY) ? deltaY : 0;
  return clampZoomPan(
    {
      scale: state.scale,
      panX: state.panX + safeDeltaX,
      panY: state.panY + safeDeltaY,
    },
    bounds,
  );
}

/**
 * Snaps zoom cleanly back to `1x` when released at or below `SNAP_TO_ONE_THRESHOLD`.
 */
export function snapZoomOnRelease(state: ZoomPanState, bounds: ZoomBounds): ZoomPanState {
  if (!Number.isFinite(state.scale) || state.scale <= SNAP_TO_ONE_THRESHOLD) {
    return IDENTITY_ZOOM_PAN;
  }
  return clampZoomPan(state, bounds);
}

/**
 * Toggles between `1x` and `targetScale` anchored at `(focalX, focalY)`.
 */
export function toggleDoubleTapZoom(
  state: ZoomPanState,
  focalX: number,
  focalY: number,
  bounds: ZoomBounds,
  targetScale = DOUBLE_TAP_ZOOM_SCALE,
): ZoomPanState {
  if (isZoomed(state)) {
    return IDENTITY_ZOOM_PAN;
  }
  return zoomAtPoint(IDENTITY_ZOOM_PAN, targetScale, focalX, focalY, bounds);
}

/**
 * Applies a trackpad/Ctrl+wheel zoom delta around `(focalX, focalY)`.
 */
export function applyWheelZoom(
  state: ZoomPanState,
  deltaY: number,
  focalX: number,
  focalY: number,
  bounds: ZoomBounds,
): ZoomPanState {
  if (!Number.isFinite(deltaY)) {
    return clampZoomPan(state, bounds);
  }
  const clampedDelta = clamp(deltaY, -120, 120);
  const nextScale = state.scale * Math.exp(-clampedDelta * 0.004);
  return zoomAtPoint(state, nextScale, focalX, focalY, bounds);
}

/**
 * Compares two zoom/pan states within `eps`.
 */
export function zoomPanEquals(a: ZoomPanState, b: ZoomPanState, eps = ZOOM_EPS): boolean {
  return (
    Math.abs(a.scale - b.scale) <= eps &&
    Math.abs(a.panX - b.panX) <= eps &&
    Math.abs(a.panY - b.panY) <= eps
  );
}
