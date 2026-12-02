# Design

## Context

See [proposal.md](proposal.md). Currently `reader.html` renders all pages at fixed `1x` scale inside a CSS scroll-snap `.book` container overlaid by `<canvas content="drawable">` with WebGL2 hit-test sync via `canvas.updateElementGeometry`.

## Goals / Non-Goals

**Goals:**

- Smooth 2-finger pinch (Pointer Events), `Ctrl+wheel`, and double-tap / double-click zoom in `[1, 4]` with focal-point anchoring.
- Lock page turning while `scale > 1`, snap to `scale = 1` when released at `<= 1.08`, and clamp pan offsets strictly to visible page bounds.
- Suppress native browser pinch/Ctrl-wheel zoom on `reader.html` without disabling zoom on `index.html` or `settings.html`.

**Non-Goals:**

- Replacing native CSS `scroll-snap` for page turning at `scale === 1`.
- Pinch-zooming on `index.html` or `settings.html`.

## Decisions

1. **Pure unit-tested zoom/pan state machine (`src/gl/zoomPan.ts`)**:
   - Store `{ scale, panX, panY }` with `MIN_SCALE = 1`, `MAX_SCALE = 4`, `SNAP_TO_ONE_THRESHOLD = 1.08`.
   - Compute focal-point zoom adjustments so the point under the pinch midpoint or cursor remains stationary during zoom.
   - Clamp `(panX, panY)` to `maxPanX = Math.max(0, (contentWidth * scale - viewportWidth) * 0.5)` and `maxPanY = Math.max(0, (contentHeight * scale - viewportHeight) * 0.5)` (adding a tiny safe edge margin only if needed so centered pages at low zoom never drift offscreen).
2. **Scroll-lock & browser-zoom suppression on `reader.html`**:
   - At `scale === 1`, set `touch-action: pan-x` on `.book` (and `touch-action: pan-y` in portrait vertical layout) so single-finger native page-turn scrolling works without browser pinch-zoom interference.
   - Handle 2-finger touch pinch via scoped `TouchEvent` listeners (`touchstart`/`touchmove` calling `preventDefault()` strictly when `event.touches.length >= 2` or during an active pinch session) alongside Pointer Events for desktop/pan/double-tap, and engage `.book--zoomed` (`overflow: hidden; touch-action: none;`) immediately on 2-finger pinch start or whenever `scale > 1`.
   - Register a non-passive `wheel` listener on `window` calling `event.preventDefault()` **only** when `event.ctrlKey` is true (trackpad pinch), and add `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">` solely on `reader.html`.
3. **WebGL camera/MVP, crisp zoomed re-rasterization & `geometrySync` integration**:
   - Compose the zoom/pan scale and translation into the WebGL projection/view matrix in `src/gl/camera.ts` and apply the matching affine scale+translate to the DOM rect passed to `geometrySync.syncPage(...)` so SVG `<a>` links and `.page__badge` remain accurately clickable while zoomed.
   - Re-rasterize only the active visible zoomed page texture inside `paint` events using `texElementSubImage2D(..., { width, height })` scaled by `zoomScale` (capped at `min(MAX_TEXTURE_SIZE, 4096)`) and raise canvas DPR cap to `3`, returning to default `1x` resolution on reset to `scale = 1`.
   - Note: update `AGENTS.md` to document this scoped zoom/pan exception alongside the existing `pointerdown`/`pointermove` curl rule.

## Risks / Trade-offs

- **Texture memory at 4x zoom** → Re-rasterize only the active visible page texture (debounced during continuous pinch/wheel and immediate on release/double-tap) capped at `4096px` longest edge (`MAX_TEXTURE_SIZE`), while returning to `1x` default resolution when snapped back to `scale = 1`.
- **Two-finger pinch conflicting with initial native swipe on mobile** → Setting `touch-action: pan-x`/`pan-y` on `.book` and intercepting `touches.length >= 2` via `TouchEvent` prevents Chromium's single-finger scroll `pointercancel` from breaking the initial pinch gesture from `scale = 1`.
