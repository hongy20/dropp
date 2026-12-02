export interface SpreadPair {
  readonly leftPageIndex: number | null;
  readonly rightPageIndex: number | null;
}

export interface LandscapeSpreadRects {
  readonly leftRect: DOMRect;
  readonly rightRect: DOMRect;
  readonly spreadRect: DOMRect;
}

/**
 * Groups `0..pageCount - 1` into physical magazine spreads:
 * `[null, 0]`, `[1, 2]`, ..., ending with `[N - 1, null]` for even `N`
 * or `[N - 2, N - 1]` for odd `N`.
 */
export function buildSpreadPairs(pageCount: number): ReadonlyArray<SpreadPair> {
  if (!Number.isFinite(pageCount) || pageCount <= 0) {
    return [];
  }
  const total = Math.floor(pageCount);
  const spreads: SpreadPair[] = [{ leftPageIndex: null, rightPageIndex: 0 }];
  for (let i = 1; i < total; i += 2) {
    spreads.push({
      leftPageIndex: i,
      rightPageIndex: i + 1 < total ? i + 1 : null,
    });
  }
  return spreads;
}

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  if (typeof DOMRect === "function") {
    return new DOMRect(left, top, width, height);
  }
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON() {
      return { x: left, y: top, left, top, width, height };
    },
  };
}

/**
 * Computes pixel-aligned left half, right half, and full spread rects centered
 * around the canvas spine (`canvasRect.left + canvasRect.width / 2`).
 */
export function computeLandscapeSpreadRects(
  canvasRect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  },
  pageWidth: number,
  pageHeight: number,
): LandscapeSpreadRects {
  const spineX = canvasRect.left + canvasRect.width * 0.5;
  const top = canvasRect.top + (canvasRect.height - pageHeight) * 0.5;
  return {
    leftRect: makeRect(spineX - pageWidth, top, pageWidth, pageHeight),
    rightRect: makeRect(spineX, top, pageWidth, pageHeight),
    spreadRect: makeRect(spineX - pageWidth, top, pageWidth * 2, pageHeight),
  };
}
