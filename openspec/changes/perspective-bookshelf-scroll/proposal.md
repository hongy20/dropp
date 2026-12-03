# Proposal

## Why

When the library contains enough books to span multiple scrollable rows, the current flat 2D bookshelf renders every row and wooden shelf board identically. Giving the scrollable bookcase a true eye-level 1-point CSS 3D perspective makes browsing feel like looking at a physical shelf: rows at eye level expose only the front edge of the holding board, lower rows look down onto the board's receding top holding surface, and upper rows look up at the board's receding underside.

## What Changes

- Pin `.library-header` at the top of a full-viewport (`100dvh`) flex layout and turn `.cabinet` into the dedicated vertical scrollport (`overflow-y: auto; overflow-x: hidden`) with an eye-level 1-point CSS perspective camera centered at `50% 50%`.
- Replace the flat `.shelf__item::after` pseudo-element shelf board with a true 3-face 3D wooden holding-board slab (`.shelf__board`, rendered in `src/library.ts` on `.shelf__item` and shown purely via CSS orientation selectors `:nth-child(3n + 1)` in landscape and `:nth-child(2n + 1)` in portrait — zero JS resize listeners):
  - Front edge (`.shelf__board-front`) visible at all vertical positions.
  - Receding top holding surface (`.shelf__board-top`) extending into `-Z` and visible when a row sits below eye level (looking down).
  - Receding bottom underside surface (`.shelf__board-bottom`) extending into `-Z` and visible when a row sits above eye level (looking up).
  - At eye level (the vertical middle of `.cabinet`), both top and bottom faces collapse edge-on so only the front edge is seen.
- Place `.book-card` covers inside the same unified 3D perspective camera (recessed onto the holding board without a conflicting nested `perspective()` transform) so books and holding boards share a single eye-level vanishing point throughout scrolling.
- Migrate the resting dark-room ambient shading from `.cabinet::after` into `.cabinet`'s background layers and 3D board face shading so scrolled overflow remains uniformly shaded without flattening `transform-style: preserve-3d`.
- Keep the current 3-book catalog in `src/books/catalog.ts` unchanged (no placeholder books or empty filler rows added); multi-row scrolling activates naturally whenever rows overflow the bookcase viewport.
- **Out of scope**: Adding extra catalog books or empty placeholder shelf rows, JavaScript scroll listeners or animation libraries, WebGL rendering on `index.html`, and reader page-curl behavior.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Update the wooden shelf board requirement for 3-face 3D holding boards and add an eye-level 3D perspective scrolling bookshelf requirement for `.cabinet` with pinned `.library-header`.

## Impact

- Affected files (during implementation): `src/library.ts` (adds inert `.shelf__board` markup inside `.shelf__item`), `src/library.css`.
- Zero new runtime dependencies; zero JS scroll or resize listeners; `index.html`, `src/books/catalog.ts`, `reader.html`, and `settings.html` remain untouched.
