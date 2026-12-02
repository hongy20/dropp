import type { DrawableCanvasElement, HtmlInCanvasWebGL2Context } from "./types";

export const MAX_ZOOM_TEXTURE_DIM = 4096;

export interface ZoomRasterTarget {
  readonly elements: ReadonlyArray<HTMLElement>;
  readonly scale: number;
}

interface PageTextureEntry {
  texture: WebGLTexture;
  width: number;
  height: number;
  zoomScale: number;
  uploaded: boolean;
}

export interface PageTextureManager {
  syncOnPaint(
    changedElements: ReadonlyArray<Element> | undefined,
    checkResize: boolean,
    zoomTarget?: ZoomRasterTarget,
    forceElements?: ReadonlyArray<HTMLElement>,
  ): number;
  getTexture(el: HTMLElement): WebGLTexture | null;
  dispose(): void;
}

/**
 * Computes scaled texture dimensions for a zoomed page while capping the longest edge
 * at `maxDim` and preserving exact aspect ratio.
 */
export function computeZoomedTextureSize(
  defaultWidth: number,
  defaultHeight: number,
  zoomScale: number,
  maxDim = MAX_ZOOM_TEXTURE_DIM,
): { readonly width: number; readonly height: number } {
  const safeMax = Number.isFinite(maxDim) && maxDim > 0 ? Math.floor(maxDim) : MAX_ZOOM_TEXTURE_DIM;
  const baseW = Math.min(safeMax, Math.max(1, Math.ceil(defaultWidth)));
  const baseH = Math.min(safeMax, Math.max(1, Math.ceil(defaultHeight)));
  if (!Number.isFinite(zoomScale) || zoomScale <= 1) {
    return { width: baseW, height: baseH };
  }
  const rawW = baseW * zoomScale;
  const rawH = baseH * zoomScale;
  const clampRatio = Math.min(1, safeMax / Math.max(rawW, rawH));
  return {
    width: Math.max(1, Math.round(rawW * clampRatio)),
    height: Math.max(1, Math.round(rawH * clampRatio)),
  };
}

/**
 * Manages one WebGL2 texture per `.page__content`, uploading strictly inside `paint` events.
 */
export function createPageTextureManager(
  canvas: DrawableCanvasElement,
  gl: HtmlInCanvasWebGL2Context,
  pages: ReadonlyArray<HTMLElement>,
): PageTextureManager {
  const entries = new Map<HTMLElement, PageTextureEntry>();
  const glMaxTexSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || MAX_ZOOM_TEXTURE_DIM;
  const maxZoomDim = Math.min(glMaxTexSize, MAX_ZOOM_TEXTURE_DIM);

  function createConfiguredTexture(): WebGLTexture {
    const texture = gl.createTexture();
    if (!texture) {
      throw new Error("Failed to allocate WebGL2 page texture");
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  return {
    syncOnPaint(changedElements, checkResize, zoomTarget, forceElements) {
      const changedSet = new Set(changedElements ?? []);
      const forceSet = forceElements && forceElements.length > 0 ? new Set(forceElements) : null;
      const zoomSet =
        zoomTarget && zoomTarget.scale > 1 && zoomTarget.elements.length > 0
          ? new Set(zoomTarget.elements)
          : null;
      let pixelStoreConfigured = false;
      let uploadedCount = 0;

      for (const el of pages) {
        let entry = entries.get(el);
        const isChanged = changedSet.has(el) || (forceSet?.has(el) ?? false);
        const desiredScale = zoomSet?.has(el) ? (zoomTarget?.scale ?? 1) : 1;
        const zoomScaleChanged =
          entry !== undefined && Math.abs(entry.zoomScale - desiredScale) > 0.05;
        const needsCheck = !entry?.uploaded || isChanged || checkResize || zoomScaleChanged;
        if (!needsCheck) {
          continue;
        }

        const size = canvas.getElementImageDefaultSize(el);
        const defaultW = Math.ceil(size.width);
        const defaultH = Math.ceil(size.height);
        if (defaultW <= 0 || defaultH <= 0) {
          continue;
        }

        const { width, height } = computeZoomedTextureSize(
          defaultW,
          defaultH,
          desiredScale,
          maxZoomDim,
        );

        if (entry?.uploaded && !isChanged && entry.width === width && entry.height === height) {
          entry.zoomScale = desiredScale;
          continue;
        }

        if (!pixelStoreConfigured) {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
          pixelStoreConfigured = true;
        }

        const isNew = !entry;
        if (!entry) {
          entry = {
            texture: createConfiguredTexture(),
            width: 0,
            height: 0,
            zoomScale: 1,
            uploaded: false,
          };
          entries.set(el, entry);
        } else {
          gl.bindTexture(gl.TEXTURE_2D, entry.texture);
        }

        if (isNew || entry.width !== width || entry.height !== height) {
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            width,
            height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null,
          );
          entry.width = width;
          entry.height = height;
        }

        if (width !== defaultW || height !== defaultH) {
          gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el, { width, height });
        } else {
          gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el);
        }
        entry.zoomScale = desiredScale;
        entry.uploaded = true;
        uploadedCount += 1;
      }

      return uploadedCount;
    },

    getTexture(el) {
      return entries.get(el)?.texture ?? null;
    },

    dispose() {
      for (const entry of entries.values()) {
        gl.deleteTexture(entry.texture);
      }
      entries.clear();
    },
  };
}
