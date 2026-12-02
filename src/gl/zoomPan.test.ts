import { describe, expect, it } from "vitest";
import {
  createPageModelMatrix,
  createPerspectiveViewMatrix,
  createZoomPanMatrix,
  multiplyMat4,
} from "./camera";
import { computeZoomedTextureSize } from "./textures";
import {
  DOUBLE_TAP_ZOOM_SCALE,
  IDENTITY_ZOOM_PAN,
  MAX_SCALE,
  MIN_SCALE,
  SNAP_TO_ONE_THRESHOLD,
  type ZoomBounds,
  applyWheelZoom,
  clampZoomPan,
  getMaxPanOffsets,
  isZoomed,
  panBy,
  snapZoomOnRelease,
  toggleDoubleTapZoom,
  zoomAtPoint,
  zoomPanEquals,
} from "./zoomPan";

const PORTRAIT_BOUNDS: ZoomBounds = {
  viewportWidth: 400,
  viewportHeight: 800,
  contentWidth: 360,
  contentHeight: 508,
};

describe("zoomPan", () => {
  it("clamps scale to [MIN_SCALE, MAX_SCALE] and returns identity at scale <= 1", () => {
    expect(clampZoomPan({ scale: 0.5, panX: 40, panY: -20 }, PORTRAIT_BOUNDS)).toEqual(
      IDENTITY_ZOOM_PAN,
    );
    expect(clampZoomPan({ scale: 1, panX: 12, panY: 12 }, PORTRAIT_BOUNDS)).toEqual(
      IDENTITY_ZOOM_PAN,
    );
    expect(clampZoomPan({ scale: 7, panX: 0, panY: 0 }, PORTRAIT_BOUNDS).scale).toBe(MAX_SCALE);
    expect(clampZoomPan({ scale: Number.NaN, panX: 5, panY: 5 }, PORTRAIT_BOUNDS)).toEqual(
      IDENTITY_ZOOM_PAN,
    );
    expect(isZoomed(IDENTITY_ZOOM_PAN)).toBe(false);
    expect(isZoomed({ scale: 1.5, panX: 0, panY: 0 })).toBe(true);
  });

  it("computes symmetric bounded pan offsets around visible page bounds", () => {
    const lowZoom = getMaxPanOffsets(1.05, PORTRAIT_BOUNDS);
    expect(lowZoom.maxPanX).toBe(0);
    expect(lowZoom.maxPanY).toBe(0);

    const highZoom = getMaxPanOffsets(3, PORTRAIT_BOUNDS);
    expect(highZoom.maxPanX).toBeCloseTo((360 * 3 - 400) * 0.5, 8);
    expect(highZoom.maxPanY).toBeCloseTo((508 * 3 - 800) * 0.5, 8);

    const panned = panBy({ scale: 3, panX: 0, panY: 0 }, 5000, -5000, PORTRAIT_BOUNDS);
    expect(panned.panX).toBeCloseTo(highZoom.maxPanX, 8);
    expect(panned.panY).toBeCloseTo(-highZoom.maxPanY, 8);

    expect(panBy(IDENTITY_ZOOM_PAN, 100, 100, PORTRAIT_BOUNDS)).toEqual(IDENTITY_ZOOM_PAN);
  });

  it("keeps the focal point anchored during zoom and applies pinch midpoint translation", () => {
    const wideBounds: ZoomBounds = {
      viewportWidth: 800,
      viewportHeight: 800,
      contentWidth: 700,
      contentHeight: 700,
    };
    const focalX = 480;
    const focalY = 310;
    const halfW = wideBounds.viewportWidth * 0.5;
    const halfH = wideBounds.viewportHeight * 0.5;

    const zoomed = zoomAtPoint(IDENTITY_ZOOM_PAN, 2.5, focalX, focalY, wideBounds);
    const screenX = halfW + (focalX - halfW) * zoomed.scale + zoomed.panX;
    const screenY = halfH + (focalY - halfH) * zoomed.scale + zoomed.panY;
    expect(screenX).toBeCloseTo(focalX, 8);
    expect(screenY).toBeCloseTo(focalY, 8);

    const shifted = zoomAtPoint(zoomed, 3.0, focalX, focalY, wideBounds, 15, -10);
    const shiftedX = halfW + (focalX - halfW) * shifted.scale + shifted.panX;
    const shiftedY = halfH + (focalY - halfH) * shifted.scale + shifted.panY;
    expect(shiftedX).toBeCloseTo(focalX + 15, 8);
    expect(shiftedY).toBeCloseTo(focalY - 10, 8);
  });

  it("snaps zoom back to 1 when released at or below SNAP_TO_ONE_THRESHOLD", () => {
    expect(
      snapZoomOnRelease({ scale: SNAP_TO_ONE_THRESHOLD, panX: 10, panY: -10 }, PORTRAIT_BOUNDS),
    ).toEqual(IDENTITY_ZOOM_PAN);
    expect(snapZoomOnRelease({ scale: 1.04, panX: 5, panY: 5 }, PORTRAIT_BOUNDS)).toEqual(
      IDENTITY_ZOOM_PAN,
    );

    const kept = snapZoomOnRelease({ scale: 1.09, panX: 0, panY: 0 }, PORTRAIT_BOUNDS);
    expect(kept.scale).toBeCloseTo(1.09, 8);
    expect(isZoomed(kept)).toBe(true);
  });

  it("toggles double-tap zoom between 1x and DOUBLE_TAP_ZOOM_SCALE", () => {
    const zoomedIn = toggleDoubleTapZoom(IDENTITY_ZOOM_PAN, 260, 420, PORTRAIT_BOUNDS);
    expect(zoomedIn.scale).toBe(DOUBLE_TAP_ZOOM_SCALE);
    expect(isZoomed(zoomedIn)).toBe(true);

    const reset = toggleDoubleTapZoom(zoomedIn, 260, 420, PORTRAIT_BOUNDS);
    expect(reset).toEqual(IDENTITY_ZOOM_PAN);
  });

  it("applies Ctrl+wheel zoom smoothly and clamps within [MIN_SCALE, MAX_SCALE]", () => {
    const zoomedIn = applyWheelZoom(IDENTITY_ZOOM_PAN, -120, 220, 380, PORTRAIT_BOUNDS);
    expect(zoomedIn.scale).toBeGreaterThan(MIN_SCALE);
    expect(zoomedIn.scale).toBeLessThanOrEqual(MAX_SCALE);

    const zoomedOut = applyWheelZoom(zoomedIn, 240, 220, 380, PORTRAIT_BOUNDS);
    expect(zoomedOut.scale).toBeLessThan(zoomedIn.scale);

    expect(
      zoomPanEquals(applyWheelZoom(zoomedIn, Number.NaN, 220, 380, PORTRAIT_BOUNDS), zoomedIn),
    ).toBe(true);
  });

  it("matches clip-space coordinates of createZoomPanMatrix with CSS zoom/pan geometry", () => {
    const canvasRect = { left: 0, top: 0, width: 400, height: 800 } as DOMRect;
    const pageRect = { left: 20, top: 146, width: 360, height: 508 } as DOMRect;
    const scale = 2.5;
    const panX = 45;
    const panY = -30;

    const vp = createPerspectiveViewMatrix(canvasRect.width, canvasRect.height);
    const zoom = createZoomPanMatrix(canvasRect.width, canvasRect.height, scale, panX, panY);
    const model = createPageModelMatrix(pageRect, canvasRect, 0.707, 1);
    const mvp = multiplyMat4(multiplyMat4(zoom, vp), model);

    // Local origin (0, 0, 0) corresponds to bottom-left of pageRect in CSS pixels: (left, top + height)
    const clipX = mvp[12];
    const clipY = mvp[13];
    const clipW = mvp[15];
    const screenX = ((clipX / clipW + 1) * canvasRect.width) / 2;
    const screenY = ((1 - clipY / clipW) * canvasRect.height) / 2;

    const expectedX =
      canvasRect.width * 0.5 + (pageRect.left - canvasRect.width * 0.5) * scale + panX;
    const expectedY =
      canvasRect.height * 0.5 +
      (pageRect.top + pageRect.height - canvasRect.height * 0.5) * scale +
      panY;

    expect(screenX).toBeCloseTo(expectedX, 4);
    expect(screenY).toBeCloseTo(expectedY, 4);
  });

  it("scales zoomed SVG texture dimensions proportionally and clamps to maxDim", () => {
    expect(computeZoomedTextureSize(1080, 1524, 1, 4096)).toEqual({ width: 1080, height: 1524 });
    expect(computeZoomedTextureSize(1080, 1524, 2.25, 4096)).toEqual({ width: 2430, height: 3429 });

    const capped = computeZoomedTextureSize(1080, 1524, 4, 4096);
    expect(capped.height).toBe(4096);
    expect(capped.width).toBeCloseTo(4096 * (1080 / 1524), 0);
  });
});
