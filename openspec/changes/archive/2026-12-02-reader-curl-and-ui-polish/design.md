# Design

## Context

See [proposal.md](proposal.md) for motivation. Three targeted adjustments span the WebGL curl shader/renderer, the reader DOM overlay, and the bookshelf CSS/DOM structure without changing native CSS `scroll-snap` navigation physics or existing curl math invariants.

## Goals / Non-Goals

**Goals:**

- Make backward landscape spreads in `curl` mode lift from the outer-left edge toward `+Z` and flip left-to-right cleanly without direction snapping on partial releases.
- Keep `.page__content` textures pure by moving page numbering out to a fixed bottom-centered `.page-indicator` overlay outside `<canvas>` with `2500 ms` idle auto-fade.
- Overlay `.book-card__meta` cleanly inside the bottom of `.book-card__cover` with a semi-transparent backdrop above the wooden shelf board and make bookshelf rows more compact.

**Non-Goals:**

- Modifying portrait single-page curl physics, `slide`/`stack` CSS transitions, or `settings.html`.

## Decisions

1. **X-mirrored backward landscape curl (`u_flipX`, `q = 1 - p`) — double-page spread mode only**:
   - **Choice**: Add `uniform float u_flipX;` (`0.0` for forward, `1.0` for backward) to `src/shaders/cone.vert.glsl`. `u_flipX` is ONLY ever set to `1.0` during backward turns in landscape double-page spread mode (`isLandscape && mode === "curl"`) and is ALWAYS `0.0` in portrait single-page mode (both horizontal and vertical layouts). When `u_flipX > 0.5`, mirror the deformed local vertex across the central spine (`pos.x = -pos.x`), and drive the cone/cylinder solver with `q = 1.0 - p` (`p = spreadProgressScratch[turningIdx]`).
   - **Why it works cleanly with `page.frag.glsl`**:
     - At `q = 0` (`p = 1`, resting on the left page `[-W, 0]`): the unflipped `coneLocal` identity is `(px, py, 0)` for `px in [0, W]`; after `pos.x = -pos.x`, the mesh spans `[-W, 0]` with `u` mapped from `0` at the spine (`x = 0`) to `1` at the outer-left edge (`x = -W`).
     - Negating `pos.x` reverses triangle winding in screen space, so `!gl_FrontFacing` is camera-facing when the leaf rests on the left half (`q = 0`), sampling `u_backPageTex` (`incoming.leftIdx`) at `vec2(1.0 - v_uv.x, v_uv.y)` (upright, unmirrored text on the left page!). Because `dVdx` also negates `x` in `cross(dVdx, dVdy)`, `v_normal` flips to `-Z`, which `if (!gl_FrontFacing) N = -N;` in `page.frag.glsl` flips back to `+Z`! Zero fragment shader changes needed.
     - As `q` increases (`p` decreases toward `0`), the outer-left edge (`x = -W`) lifts forward into `z > 0` and flips left-to-right across the spine onto `[0, W]` (`gl_FrontFacing`, sampling `u_pageTex` = `outgoing.rightIdx`).
   - **Turn direction locking (`resolveLandscapeTurnDirection`)**:
     - Track `landscapeTurnDir: 1 | -1` alongside `activeTurnPage` in `src/gl/renderer.ts` via a pure, unit-tested helper in `src/gl/coneMath.ts`:
       - When starting a turn from rest (`activeTurnPage === -1`): if the turning spread had settled progress `>= 0.5` (or `prevProgress >= 0.5`), lock `landscapeTurnDir = -1` (backward); otherwise lock `+1` (forward).
       - During an active turn on the same spread, keep `landscapeTurnDir` locked so a partial backward pull that releases back toward `p = 1` settles back down cleanly instead of flipping direction mid-air.
       - If a fast momentum flick crosses into a new spread (`turningIdx !== activeTurnPage`), determine direction from `turningIdx < prevTurnPage ? -1 : 1` (or progress slope).
   - **Pointer vertical control in backward mode**: Mirror `grabNormX` (`(pageRect.right - clientX) / pageRect.width` on the left page rect when `landscapeTurnDir === -1`) so grabbing near the outer-left corner behaves symmetrically with grabbing near the outer-right corner in forward mode.
   - **Alternative rejected**: Computing a separate left-hinge curl branch in GLSL or negating `u_rho` separately would duplicate cone/cylinder math and invert normal/winding conventions inconsistently.

2. **Floating `.page-indicator` outside `<canvas>` (`reader.html`, `src/pageIndicator.ts`)**:
   - **Choice**: Remove `.page__badge` creation from `createPageSection` in `src/main.ts` and place `<output id="page-indicator" class="page-indicator" aria-live="polite" aria-atomic="true"></output>` inside `reader.html` after `<canvas>`. Add an optional `onActivePagesChange?: (pageNumbers: ReadonlyArray<number>) => void` callback on `BookRendererOptions` so `src/gl/renderer.ts` notifies `src/pageIndicator.ts` whenever the active visible page(s) change (portrait `[N]`, landscape cover `[1]`, interior spread `[2k, 2k+1]`, back cover `[N]`).
   - **Idle auto-fade assumption**: Fade out after **`2500 ms`** of inactivity (no page change, `pointerdown`, `wheel`, or `keydown`) via a `.page-indicator--idle` class toggling `opacity: 0` (with CSS transition disabled under `prefers-reduced-motion: reduce`), `pointer-events: none` so it never blocks dragging/clicking pages.

3. **Bookshelf cover-overlaid metadata & compact row height (`src/library.ts`, `src/library.css`)**:
   - **Choice**: Nest `.book-card__meta` inside `.book-card__cover` (`position: relative`) positioned at `position: absolute; inset-inline: 0; bottom: 0;` with a semi-transparent dark backdrop (`linear-gradient(180deg, rgba(22, 12, 4, 0.45) 0%, rgba(22, 12, 4, 0.82) 100%)` and `backdrop-filter: blur(4px)`). Remove `--meta-h` and set `.shelf__item::after { bottom: 0; }` so the wooden support board sits flush right beneath `.book-card__cover` with zero content extending below the board.
   - **Compact row height**: Reduce `.book-card` `max-width` from `220px` to `180px`, `--shelf-board-h` from `34px` to `26px`, `--shelf-row-gap` to `clamp(24px, 3vw, 36px)`, and `.shelf` vertical padding to `clamp(20px, 3vw, 36px)` so rows are noticeably more compact while keeping covers & overlaid titles crisp.
   - **Placement assumption**: Overlaying metadata along the bottom of `.book-card__cover` preserves the top masthead/title artwork of both _Málaga_ and _The Daily Prophet_ covers.

## Risks / Trade-offs

- **Readable cover bottom vs. overlay contrast** → A compact bottom overlay with subtle top-to-bottom dark gradient keeps book titles/page counts readable over light newsprint (`The Daily Prophet`) and dark scenes (`Málaga`) while obscuring minimal artwork.
- **Multi-page fast swipe crossing spread boundaries in landscape curl** → Locking `landscapeTurnDir` per `turningIdx` and updating via index delta when crossing spreads ensures smooth transitions without mid-turn direction snaps.
