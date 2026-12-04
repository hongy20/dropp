# Design

## Context

See [proposal.md](proposal.md) for motivation and [spec.md](specs/book-library/spec.md) for behavioral requirements. Currently, [library.css](../../../src/library.css) scrolls `html, body`, hardcodes `.cabinet { min-height: calc(100dvh - 102px) }`, draws each shelf board as a flat 2D `::after` rectangle on `.shelf__item`, applies `.cabinet::after` (`position: absolute; inset: 0; z-index: 1`) for ambient darkness, and gives `.book-card__cover` an isolated `perspective(640px) rotateX(10deg)` transform. Because each row has no 3D slab depth and no shared perspective camera, rows above, at, and below eye level look identical during vertical scrolling.

## Goals / Non-Goals

**Goals:**

- Establish one unified 1-point CSS perspective camera centered at the vertical midpoint of the visible bookcase (`.cabinet`) while keeping `.library-header` pinned above it.
- Give each row's holding board real 3D slab depth (front edge, top holding surface, bottom underside surface) so eye-level boards show only the front edge, lower boards reveal their top holding surface, and upper boards reveal their underside automatically as the user scrolls.
- Place books inside the same 3D space without nested `perspective()` conflicts or `preserve-3d` flattening.
- Keep orientation-based row reflow (2 cols portrait / 3 cols landscape) and scrolling 100% pure CSS with zero JS scroll or resize listeners.

**Non-Goals:**

- Adding synthetic books or empty filler rows to `src/books/catalog.ts`.
- Using JS scroll/IntersectionObserver animations, WebGL, or non-CSS physics.

## Decisions

1. **Pinned header + dedicated `.cabinet` scrollport**
   - **Decision**: Set `html, body { height: 100dvh; overflow: hidden; }`, lay out `body` as a vertical flex column (`display: flex; flex-direction: column;`), keep `.library-header` (`flex: 0 0 auto`) pinned at the top, and give `.library` (`flex: 1 1 auto; min-height: 0; display: flex;`) and `.cabinet` (`flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;`) full ownership of vertical scrolling, with `perspective: var(--shelf-perspective, 950px); perspective-origin: 50% 50%;` on `.cabinet`.
   - **Rationale**: Eliminates the fragile `calc(100dvh - 102px)` height assumption and guarantees `perspective-origin: 50% 50%` always matches the exact eye-level midpoint of the visible bookcase regardless of header wrapping or viewport height.
   - **Alternatives considered**: Whole-page scrolling with Scroll-Driven Animation `perspective-origin` modulation on every row (more complex and less faithful when header stays visible above a bookcase).

2. **Three-face 3D holding board prism (`.shelf__board`) with pure-CSS row selection**
   - **Decision**: Append an inert `<div class="shelf__board" aria-hidden="true">` inside each `.shelf__item` in `src/library.ts` containing three faces: `.shelf__board-front`, `.shelf__board-top`, and `.shelf__board-bottom`. Keep `.shelf__board { display: none; }` by default and enable `display: block` purely via `@media (orientation: landscape) { .shelf__item:nth-child(3n + 1) > .shelf__board { display: block; } }` and `@media (orientation: portrait) { .shelf__item:nth-child(2n + 1) > .shelf__board { display: block; } }`.
   - **Geometry & face culling** (`--shelf-board-h: 26px`, `--shelf-board-depth: 140px`, `left: calc(-1 * var(--shelf-pad-x) - 50vw); width: 200vw;` so perspective foreshortening at `z = -140px`, `950 / (950 + 140) ≈ 0.87`, still spans edge-to-edge on ultrawide screens):
     - `.shelf__board-front`: at `z = 0`, `height: var(--shelf-board-h)`, front oak edge gradient.
     - `.shelf__board-top`: `bottom: 100%; height: var(--shelf-board-depth); transform-origin: 50% 100%; transform: rotateX(90deg); backface-visibility: hidden;` — recedes from `z = 0` to `z = -140px` with normal pointing `-Y` (up), so GPU backface culling renders it exclusively when the board sits below eye level.
     - `.shelf__board-bottom`: `top: 100%; height: var(--shelf-board-depth); transform-origin: 50% 0%; transform: rotateX(-90deg); backface-visibility: hidden;` — recedes from `z = 0` to `z = -140px` with normal pointing `+Y` (down), so GPU backface culling renders it exclusively when the board sits above eye level.
     - When a board passes through eye level, both horizontal faces project edge-on (`0px` height), exposing only `.shelf__board-front`.
   - **Rationale**: Pure CSS pseudo-elements only provide two boxes (`::before`/`::after`), whereas a 3D slab needs three distinct faces (`front`, `top`, `bottom`). Adding an inert `aria-hidden="true"` `.shelf__board` wrapper keeps row activation 100% pure-CSS and zero-JS on orientation change.
   - **Alternatives considered**: Fake 2D gradient skewing via JS scroll listeners (violates pure-CSS scrolling principle and lacks true 1-point perspective convergence).

3. **Preserving `transform-style: preserve-3d` without flattening & migrating `.cabinet::after`**
   - **Decision**: Apply `transform-style: preserve-3d` to `.shelf`, `.shelf__item`, and `.shelf__board`, ensuring no ancestor between `.cabinet` and `.shelf__board` uses flattening properties (`overflow`, `filter`, `opacity < 1`, `isolation: isolate`, or `mix-blend-mode`). Keep `.book-card` as a sibling of `.shelf__board` so `.book-card`'s `filter` and spotlight `::before` never flatten `.shelf__board`. Remove `.cabinet::after` (`position: absolute; inset: 0; z-index: 1`) and move the dark-room gallery ambient shading into `.cabinet`'s layered `background-image` (`background-attachment: local` or repeated dark vignette) plus shaded wood gradients on `.shelf__board-{front,top,bottom}`.
   - **Rationale**: An absolute `z-index: 1` overlay on `.cabinet` fails to cover scrolled overflow reliably and interferes with 3D Z-sorting; baking ambient shading into `.cabinet`'s backdrop and the 3D board faces handles arbitrary scroll heights cleanly without flattening `preserve-3d`.

4. **Unified 3D book placement**
   - **Decision**: Remove the isolated nested `perspective(640px)` from `.book-card__cover` and position `.book-card` slightly recessed onto the holding board (`translateZ(-32px)` with a subtle backward lean `rotateX(6deg)` anchored at the board contact line `50% 100%`) inside the shared `.cabinet` perspective.
   - **Rationale**: Removing nested `perspective()` prevents books from using a conflicting local vanishing point while the holding board beneath them converges toward eye level.

## Risks / Trade-offs

- **Blink `perspective` + `overflow-y: auto` scroller interaction** → Verify in Chrome 157+ during implementation that `perspective-origin: 50% 50%` on `.cabinet` stays anchored to the visible scrollport center rather than the scrolled content box, and that `<a class="book-card">` hit-testing remains accurate across all rows. If Chrome shifts `perspective-origin` with scrolled content height, apply a pure-CSS Scroll-Driven Animation (`animation-timeline: view(block)`) on `.shelf__item` modulating `perspective-origin` Y across `[0%, 100%]` (still 100% CSS, zero JS).
- **Spotlight beam & ledge bounce alignment in 3D** → Verify `.book-card::before` (front beam) and `.book-card::after` (ledge bounce) align naturally with `.shelf__board-top` and `.book-card__cover` above, at, and below eye level.
