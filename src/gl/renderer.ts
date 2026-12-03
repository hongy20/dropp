import coneVertSource from "../shaders/cone.vert.glsl?raw";
import pageFragSource from "../shaders/page.frag.glsl?raw";
import { createAnimatedPageRefresher, isAnimatedPageElement } from "./animatedPages";
import {
  createPageModelMatrix,
  createPerspectiveViewMatrix,
  createZoomPanMatrix,
  multiplyMat4,
} from "./camera";
import {
  CURL_SMOOTHING_TAU_MS,
  type ConeParams,
  type LandscapeTurnDirection,
  coneParamsFromBase,
  cylKappaFromBase,
  pointerXToConicContribution,
  pointerYToConicContribution,
  resolveLandscapeTurnDirection,
  smoothCurlControl,
  solveBaseConeParams,
  solveSpreadBaseConeParams,
  solveVerticalCurlControlFromBase,
  spreadCylKappaFromBase,
  turnOpacity,
} from "./coneMath";
import { createGeometrySync } from "./geometrySync";
import { createFlatQuadMesh, createPlaneMesh } from "./planeGeometry";
import { buildSpreadPairs, computeLandscapeSpreadRects } from "./spreadLayout";
import { createPageTextureManager } from "./textures";
import type { CanvasPaintEvent, DrawableCanvasElement, HtmlInCanvasWebGL2Context } from "./types";
import {
  IDENTITY_ZOOM_PAN,
  type ZoomBounds,
  type ZoomPanState,
  applyWheelZoom,
  clampZoomPan,
  isZoomed,
  panBy,
  snapZoomOnRelease,
  toggleDoubleTapZoom,
  zoomAtPoint,
  zoomPanEquals,
} from "./zoomPan";

export type Vec3 = readonly [number, number, number];

export const DEFAULT_LIGHT_POS: Vec3 = [-0.6, 1.0, 3.0];

export interface BookRendererOptions {
  readonly lightPos?: Vec3;
  readonly onActivePagesChange?: (pageNumbers: ReadonlyArray<number>) => void;
}

export interface BookRendererHandle {
  setLightPos(pos: Vec3): void;
  getLightPos(): Vec3;
  resetZoom(): void;
  requestSync(): void;
  dispose(): void;
}

type ReaderMode = "curl" | "slide" | "stack";

const EPS = 1e-4;
const PROGRESS_CHANGE_EPS = 1e-5;
const LIGHT_CHANGE_EPS = 1e-5;
const CONIC_CHANGE_EPS = 1e-5;
const PENDING_CONIC_TTL_MS = 300;
const NOMINAL_FRAME_MS = 1000 / 60;
const DOUBLE_TAP_MAX_DELAY_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 28;
const PAN_CLICK_SUPPRESS_PX = 8;
const WHEEL_SNAP_DELAY_MS = 160;
const ZOOM_RASTER_DEBOUNCE_MS = 120;

function compileShader(gl: WebGL2RenderingContext, type: GLenum, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Failed to create WebGL2 shader");
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? "Unknown shader compile error";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertSource: string,
  fragSource: string,
): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSource);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    throw new Error("Failed to create WebGL2 program");
  }
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? "Unknown program link error";
    gl.deleteProgram(program);
    throw new Error(info);
  }
  return program;
}

function rectsIntersect(a: DOMRect, b: DOMRect): boolean {
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}

/** Reads CSS `--progress` via CSSOM without writing styles or scroll state. */
function readPageProgress(pageEl: HTMLElement): number {
  const typedEl = pageEl as HTMLElement & {
    computedStyleMap?: () => { get(property: string): unknown };
  };
  const rawTyped = typedEl.computedStyleMap?.().get("--progress") as
    | { value?: number }
    | null
    | undefined;
  if (rawTyped && typeof rawTyped.value === "number" && Number.isFinite(rawTyped.value)) {
    return rawTyped.value;
  }
  const parsed = parseFloat(getComputedStyle(pageEl).getPropertyValue("--progress"));
  return Number.isFinite(parsed) ? parsed : 0;
}

function readActiveMode(): ReaderMode {
  const mode = document.body.dataset.mode;
  if (mode === "curl" || mode === "stack") {
    return mode;
  }
  return "slide";
}

/**
 * Initializes the event-driven WebGL2 HTML-in-Canvas renderer.
 * Uploads textures solely inside `paint` events and draws only when state changes.
 */
export function initBookRenderer(
  canvas: DrawableCanvasElement,
  gl: HtmlInCanvasWebGL2Context,
  book: HTMLElement,
  pages: ReadonlyArray<HTMLElement>,
  options?: BookRendererOptions,
): BookRendererHandle {
  const program = createProgram(gl, coneVertSource, pageFragSource);
  const uMvp = gl.getUniformLocation(program, "u_mvp");
  const uModel = gl.getUniformLocation(program, "u_model");
  const uPageTex = gl.getUniformLocation(program, "u_pageTex");
  const uBackPageTex = gl.getUniformLocation(program, "u_backPageTex");
  const uHasBackTex = gl.getUniformLocation(program, "u_hasBackTex");
  const uOpacity = gl.getUniformLocation(program, "u_opacity");
  const uTheta = gl.getUniformLocation(program, "u_theta");
  const uAy = gl.getUniformLocation(program, "u_Ay");
  const uRho = gl.getUniformLocation(program, "u_rho");
  const uConicContribution = gl.getUniformLocation(program, "u_conicContribution");
  const uCylKappa = gl.getUniformLocation(program, "u_cylKappa");
  const uPageWidth = gl.getUniformLocation(program, "u_pageWidth");
  const uPageHeight = gl.getUniformLocation(program, "u_pageHeight");
  const uVertical = gl.getUniformLocation(program, "u_vertical");
  const uFlipX = gl.getUniformLocation(program, "u_flipX");
  const uZBias = gl.getUniformLocation(program, "u_zBias");
  const uIsFlat = gl.getUniformLocation(program, "u_isFlat");
  const uLightPos = gl.getUniformLocation(program, "u_lightPos");

  const mesh = createPlaneMesh(gl);
  const flatMesh = createFlatQuadMesh(gl);
  const textureManager = createPageTextureManager(canvas, gl, pages);
  const geometrySync = createGeometrySync(canvas);
  const animatedPages = new Set<HTMLElement>();
  let lastRenderedPageEls: HTMLElement[] = [];
  const animatedRefresher = createAnimatedPageRefresher({
    requestPaint: () => {
      canvas.requestPaint?.();
    },
    isDocumentVisible: () => document.visibilityState === "visible",
  });

  function refreshAnimatedPageRegistry(): void {
    animatedPages.clear();
    for (const { content } of pageEntries) {
      if (isAnimatedPageElement(content)) {
        animatedPages.add(content);
      }
    }
  }

  function syncRenderedAnimatedPages(renderedEls: ReadonlyArray<HTMLElement>): void {
    lastRenderedPageEls = [...renderedEls];
    if (animatedPages.size === 0) {
      animatedRefresher.setVisibleAnimatedPages([]);
      return;
    }
    const visibleAnimated = renderedEls.filter((el) => animatedPages.has(el));
    animatedRefresher.setVisibleAnimatedPages(visibleAnimated);
  }

  const portraitMediaQuery = window.matchMedia("(orientation: portrait)");
  const landscapeMediaQuery = window.matchMedia("(orientation: landscape)");
  const pageEntries = pages.map((content) => ({
    page: content.closest<HTMLElement>(".page") ?? content,
    frame: content.closest<HTMLElement>(".page__frame") ?? content,
    content,
  }));
  const pageContentToNumber = new Map<HTMLElement, number>(
    pages.map((content, index) => [content, index + 1]),
  );
  let lastReportedPagesKey = "";
  function notifyActivePages(): void {
    const callback = options?.onActivePagesChange;
    if (!callback) {
      return;
    }
    const nums: number[] = [];
    for (const el of activeVisiblePageEls) {
      const pageNum = pageContentToNumber.get(el);
      if (pageNum !== undefined) {
        nums.push(pageNum);
      }
    }
    nums.sort((a, b) => a - b);
    const key = nums.join(",");
    if (key.length > 0 && key !== lastReportedPagesKey) {
      lastReportedPagesKey = key;
      callback(nums);
    }
  }
  refreshAnimatedPageRegistry();
  const spreadEls = Array.from(book.querySelectorAll<HTMLElement>(".spread"));
  const spreadEntries = buildSpreadPairs(pageEntries.length).map((pair, idx) => {
    const spreadEl = spreadEls[idx];
    const spreadFrameEl = spreadEl?.querySelector<HTMLElement>(".spread__frame") ?? spreadEl;
    return {
      spreadEl,
      spreadFrameEl,
      leftIdx: pair.leftPageIndex,
      rightIdx: pair.rightPageIndex,
    };
  });

  function isLandscapeSpreadActive(): boolean {
    return landscapeMediaQuery.matches && spreadEntries.length > 0;
  }

  function isVerticalLayoutActive(): boolean {
    return (
      !isLandscapeSpreadActive() &&
      document.body.dataset.layout === "vertical" &&
      portraitMediaQuery.matches
    );
  }

  let lightPos: Vec3 = options?.lightPos ?? DEFAULT_LIGHT_POS;
  let targetConicContribution = 1;
  let activeConicContribution = 1;
  let lastConicContribution = 1;
  let targetCornerBend = 0;
  let activeCornerBend = 0;
  let lastCornerBend = 0;
  let lastFrameTimestamp: number | null = null;
  let pendingConicContribution: number | null = null;
  let pendingCornerBend = 0;
  let pendingConicTimestamp = 0;
  let activeTurnPage = -1;
  let lastSettledSpreadIdx = 0;
  let landscapeTurnDir: LandscapeTurnDirection = 1;
  let activePointerId: number | null = null;
  let activeTouchId: number | null = null;
  let isPointerDragging = false;
  let grabStartClientX = 0;
  let grabStartClientY = 0;
  let activePointerClientX = 0;
  let activePointerClientY = 0;
  let grabNormX = 1;
  let grabNormY = 0;
  let needsResizeTextureCheck = true;
  let textureDirty = true;
  let resizeDirty = true;
  let lightDirty = true;
  let zoomDirty = false;
  let zoomPan: ZoomPanState = IDENTITY_ZOOM_PAN;
  let activeVisiblePageEls: HTMLElement[] = pageEntries[0] ? [pageEntries[0].content] : [];
  let touchPinchSessionActive = false;
  let zoomRasterTimer: number | null = null;
  const activePointers = new Map<number, { x: number; y: number; pointerType: string }>();
  let pinchPrevDistance = 0;
  let pinchPrevMidX = 0;
  let pinchPrevMidY = 0;
  let panLastX = 0;
  let panLastY = 0;
  let panMovedDistance = 0;
  let wasPinchGesture = false;
  let suppressNextClick = false;
  let suppressClickTimer: number | null = null;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let lastTapPointerType = "";
  let wheelSnapTimer: number | null = null;
  let lastMode: ReaderMode | null = null;
  let lastIsVertical: boolean | null = null;
  let lastIsLandscape: boolean | null = null;
  let lastLayoutSignature = "";
  let layoutCacheDirty = true;
  let cachedCanvasRect = new DOMRect(0, 0, 0, 0);
  let cachedSampleRect = new DOMRect(0, 0, 0, 0);
  let cachedCenteredRect = new DOMRect(0, 0, 0, 0);
  let cachedLeftRect = new DOMRect(0, 0, 0, 0);
  let cachedRightRect = new DOMRect(0, 0, 0, 0);
  let cachedSpreadRect = new DOMRect(0, 0, 0, 0);
  let settleFramesRemaining = 0;
  let rafId: number | null = null;
  let disposed = false;

  const progressScratch = new Float64Array(pageEntries.length);
  const lastProgress = new Float64Array(pageEntries.length).fill(Number.NaN);
  const spreadProgressScratch = new Float64Array(spreadEntries.length);
  const lastSpreadProgress = new Float64Array(spreadEntries.length).fill(Number.NaN);
  const pageCssWidths = new Float64Array(pageEntries.length);
  const pageCssHeights = new Float64Array(pageEntries.length);
  const mvpScratch = new Float32Array(16);
  const leftMvpScratch = new Float32Array(16);
  const rightMvpScratch = new Float32Array(16);
  const vpZoomScratch = new Float32Array(16);

  function refreshLayoutMetrics(): void {
    cachedCanvasRect = canvas.getBoundingClientRect();
    if (pageEntries.length > 0) {
      cachedSampleRect = pageEntries[0].frame.getBoundingClientRect();
      const centeredLeft =
        cachedCanvasRect.left + (cachedCanvasRect.width - cachedSampleRect.width) * 0.5;
      const centeredTop =
        cachedCanvasRect.top + (cachedCanvasRect.height - cachedSampleRect.height) * 0.5;
      cachedCenteredRect = new DOMRect(
        centeredLeft,
        centeredTop,
        cachedSampleRect.width,
        cachedSampleRect.height,
      );
      const spreadRects = computeLandscapeSpreadRects(
        cachedCanvasRect,
        cachedSampleRect.width,
        cachedSampleRect.height,
      );
      cachedLeftRect = spreadRects.leftRect;
      cachedRightRect = spreadRects.rightRect;
      cachedSpreadRect = spreadRects.spreadRect;
      for (let i = 0; i < pageEntries.length; i += 1) {
        const cs = getComputedStyle(pageEntries[i].content);
        pageCssWidths[i] = parseFloat(cs.width);
        pageCssHeights[i] = parseFloat(cs.height);
      }
    } else {
      cachedSampleRect = new DOMRect(0, 0, 0, 0);
      cachedCenteredRect = new DOMRect(0, 0, 0, 0);
      cachedLeftRect = new DOMRect(0, 0, 0, 0);
      cachedRightRect = new DOMRect(0, 0, 0, 0);
      cachedSpreadRect = new DOMRect(0, 0, 0, 0);
    }
    layoutCacheDirty = false;
  }

  function getZoomBounds(): ZoomBounds {
    if (
      layoutCacheDirty ||
      cachedCanvasRect.width <= 0 ||
      cachedCanvasRect.height <= 0 ||
      (pageEntries.length > 0 && (cachedSampleRect.width <= 0 || cachedSampleRect.height <= 0))
    ) {
      refreshLayoutMetrics();
    }
    const landscape = isLandscapeSpreadActive();
    const contentWidth =
      cachedSampleRect.width > 0
        ? landscape
          ? cachedSpreadRect.width
          : cachedSampleRect.width
        : cachedCanvasRect.width;
    return {
      viewportWidth: cachedCanvasRect.width,
      viewportHeight: cachedCanvasRect.height,
      contentWidth,
      contentHeight:
        cachedSampleRect.height > 0 ? cachedSampleRect.height : cachedCanvasRect.height,
    };
  }

  function syncBookZoomClass(): void {
    book.classList.toggle(
      "book--zoomed",
      isZoomed(zoomPan) || touchPinchSessionActive || activePointers.size >= 2,
    );
  }

  function scheduleZoomTextureRefresh(immediate = false): void {
    if (zoomRasterTimer !== null) {
      window.clearTimeout(zoomRasterTimer);
      zoomRasterTimer = null;
    }
    if (immediate) {
      canvas.requestPaint?.();
      return;
    }
    zoomRasterTimer = window.setTimeout(() => {
      zoomRasterTimer = null;
      canvas.requestPaint?.();
    }, ZOOM_RASTER_DEBOUNCE_MS);
  }

  function setZoomPan(next: ZoomPanState): void {
    if (!zoomPanEquals(zoomPan, next)) {
      zoomPan = next;
      zoomDirty = true;
      syncBookZoomClass();
      scheduleRender();
      return;
    }
    syncBookZoomClass();
  }

  function drawFlatPageMesh(
    mvp: Float32Array,
    model: Float32Array,
    texture: WebGLTexture,
    opacity: number,
    zBias: number,
  ): void {
    gl.bindVertexArray(flatMesh.vao);
    gl.uniform1f(uIsFlat, 1);
    gl.uniformMatrix4fv(uMvp, false, mvp);
    gl.uniformMatrix4fv(uModel, false, model);
    gl.uniform1f(uOpacity, opacity);
    gl.uniform1f(uZBias, zBias);
    gl.uniform1i(uHasBackTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.drawElements(gl.TRIANGLES, flatMesh.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  function drawCurledPageMesh(
    mvp: Float32Array,
    model: Float32Array,
    texture: WebGLTexture,
    opacity: number,
    theta: number,
    Ay: number,
    rho: number,
    conicContribution: number,
    cylKappaValue: number,
    zBias: number,
    backTexture: WebGLTexture | null = null,
    flipX = 0,
  ): void {
    gl.bindVertexArray(mesh.vao);
    gl.uniform1f(uIsFlat, 0);
    gl.uniformMatrix4fv(uMvp, false, mvp);
    gl.uniformMatrix4fv(uModel, false, model);
    gl.uniform1f(uOpacity, opacity);
    gl.uniform1f(uTheta, theta);
    gl.uniform1f(uAy, Ay);
    gl.uniform1f(uRho, rho);
    gl.uniform1f(uConicContribution, conicContribution);
    gl.uniform1f(uCylKappa, cylKappaValue);
    gl.uniform1f(uFlipX, flipX);
    gl.uniform1f(uZBias, zBias);
    gl.uniform1i(uHasBackTex, backTexture ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, backTexture ?? texture);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  function updateCanvasSize(): boolean {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    layoutCacheDirty = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width === targetW && canvas.height === targetH) {
      return false;
    }
    canvas.width = targetW;
    canvas.height = targetH;
    gl.viewport(0, 0, targetW, targetH);
    needsResizeTextureCheck = true;
    resizeDirty = true;
    return true;
  }

  function renderFrame(now = performance.now()): void {
    rafId = null;
    if (disposed) {
      return;
    }

    const mode = readActiveMode();
    const isLandscape = isLandscapeSpreadActive();
    const isVertical = !isLandscape && isVerticalLayoutActive();
    const modeChanged = mode !== lastMode;
    const verticalChanged = isVertical !== lastIsVertical;
    const orientationChanged = isLandscape !== lastIsLandscape;

    if (orientationChanged) {
      activeTurnPage = -1;
      landscapeTurnDir = 1;
    }

    if (
      layoutCacheDirty ||
      resizeDirty ||
      modeChanged ||
      verticalChanged ||
      orientationChanged ||
      cachedCanvasRect.width <= 0 ||
      cachedCanvasRect.height <= 0 ||
      (pageEntries.length > 0 && (cachedSampleRect.width <= 0 || cachedSampleRect.height <= 0))
    ) {
      refreshLayoutMetrics();
    }

    if (isZoomed(zoomPan)) {
      const clampedZoom = clampZoomPan(zoomPan, getZoomBounds());
      if (!zoomPanEquals(zoomPan, clampedZoom)) {
        zoomPan = clampedZoom;
        zoomDirty = true;
        syncBookZoomClass();
      }
    }

    const canvasRect = cachedCanvasRect;
    if (
      canvasRect.width <= 0 ||
      canvasRect.height <= 0 ||
      canvas.width <= 0 ||
      canvas.height <= 0
    ) {
      lastFrameTimestamp = null;
      return;
    }

    const dtMs = lastFrameTimestamp !== null ? now - lastFrameTimestamp : NOMINAL_FRAME_MS;

    let progressChanged = false;
    if (isLandscape) {
      for (let s = 0; s < spreadEntries.length; s += 1) {
        const spreadEl = spreadEntries[s].spreadEl;
        const p = spreadEl ? readPageProgress(spreadEl) : 0;
        spreadProgressScratch[s] = p;
        if (
          Number.isNaN(lastSpreadProgress[s]) ||
          Math.abs(p - lastSpreadProgress[s]) > PROGRESS_CHANGE_EPS
        ) {
          progressChanged = true;
        }
      }
    } else {
      for (let i = 0; i < pageEntries.length; i += 1) {
        const p = readPageProgress(pageEntries[i].page);
        progressScratch[i] = p;
        if (Number.isNaN(lastProgress[i]) || Math.abs(p - lastProgress[i]) > PROGRESS_CHANGE_EPS) {
          progressChanged = true;
        }
      }
    }

    const activeProgressArray = isLandscape ? spreadProgressScratch : progressScratch;
    const turnItemCount = isLandscape ? spreadEntries.length : pageEntries.length;

    let settledIdx = -1;
    let turningIdx = -1;
    let underIdx = -1;
    let startedNewTurn = false;
    if (mode === "curl") {
      for (let i = 0; i < turnItemCount; i += 1) {
        const p = activeProgressArray[i];
        if (Math.abs(p) <= EPS) {
          settledIdx = i;
        } else if (p > EPS && p < 1 - EPS) {
          turningIdx = i;
        } else if (p < -EPS && p > -1 + EPS) {
          underIdx = i;
        }
      }

      if (isLandscape && settledIdx !== -1 && turningIdx === -1 && underIdx === -1) {
        lastSettledSpreadIdx = settledIdx;
      }

      if (turningIdx !== -1) {
        const hasFreshPendingConic =
          pendingConicContribution !== null &&
          (isPointerDragging || now - pendingConicTimestamp <= PENDING_CONIC_TTL_MS);

        if (isLandscape) {
          landscapeTurnDir = resolveLandscapeTurnDirection({
            turningIdx,
            underIdx,
            progress: activeProgressArray[turningIdx],
            prevTurnPage: activeTurnPage,
            lastSettledIdx: lastSettledSpreadIdx,
            currentDir: landscapeTurnDir,
          });
        } else {
          landscapeTurnDir = 1;
        }

        if (activeTurnPage === -1) {
          startedNewTurn = true;
          const initialConic = hasFreshPendingConic ? (pendingConicContribution ?? 1) : 1;
          const initialBend = hasFreshPendingConic ? pendingCornerBend : 0;
          targetConicContribution = initialConic;
          activeConicContribution = initialConic;
          targetCornerBend = initialBend;
          activeCornerBend = initialBend;
          pendingConicContribution = null;
          pendingCornerBend = 0;
          activeTurnPage = turningIdx;
        } else if (turningIdx !== activeTurnPage) {
          if (hasFreshPendingConic) {
            const nextConic = pendingConicContribution ?? activeConicContribution;
            targetConicContribution = nextConic;
            activeConicContribution = nextConic;
            targetCornerBend = pendingCornerBend;
            activeCornerBend = pendingCornerBend;
          }
          pendingConicContribution = null;
          pendingCornerBend = 0;
          activeTurnPage = turningIdx;
        }
      } else if (underIdx === -1) {
        activeTurnPage = -1;
        landscapeTurnDir = 1;
        targetCornerBend = 0;
        activeCornerBend = 0;
        if (
          pendingConicContribution !== null &&
          !isPointerDragging &&
          now - pendingConicTimestamp > PENDING_CONIC_TTL_MS
        ) {
          pendingConicContribution = null;
          pendingCornerBend = 0;
        }
      }
    } else {
      activeTurnPage = -1;
      landscapeTurnDir = 1;
      targetCornerBend = 0;
      activeCornerBend = 0;
    }

    let layoutSignature = "";
    let centeredRect: DOMRect | null = null;
    const flatVisiblePages: Array<{
      index: number;
      content: HTMLElement;
      rect: DOMRect;
      opacity: number;
      spreadIndex: number;
    }> = [];

    if (mode === "curl") {
      const sampleRect = cachedSampleRect;
      centeredRect =
        pageEntries.length > 0 ? (isLandscape ? cachedRightRect : cachedCenteredRect) : null;
      layoutSignature = `curl:${isLandscape ? "ls" : isVertical ? "v" : "h"}:${canvasRect.width.toFixed(1)}x${canvasRect.height.toFixed(1)}:${sampleRect.width.toFixed(2)}x${sampleRect.height.toFixed(2)}`;
    } else if (isLandscape) {
      const sigParts: string[] = [mode, "ls"];
      for (let s = 0; s < spreadEntries.length; s += 1) {
        const spread = spreadEntries[s];
        const opacity = spread.spreadFrameEl
          ? parseFloat(getComputedStyle(spread.spreadFrameEl).opacity)
          : 1;
        if (opacity <= 0.001) {
          continue;
        }
        for (const pageIdx of [spread.leftIdx, spread.rightIdx]) {
          if (pageIdx === null) {
            continue;
          }
          const { content, frame } = pageEntries[pageIdx];
          const rect = frame.getBoundingClientRect();
          if (rectsIntersect(rect, canvasRect)) {
            flatVisiblePages.push({ index: pageIdx, content, rect, opacity, spreadIndex: s });
            sigParts.push(
              `${pageIdx}@${rect.left.toFixed(2)},${rect.top.toFixed(2)},${rect.width.toFixed(2)},${rect.height.toFixed(2)},${opacity.toFixed(3)}`,
            );
          }
        }
      }
      layoutSignature = sigParts.join("|");
    } else {
      const sigParts: string[] = [mode, isVertical ? "v" : "h"];
      for (let i = 0; i < pageEntries.length; i += 1) {
        const { content, frame } = pageEntries[i];
        const rect = frame.getBoundingClientRect();
        const opacity = parseFloat(getComputedStyle(frame).opacity);
        if (opacity > 0.001 && rectsIntersect(rect, canvasRect)) {
          flatVisiblePages.push({ index: i, content, rect, opacity, spreadIndex: i });
          sigParts.push(
            `${i}@${rect.left.toFixed(2)},${rect.top.toFixed(2)},${rect.width.toFixed(2)},${rect.height.toFixed(2)},${opacity.toFixed(3)}`,
          );
        }
      }
      layoutSignature = sigParts.join("|");
    }

    const sweepLength = isVertical ? mesh.height : mesh.width;
    const hingeSpan = isVertical ? mesh.width : mesh.height;
    const isLandscapeBackwardTurn =
      isLandscape && mode === "curl" && turningIdx !== -1 && landscapeTurnDir === -1;
    let baseCone: ConeParams | null = null;

    if (mode === "curl" && turningIdx !== -1) {
      if (isPointerDragging && centeredRect && centeredRect.width > 0 && centeredRect.height > 0) {
        const rawProgress = activeProgressArray[turningIdx];
        const turnProgress = isLandscapeBackwardTurn ? 1 - rawProgress : rawProgress;
        baseCone = isLandscape
          ? solveSpreadBaseConeParams(turnProgress, sweepLength, hingeSpan)
          : solveBaseConeParams(turnProgress, sweepLength, hingeSpan);
        const solved = solveDragControl(baseCone, turnProgress, centeredRect, isVertical);
        targetConicContribution = solved.conicContribution;
        targetCornerBend = solved.cornerBend;
        if (startedNewTurn) {
          activeConicContribution = targetConicContribution;
          activeCornerBend = targetCornerBend;
        }
      }
      if (!startedNewTurn) {
        activeConicContribution = smoothCurlControl(
          activeConicContribution,
          targetConicContribution,
          dtMs,
          CURL_SMOOTHING_TAU_MS,
          CONIC_CHANGE_EPS,
        );
        activeCornerBend = smoothCurlControl(
          activeCornerBend,
          targetCornerBend,
          dtMs,
          CURL_SMOOTHING_TAU_MS,
          CONIC_CHANGE_EPS,
        );
      }
    }

    const controlsConverging =
      mode === "curl" &&
      turningIdx !== -1 &&
      (Math.abs(targetConicContribution - activeConicContribution) > CONIC_CHANGE_EPS ||
        Math.abs(targetCornerBend - activeCornerBend) > CONIC_CHANGE_EPS);

    const conicChanged =
      Math.abs(activeConicContribution - lastConicContribution) > CONIC_CHANGE_EPS ||
      Math.abs(activeCornerBend - lastCornerBend) > CONIC_CHANGE_EPS;

    const layoutChanged = layoutSignature !== lastLayoutSignature;
    const shouldDraw =
      textureDirty ||
      resizeDirty ||
      lightDirty ||
      zoomDirty ||
      modeChanged ||
      orientationChanged ||
      progressChanged ||
      conicChanged ||
      layoutChanged;

    if (!shouldDraw) {
      if (controlsConverging) {
        scheduleRender();
        lastFrameTimestamp = now;
        return;
      }
      if (settleFramesRemaining > 0) {
        settleFramesRemaining -= 1;
        scheduleRender();
        lastFrameTimestamp = now;
        return;
      }
      lastFrameTimestamp = null;
      return;
    }

    textureDirty = false;
    resizeDirty = false;
    lightDirty = false;
    zoomDirty = false;
    lastMode = mode;
    lastIsVertical = isVertical;
    lastIsLandscape = isLandscape;
    lastConicContribution = activeConicContribution;
    lastCornerBend = activeCornerBend;
    lastLayoutSignature = layoutSignature;
    if (isLandscape) {
      lastSpreadProgress.set(spreadProgressScratch);
    } else {
      lastProgress.set(progressScratch);
    }

    if (progressChanged || layoutChanged) {
      settleFramesRemaining = 2;
      scheduleRender();
    }
    if (controlsConverging) {
      scheduleRender();
    }

    geometrySync.syncBook(book);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(program);
    gl.uniform1i(uPageTex, 0);
    gl.uniform1i(uBackPageTex, 1);
    gl.uniform1f(uPageWidth, mesh.width);
    gl.uniform1f(uPageHeight, mesh.height);
    gl.uniform1f(uVertical, isVertical ? 1 : 0);
    gl.uniform3f(uLightPos, lightPos[0], lightPos[1], lightPos[2]);

    const baseVpMatrix = createPerspectiveViewMatrix(canvasRect.width, canvasRect.height);
    const vpMatrix = isZoomed(zoomPan)
      ? (() => {
          const zoomMatrix = createZoomPanMatrix(
            canvasRect.width,
            canvasRect.height,
            zoomPan.scale,
            zoomPan.panX,
            zoomPan.panY,
          );
          multiplyMat4(zoomMatrix, baseVpMatrix, vpZoomScratch);
          return vpZoomScratch;
        })()
      : baseVpMatrix;

    const renderedPageEls: HTMLElement[] = [];

    if (isLandscape && mode === "curl" && pageEntries.length > 0) {
      const activeSpreadIdx =
        settledIdx !== -1
          ? settledIdx
          : turningIdx !== -1 && (underIdx === -1 || spreadProgressScratch[turningIdx] < 0.5)
            ? turningIdx
            : underIdx;
      const activeSpread = activeSpreadIdx !== -1 ? spreadEntries[activeSpreadIdx] : null;
      const nextVisible: HTMLElement[] = [];

      for (let i = 0; i < pageEntries.length; i += 1) {
        const { content } = pageEntries[i];
        if (activeSpread && i === activeSpread.leftIdx) {
          geometrySync.syncPage(
            content,
            cachedLeftRect,
            canvasRect,
            pageCssWidths[i],
            pageCssHeights[i],
            zoomPan,
          );
          nextVisible.push(content);
        } else if (activeSpread && i === activeSpread.rightIdx) {
          geometrySync.syncPage(
            content,
            cachedRightRect,
            canvasRect,
            pageCssWidths[i],
            pageCssHeights[i],
            zoomPan,
          );
          nextVisible.push(content);
        } else {
          geometrySync.hideElement(content);
        }
      }
      if (nextVisible.length > 0) {
        activeVisiblePageEls = nextVisible;
      }

      const leftModel = createPageModelMatrix(cachedLeftRect, canvasRect, mesh.width, mesh.height);
      const rightModel = createPageModelMatrix(
        cachedRightRect,
        canvasRect,
        mesh.width,
        mesh.height,
      );
      multiplyMat4(vpMatrix, leftModel, leftMvpScratch);
      multiplyMat4(vpMatrix, rightModel, rightMvpScratch);

      if ((isZoomed(zoomPan) || touchPinchSessionActive) && activeSpread) {
        if (activeSpread.leftIdx !== null) {
          const leftContent = pageEntries[activeSpread.leftIdx].content;
          renderedPageEls.push(leftContent);
          const leftTex = textureManager.getTexture(leftContent);
          if (leftTex) {
            drawFlatPageMesh(leftMvpScratch, leftModel, leftTex, 1, 0);
          }
        }
        if (activeSpread.rightIdx !== null) {
          const rightContent = pageEntries[activeSpread.rightIdx].content;
          renderedPageEls.push(rightContent);
          const rightTex = textureManager.getTexture(rightContent);
          if (rightTex) {
            drawFlatPageMesh(rightMvpScratch, rightModel, rightTex, 1, 0);
          }
        }
      } else if (turningIdx !== -1 || underIdx !== -1) {
        const outgoing =
          turningIdx !== -1
            ? spreadEntries[turningIdx]
            : settledIdx !== -1
              ? spreadEntries[settledIdx]
              : null;
        const incoming = underIdx !== -1 ? spreadEntries[underIdx] : null;

        if (outgoing && outgoing.leftIdx !== null) {
          const leftContent = pageEntries[outgoing.leftIdx].content;
          renderedPageEls.push(leftContent);
          const leftTex = textureManager.getTexture(leftContent);
          if (leftTex) {
            drawFlatPageMesh(leftMvpScratch, leftModel, leftTex, 1, -0.002);
          }
        }
        if (incoming && incoming.rightIdx !== null) {
          const rightContent = pageEntries[incoming.rightIdx].content;
          renderedPageEls.push(rightContent);
          const rightTex = textureManager.getTexture(rightContent);
          if (rightTex) {
            drawFlatPageMesh(rightMvpScratch, rightModel, rightTex, 1, -0.002);
          }
        }
        if (turningIdx !== -1 && outgoing && outgoing.rightIdx !== null) {
          const frontContent = pageEntries[outgoing.rightIdx].content;
          renderedPageEls.push(frontContent);
          const frontTex = textureManager.getTexture(frontContent);
          const backContent =
            incoming && incoming.leftIdx !== null ? pageEntries[incoming.leftIdx].content : null;
          if (backContent) {
            renderedPageEls.push(backContent);
          }
          const backTex = backContent ? textureManager.getTexture(backContent) : null;
          if (frontTex) {
            const rawP = spreadProgressScratch[turningIdx];
            const p = isLandscapeBackwardTurn ? 1 - rawP : rawP;
            const resolvedBase = baseCone ?? solveSpreadBaseConeParams(p, sweepLength, hingeSpan);
            const { theta, Ay, rho } = coneParamsFromBase(
              resolvedBase,
              p,
              sweepLength,
              activeCornerBend,
            );
            drawCurledPageMesh(
              rightMvpScratch,
              rightModel,
              frontTex,
              1,
              theta,
              Ay,
              rho,
              activeConicContribution,
              spreadCylKappaFromBase(resolvedBase, p, hingeSpan),
              0,
              backTex,
              isLandscapeBackwardTurn ? 1 : 0,
            );
          }
        }
      } else if (settledIdx !== -1) {
        const settledSpread = spreadEntries[settledIdx];
        if (settledSpread.leftIdx !== null) {
          const leftContent = pageEntries[settledSpread.leftIdx].content;
          renderedPageEls.push(leftContent);
          const leftTex = textureManager.getTexture(leftContent);
          if (leftTex) {
            drawFlatPageMesh(leftMvpScratch, leftModel, leftTex, 1, 0);
          }
        }
        if (settledSpread.rightIdx !== null) {
          const rightContent = pageEntries[settledSpread.rightIdx].content;
          renderedPageEls.push(rightContent);
          const rightTex = textureManager.getTexture(rightContent);
          if (rightTex) {
            drawFlatPageMesh(rightMvpScratch, rightModel, rightTex, 1, 0);
          }
        }
      }
    } else if (mode === "curl" && centeredRect) {
      const activeIdx =
        settledIdx !== -1
          ? settledIdx
          : turningIdx !== -1 && (underIdx === -1 || progressScratch[turningIdx] < 0.5)
            ? turningIdx
            : underIdx;
      if (activeIdx !== -1) {
        activeVisiblePageEls = [pageEntries[activeIdx].content];
      }

      for (let i = 0; i < pageEntries.length; i += 1) {
        const { content } = pageEntries[i];
        if (i === activeIdx) {
          geometrySync.syncPage(
            content,
            centeredRect,
            canvasRect,
            pageCssWidths[i],
            pageCssHeights[i],
            zoomPan,
          );
        } else {
          geometrySync.hideElement(content);
        }
      }

      const centeredModel = createPageModelMatrix(
        centeredRect,
        canvasRect,
        mesh.width,
        mesh.height,
      );
      multiplyMat4(vpMatrix, centeredModel, mvpScratch);

      if ((isZoomed(zoomPan) || touchPinchSessionActive) && activeIdx !== -1) {
        const activeContent = pageEntries[activeIdx].content;
        renderedPageEls.push(activeContent);
        const activeTex = textureManager.getTexture(activeContent);
        if (activeTex) {
          drawFlatPageMesh(mvpScratch, centeredModel, activeTex, 1, 0);
        }
      } else if (turningIdx !== -1 || underIdx !== -1) {
        const baseIdx = underIdx !== -1 ? underIdx : settledIdx;
        if (baseIdx !== -1) {
          const baseContent = pageEntries[baseIdx].content;
          renderedPageEls.push(baseContent);
          const baseTex = textureManager.getTexture(baseContent);
          if (baseTex) {
            drawFlatPageMesh(mvpScratch, centeredModel, baseTex, 1, -0.002);
          }
        }
        if (turningIdx !== -1) {
          const turnContent = pageEntries[turningIdx].content;
          renderedPageEls.push(turnContent);
          const turnTex = textureManager.getTexture(turnContent);
          if (turnTex) {
            const p = progressScratch[turningIdx];
            const resolvedBase = baseCone ?? solveBaseConeParams(p, sweepLength, hingeSpan);
            const { theta, Ay, rho } = coneParamsFromBase(
              resolvedBase,
              p,
              sweepLength,
              activeCornerBend,
            );
            drawCurledPageMesh(
              mvpScratch,
              centeredModel,
              turnTex,
              turnOpacity(p),
              theta,
              Ay,
              rho,
              activeConicContribution,
              cylKappaFromBase(resolvedBase, p, sweepLength, hingeSpan),
              0,
            );
          }
        }
      } else if (settledIdx !== -1) {
        const settledContent = pageEntries[settledIdx].content;
        renderedPageEls.push(settledContent);
        const settledTex = textureManager.getTexture(settledContent);
        if (settledTex) {
          drawFlatPageMesh(mvpScratch, centeredModel, settledTex, 1, 0);
        }
      }
    } else {
      let bestSpreadIndex = -1;
      let minAbsProgress = Number.POSITIVE_INFINITY;
      for (const entry of flatVisiblePages) {
        const absP = Math.abs(activeProgressArray[entry.spreadIndex]);
        if (absP < minAbsProgress) {
          minAbsProgress = absP;
          bestSpreadIndex = entry.spreadIndex;
        }
      }
      if (bestSpreadIndex !== -1) {
        const closest = flatVisiblePages
          .filter((entry) => entry.spreadIndex === bestSpreadIndex)
          .map((entry) => entry.content);
        if (closest.length > 0) {
          activeVisiblePageEls = closest;
        }
      }

      const visibleSet = new Set(flatVisiblePages.map((entry) => entry.index));
      for (let i = 0; i < pageEntries.length; i += 1) {
        if (!visibleSet.has(i)) {
          geometrySync.hideElement(pageEntries[i].content);
        }
      }

      for (const { index, content, rect } of flatVisiblePages) {
        geometrySync.syncPage(
          content,
          rect,
          canvasRect,
          pageCssWidths[index],
          pageCssHeights[index],
          zoomPan,
        );
      }

      for (let i = flatVisiblePages.length - 1; i >= 0; i -= 1) {
        const { content, rect, opacity } = flatVisiblePages[i];
        renderedPageEls.push(content);
        const texture = textureManager.getTexture(content);
        if (!texture) {
          continue;
        }
        const modelMatrix = createPageModelMatrix(rect, canvasRect, mesh.width, mesh.height);
        multiplyMat4(vpMatrix, modelMatrix, mvpScratch);
        drawFlatPageMesh(mvpScratch, modelMatrix, texture, opacity, 0);
      }
    }

    syncRenderedAnimatedPages(renderedPageEls);
    notifyActivePages();
    gl.bindVertexArray(null);
    lastFrameTimestamp = rafId !== null ? now : null;
  }

  function scheduleRender(): void {
    if (disposed || rafId !== null) {
      return;
    }
    rafId = requestAnimationFrame(renderFrame);
  }

  function onPaint(event: Event): void {
    const paintEvent = event as CanvasPaintEvent;
    refreshAnimatedPageRegistry();
    const forceElements = animatedRefresher.onPaintEvent(paintEvent.changedElements);
    const uploaded = textureManager.syncOnPaint(
      paintEvent.changedElements,
      needsResizeTextureCheck,
      {
        elements: isZoomed(zoomPan) ? activeVisiblePageEls : [],
        scale: zoomPan.scale,
      },
      forceElements,
    );
    needsResizeTextureCheck = false;
    if (uploaded > 0) {
      textureDirty = true;
    }
    syncRenderedAnimatedPages(lastRenderedPageEls);
    scheduleRender();
  }

  function getCenteredPageRect(): DOMRect {
    if (
      layoutCacheDirty ||
      cachedCanvasRect.width <= 0 ||
      cachedCanvasRect.height <= 0 ||
      (pageEntries.length > 0 && (cachedSampleRect.width <= 0 || cachedSampleRect.height <= 0))
    ) {
      refreshLayoutMetrics();
    }
    return isLandscapeSpreadActive() ? cachedRightRect : cachedCenteredRect;
  }

  function solveDragControl(
    baseCone: ConeParams,
    p: number,
    pageRect: { readonly width: number; readonly height: number },
    vertical: boolean,
  ) {
    if (vertical) {
      const grabU = (1 - grabNormY) * mesh.height;
      const grabV = (1 - grabNormX) * mesh.width;
      const deltaV =
        pageRect.width > 0
          ? ((grabStartClientX - activePointerClientX) / pageRect.width) * mesh.width
          : 0;
      return solveVerticalCurlControlFromBase(
        baseCone,
        p,
        grabU,
        grabV,
        deltaV,
        mesh.height,
        mesh.width,
      );
    }
    const deltaYUp =
      pageRect.height > 0 ? (grabStartClientY - activePointerClientY) / pageRect.height : 0;
    return solveVerticalCurlControlFromBase(
      baseCone,
      p,
      grabNormX * mesh.width,
      grabNormY * mesh.height,
      deltaYUp,
      mesh.width,
      mesh.height,
    );
  }

  function beginDrag(clientX: number, clientY: number): void {
    const pageRect = getCenteredPageRect();
    const landscape = isLandscapeSpreadActive();
    const vertical = !landscape && isVerticalLayoutActive();
    isPointerDragging = true;
    grabStartClientX = clientX;
    grabStartClientY = clientY;
    activePointerClientX = clientX;
    activePointerClientY = clientY;
    grabNormX =
      pageRect.width > 0
        ? Math.min(
            1,
            Math.max(
              0,
              landscape
                ? Math.abs(clientX - pageRect.left) / pageRect.width
                : (clientX - pageRect.left) / pageRect.width,
            ),
          )
        : 1;
    grabNormY =
      pageRect.height > 0
        ? Math.min(1, Math.max(0, 1 - (clientY - pageRect.top) / pageRect.height))
        : 0;

    const initialConic = vertical
      ? pointerXToConicContribution(clientX, pageRect.left, pageRect.width)
      : pointerYToConicContribution(clientY, pageRect.top, pageRect.height);
    if (activeTurnPage !== -1) {
      scheduleRender();
    } else {
      pendingConicContribution = initialConic;
      pendingCornerBend = 0;
      pendingConicTimestamp = performance.now();
    }
  }

  function moveDrag(clientX: number, clientY: number): void {
    activePointerClientX = clientX;
    activePointerClientY = clientY;
    if (activeTurnPage !== -1) {
      scheduleRender();
    } else {
      const pageRect = getCenteredPageRect();
      const vertical = isVerticalLayoutActive();
      const sweepLength = vertical ? mesh.height : mesh.width;
      const hingeSpan = vertical ? mesh.width : mesh.height;
      const solved = solveDragControl(
        solveBaseConeParams(0, sweepLength, hingeSpan),
        0,
        pageRect,
        vertical,
      );
      pendingConicContribution = solved.conicContribution;
      pendingCornerBend = solved.cornerBend;
      pendingConicTimestamp = performance.now();
    }
  }

  function endDrag(): void {
    if (!isPointerDragging) {
      return;
    }
    isPointerDragging = false;
    activePointerId = null;
    activeTouchId = null;
    if (
      activeTurnPage !== -1 &&
      (Math.abs(targetConicContribution - activeConicContribution) > CONIC_CHANGE_EPS ||
        Math.abs(targetCornerBend - activeCornerBend) > CONIC_CHANGE_EPS)
    ) {
      scheduleRender();
    }
  }

  function isInteractiveTarget(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest("a, button") !== null;
  }

  function tryHandleDoubleTap(
    clientX: number,
    clientY: number,
    pointerType: string,
    target: EventTarget | null,
  ): void {
    if (isInteractiveTarget(target)) {
      lastTapTime = 0;
      return;
    }
    const now = performance.now();
    const isMatch =
      lastTapTime > 0 &&
      now - lastTapTime <= DOUBLE_TAP_MAX_DELAY_MS &&
      lastTapPointerType === pointerType &&
      Math.hypot(clientX - lastTapX, clientY - lastTapY) <= DOUBLE_TAP_MAX_DIST_PX;
    if (isMatch) {
      lastTapTime = 0;
      const bounds = getZoomBounds();
      const focalX = clientX - cachedCanvasRect.left;
      const focalY = clientY - cachedCanvasRect.top;
      setZoomPan(toggleDoubleTapZoom(zoomPan, focalX, focalY, bounds));
      scheduleZoomTextureRefresh(true);
      return;
    }
    lastTapTime = now;
    lastTapX = clientX;
    lastTapY = clientY;
    lastTapPointerType = pointerType;
  }

  function armClickSuppression(): void {
    suppressNextClick = true;
    if (suppressClickTimer !== null) {
      window.clearTimeout(suppressClickTimer);
    }
    suppressClickTimer = window.setTimeout(() => {
      suppressClickTimer = null;
      suppressNextClick = false;
    }, 0);
  }

  function clearTouchPointers(): void {
    for (const [id, info] of activePointers) {
      if (info.pointerType === "touch") {
        activePointers.delete(id);
      }
    }
  }

  function onPointerDown(event: PointerEvent): void {
    if (touchPinchSessionActive && event.pointerType === "touch") {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    activePointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      pointerType: event.pointerType,
    });
    if (activePointers.size >= 2) {
      endDrag();
      wasPinchGesture = true;
      lastTapTime = 0;
      const iterator = activePointers.values();
      const first = iterator.next().value;
      const second = iterator.next().value;
      if (first && second) {
        pinchPrevDistance = Math.hypot(second.x - first.x, second.y - first.y);
        pinchPrevMidX = (first.x + second.x) * 0.5;
        pinchPrevMidY = (first.y + second.y) * 0.5;
      }
      syncBookZoomClass();
      return;
    }

    panLastX = event.clientX;
    panLastY = event.clientY;
    panMovedDistance = 0;
    suppressNextClick = false;

    if (isZoomed(zoomPan)) {
      syncBookZoomClass();
      return;
    }

    activePointerId = event.pointerId;
    if (event.pointerType !== "touch") {
      activeTouchId = null;
    }
    beginDrag(event.clientX, event.clientY);
  }

  function onPointerMove(event: PointerEvent): void {
    if (touchPinchSessionActive && event.pointerType === "touch") {
      return;
    }
    const tracked = activePointers.get(event.pointerId);
    if (tracked) {
      tracked.x = event.clientX;
      tracked.y = event.clientY;

      if (activePointers.size >= 2) {
        const iterator = activePointers.values();
        const first = iterator.next().value;
        const second = iterator.next().value;
        if (first && second) {
          const dist = Math.hypot(second.x - first.x, second.y - first.y);
          const midX = (first.x + second.x) * 0.5;
          const midY = (first.y + second.y) * 0.5;
          if (pinchPrevDistance > 1 && dist > 1) {
            const bounds = getZoomBounds();
            const focalX = pinchPrevMidX - cachedCanvasRect.left;
            const focalY = pinchPrevMidY - cachedCanvasRect.top;
            const moveX = midX - pinchPrevMidX;
            const moveY = midY - pinchPrevMidY;
            const nextScale = zoomPan.scale * (dist / pinchPrevDistance);
            setZoomPan(zoomAtPoint(zoomPan, nextScale, focalX, focalY, bounds, moveX, moveY));
          }
          pinchPrevDistance = dist;
          pinchPrevMidX = midX;
          pinchPrevMidY = midY;
        }
        return;
      }

      if (isZoomed(zoomPan)) {
        if (event.pointerType === "mouse" && event.buttons === 0) {
          activePointers.delete(event.pointerId);
          setZoomPan(snapZoomOnRelease(zoomPan, getZoomBounds()));
          return;
        }
        const dx = event.clientX - panLastX;
        const dy = event.clientY - panLastY;
        panLastX = event.clientX;
        panLastY = event.clientY;
        panMovedDistance += Math.hypot(dx, dy);
        setZoomPan(panBy(zoomPan, dx, dy, getZoomBounds()));
        return;
      }

      panMovedDistance += Math.hypot(event.clientX - panLastX, event.clientY - panLastY);
      panLastX = event.clientX;
      panLastY = event.clientY;
    }

    if (activePointerId !== event.pointerId) {
      return;
    }
    if (event.pointerType === "mouse" && event.buttons === 0) {
      endDrag();
      return;
    }
    moveDrag(event.clientX, event.clientY);
  }

  function onPointerFinish(event: PointerEvent, isCancel: boolean): void {
    if (touchPinchSessionActive && event.pointerType === "touch") {
      activePointers.delete(event.pointerId);
      return;
    }
    const hadPointer = activePointers.delete(event.pointerId);
    if (hadPointer) {
      if (activePointers.size === 1 && wasPinchGesture) {
        const remaining = activePointers.values().next().value;
        if (remaining) {
          panLastX = remaining.x;
          panLastY = remaining.y;
        }
        syncBookZoomClass();
        return;
      }

      if (activePointers.size === 0) {
        if (wasPinchGesture) {
          wasPinchGesture = false;
          setZoomPan(snapZoomOnRelease(zoomPan, getZoomBounds()));
          scheduleZoomTextureRefresh(true);
          return;
        }
        if (isZoomed(zoomPan)) {
          if (panMovedDistance > PAN_CLICK_SUPPRESS_PX) {
            armClickSuppression();
          } else if (!isCancel) {
            tryHandleDoubleTap(event.clientX, event.clientY, event.pointerType, event.target);
          }
          setZoomPan(snapZoomOnRelease(zoomPan, getZoomBounds()));
          return;
        }
        if (!isCancel && panMovedDistance <= PAN_CLICK_SUPPRESS_PX) {
          tryHandleDoubleTap(event.clientX, event.clientY, event.pointerType, event.target);
        }
      }
    }

    if (activePointerId !== event.pointerId) {
      return;
    }
    if (isCancel && event.pointerType === "touch" && activeTouchId !== null) {
      activePointerId = null;
      return;
    }
    endDrag();
  }

  function onPointerUp(event: PointerEvent): void {
    onPointerFinish(event, false);
  }

  function onPointerCancel(event: PointerEvent): void {
    onPointerFinish(event, true);
  }

  function onBookClick(event: MouseEvent): void {
    if (!suppressNextClick) {
      return;
    }
    suppressNextClick = false;
    if (suppressClickTimer !== null) {
      window.clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  function onWindowWheel(event: WheelEvent): void {
    if (!event.ctrlKey) {
      return;
    }
    event.preventDefault();
    const bounds = getZoomBounds();
    const focalX = event.clientX - cachedCanvasRect.left;
    const focalY = event.clientY - cachedCanvasRect.top;
    setZoomPan(applyWheelZoom(zoomPan, event.deltaY, focalX, focalY, bounds));
    scheduleZoomTextureRefresh(false);
    if (wheelSnapTimer !== null) {
      window.clearTimeout(wheelSnapTimer);
    }
    wheelSnapTimer = window.setTimeout(() => {
      wheelSnapTimer = null;
      setZoomPan(snapZoomOnRelease(zoomPan, getZoomBounds()));
      scheduleZoomTextureRefresh(true);
    }, WHEEL_SNAP_DELAY_MS);
  }

  function onTouchStart(event: TouchEvent): void {
    if (event.touches.length >= 2) {
      if (event.cancelable) {
        event.preventDefault();
      }
      endDrag();
      clearTouchPointers();
      lastTapTime = 0;
      touchPinchSessionActive = true;
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      pinchPrevDistance = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      pinchPrevMidX = (t0.clientX + t1.clientX) * 0.5;
      pinchPrevMidY = (t0.clientY + t1.clientY) * 0.5;
      syncBookZoomClass();
      return;
    }
    if (touchPinchSessionActive || isZoomed(zoomPan)) {
      return;
    }
    if (activeTouchId !== null || event.changedTouches.length === 0) {
      return;
    }
    const touch = event.changedTouches[0];
    activeTouchId = touch.identifier;
    if (!isPointerDragging) {
      beginDrag(touch.clientX, touch.clientY);
    }
  }

  function onTouchMove(event: TouchEvent): void {
    if (event.touches.length >= 2) {
      if (event.cancelable) {
        event.preventDefault();
      }
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;
      if (!touchPinchSessionActive) {
        touchPinchSessionActive = true;
        endDrag();
        clearTouchPointers();
        lastTapTime = 0;
        pinchPrevDistance = dist;
        pinchPrevMidX = midX;
        pinchPrevMidY = midY;
        syncBookZoomClass();
        return;
      }
      if (pinchPrevDistance > 1 && dist > 1) {
        const bounds = getZoomBounds();
        const focalX = pinchPrevMidX - cachedCanvasRect.left;
        const focalY = pinchPrevMidY - cachedCanvasRect.top;
        const moveX = midX - pinchPrevMidX;
        const moveY = midY - pinchPrevMidY;
        const nextScale = zoomPan.scale * (dist / pinchPrevDistance);
        setZoomPan(zoomAtPoint(zoomPan, nextScale, focalX, focalY, bounds, moveX, moveY));
        scheduleZoomTextureRefresh(false);
      }
      pinchPrevDistance = dist;
      pinchPrevMidX = midX;
      pinchPrevMidY = midY;
      return;
    }
    if (touchPinchSessionActive && event.touches.length === 1) {
      if (event.cancelable) {
        event.preventDefault();
      }
      if (isZoomed(zoomPan)) {
        const touch = event.touches[0];
        const dx = touch.clientX - panLastX;
        const dy = touch.clientY - panLastY;
        panLastX = touch.clientX;
        panLastY = touch.clientY;
        panMovedDistance += Math.hypot(dx, dy);
        setZoomPan(panBy(zoomPan, dx, dy, getZoomBounds()));
      }
      return;
    }
    if (isZoomed(zoomPan)) {
      return;
    }
    if (activeTouchId === null || activePointerId !== null) {
      return;
    }
    for (let i = 0; i < event.changedTouches.length; i += 1) {
      const touch = event.changedTouches[i];
      if (touch.identifier === activeTouchId) {
        moveDrag(touch.clientX, touch.clientY);
        return;
      }
    }
  }

  function onTouchEndOrCancel(event: TouchEvent): void {
    if (touchPinchSessionActive) {
      if (event.touches.length >= 2) {
        const t0 = event.touches[0];
        const t1 = event.touches[1];
        pinchPrevDistance = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        pinchPrevMidX = (t0.clientX + t1.clientX) * 0.5;
        pinchPrevMidY = (t0.clientY + t1.clientY) * 0.5;
        return;
      }
      if (event.touches.length === 1) {
        panLastX = event.touches[0].clientX;
        panLastY = event.touches[0].clientY;
        pinchPrevDistance = 0;
        syncBookZoomClass();
        return;
      }
      touchPinchSessionActive = false;
      pinchPrevDistance = 0;
      setZoomPan(snapZoomOnRelease(zoomPan, getZoomBounds()));
      scheduleZoomTextureRefresh(true);
      return;
    }
    if (activeTouchId === null) {
      return;
    }
    for (let i = 0; i < event.changedTouches.length; i += 1) {
      if (event.changedTouches[i].identifier === activeTouchId) {
        endDrag();
        return;
      }
    }
  }

  function onNonPointerNavigation(): void {
    if (!isPointerDragging && activePointerId === null && activeTouchId === null) {
      pendingConicContribution = null;
      pendingCornerBend = 0;
    }
  }

  function onOrientationChange(): void {
    activeTurnPage = -1;
    pendingConicContribution = null;
    pendingCornerBend = 0;
    layoutCacheDirty = true;
    resizeDirty = true;
    canvas.requestPaint?.();
    scheduleRender();
  }

  updateCanvasSize();

  const resizeObserver = new ResizeObserver(() => {
    layoutCacheDirty = true;
    if (updateCanvasSize()) {
      canvas.requestPaint?.();
    }
    scheduleRender();
  });
  resizeObserver.observe(canvas);
  function onVisibilityChange(): void {
    animatedRefresher.onVisibilityChange();
  }

  portraitMediaQuery.addEventListener("change", onOrientationChange);
  document.addEventListener("visibilitychange", onVisibilityChange);
  canvas.addEventListener("paint", onPaint);
  book.addEventListener("pointerdown", onPointerDown, { passive: true });
  book.addEventListener("click", onBookClick, true);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerCancel, { passive: true });
  book.addEventListener("touchstart", onTouchStart, { passive: false });
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("touchend", onTouchEndOrCancel, { passive: true });
  window.addEventListener("touchcancel", onTouchEndOrCancel, { passive: true });
  book.addEventListener("wheel", onNonPointerNavigation, { passive: true });
  window.addEventListener("wheel", onWindowWheel, { passive: false });
  window.addEventListener("keydown", onNonPointerNavigation, { passive: true });

  canvas.requestPaint?.();
  scheduleRender();

  return {
    setLightPos(pos) {
      if (!Number.isFinite(pos[0]) || !Number.isFinite(pos[1]) || !Number.isFinite(pos[2])) {
        return;
      }
      if (
        Math.abs(pos[0] - lightPos[0]) <= LIGHT_CHANGE_EPS &&
        Math.abs(pos[1] - lightPos[1]) <= LIGHT_CHANGE_EPS &&
        Math.abs(pos[2] - lightPos[2]) <= LIGHT_CHANGE_EPS
      ) {
        return;
      }
      lightPos = [pos[0], pos[1], pos[2]];
      lightDirty = true;
      scheduleRender();
    },

    getLightPos() {
      return lightPos;
    },

    resetZoom() {
      touchPinchSessionActive = false;
      wasPinchGesture = false;
      activePointers.clear();
      pinchPrevDistance = 0;
      if (wheelSnapTimer !== null) {
        window.clearTimeout(wheelSnapTimer);
        wheelSnapTimer = null;
      }
      if (isZoomed(zoomPan)) {
        setZoomPan(IDENTITY_ZOOM_PAN);
        scheduleZoomTextureRefresh(true);
      } else {
        syncBookZoomClass();
      }
    },

    requestSync() {
      layoutCacheDirty = true;
      canvas.requestPaint?.();
      scheduleRender();
    },

    dispose() {
      disposed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (wheelSnapTimer !== null) {
        window.clearTimeout(wheelSnapTimer);
        wheelSnapTimer = null;
      }
      if (suppressClickTimer !== null) {
        window.clearTimeout(suppressClickTimer);
        suppressClickTimer = null;
      }
      if (zoomRasterTimer !== null) {
        window.clearTimeout(zoomRasterTimer);
        zoomRasterTimer = null;
      }
      book.classList.remove("book--zoomed");
      animatedRefresher.dispose();
      resizeObserver.disconnect();
      portraitMediaQuery.removeEventListener("change", onOrientationChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("paint", onPaint);
      book.removeEventListener("pointerdown", onPointerDown);
      book.removeEventListener("click", onBookClick, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      book.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEndOrCancel);
      window.removeEventListener("touchcancel", onTouchEndOrCancel);
      book.removeEventListener("wheel", onNonPointerNavigation);
      window.removeEventListener("wheel", onWindowWheel);
      window.removeEventListener("keydown", onNonPointerNavigation);
      textureManager.dispose();
      mesh.dispose();
      flatMesh.dispose();
      gl.deleteProgram(program);
    },
  };
}
