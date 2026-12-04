# Tasks

## 1. Pinned Header, Scrollable Bookcase & 3D Board Markup

- [x] 1.1 Update `src/library.ts` to append an inert `<div class="shelf__board" aria-hidden="true">` containing `.shelf__board-front`, `.shelf__board-top`, and `.shelf__board-bottom` inside each `.shelf__item` as a sibling of `.book-card` (keeping `src/books/catalog.ts` unchanged), and verify `npm run build` succeeds.
- [x] 1.2 Update `src/library.css` to pin `.library-header` inside a `100dvh` flex column (`html, body { height: 100dvh; overflow: hidden; }`), make `.cabinet` the dedicated vertical scrollport (`flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; perspective: var(--shelf-perspective, 950px); perspective-origin: 50% 50%;`), and migrate the resting dark-room veil out of `.cabinet::after` into `.cabinet`'s layered background and 3D board shading so scrolled content remains uniformly shaded without flattening `preserve-3d`.

## 2. 3D Holding Board Geometry, Perspective & Unified Book Placement

- [x] 2.1 Replace `.shelf__item::after` in `src/library.css` with `transform-style: preserve-3d` on `.shelf`, `.shelf__item`, and `.shelf__board`, defining `.shelf__board-front` (`z = 0`), `.shelf__board-top` (`rotateX(90deg)` receding into `-Z`, `backface-visibility: hidden`), and `.shelf__board-bottom` (`rotateX(-90deg)` receding into `-Z`, `backface-visibility: hidden`) with pure-CSS `:nth-child(3n + 1)` (landscape) and `:nth-child(2n + 1)` (portrait) row activation and full-width foreshortening coverage.
- [x] 2.2 Remove the conflicting nested `perspective(...)` from `.book-card__cover` in `src/library.css`, seat `.book-card` inside the shared `.cabinet` 3D space (recessed onto the holding board with a gentle backward lean anchored at the board contact line), and confirm hover/focus/touch spotlights, `.book-card__meta` legibility, link hit-testing, and `prefers-reduced-motion: reduce` remain intact.

## 3. Verification

- [x] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm all checks pass cleanly with zero warnings or formatting errors.
- [x] 3.2 Manually inspect `index.html` via `npm run dev` in Chrome across both portrait (2-column) and landscape (3-column) viewports with multiple scrollable rows (e.g., via reduced viewport height or temporarily cloned cards in DevTools): verify `.library-header` stays pinned, rows at eye level show only the holding board's front edge, rows below eye level show the receding top holding surface, rows above eye level show the receding underside, scrolling transitions rows smoothly with zero JS scroll listeners, and spotlights and `<a href>` navigation work across every row (or apply the pure-CSS `animation-timeline: view(block)` fallback noted in `design.md` if Chrome exhibits scroller-`perspective-origin` drift).
