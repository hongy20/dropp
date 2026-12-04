# Proposal

## Why

Navigating between the wooden bookshelf (`index.html`) and the reader (`reader.html?book=<id>`) currently triggers an abrupt full-document cut. Chrome 157+ supports native cross-document Multi-Page Application (MPA) View Transitions (`@view-transition { navigation: auto; }` with `pageswap` and `pagereveal`), letting a selected book cover morph smoothly from its shelf slot into the reader and back again with zero JS animation physics or SPA routing.

## What Changes

- Opt `src/library.css` and `src/style.css` into cross-document View Transitions (`@view-transition { navigation: auto; }`) strictly inside `@media (prefers-reduced-motion: no-preference)`.
- Stamp `data-book-id="<id>"` onto each `.book-card` in `src/library.ts`.
- Add a pure, unit-testable controller module `src/viewTransition.ts` (with `src/viewTransition.test.ts`):
  - `resolveTransitionBookId(url, defaultBookId)`: extracts `?book=<id>` for `reader.html` navigations (defaulting to `defaultBookId` when omitted on `reader.html`, returning `null` for non-reader URLs such as `settings.html`).
  - `attachLibraryViewTransitions(shelfEl, defaultBookId)`: handles `pageswap` (assigning transient `view-transition-name: active-book-cover` to the target `.book-card[data-book-id="<id>"] .book-card__cover` when navigating to `reader.html`) and `pagereveal` (when returning from `reader.html`, assigning `view-transition-name: active-book-cover` to that book's `.book-card__cover` and clearing it on `event.viewTransition.finished` so resting 3D shelf cards hold zero permanent `view-transition-name` stacking contexts).
  - `attachReaderViewTransitions(canvasEl)`: assigns `view-transition-name: active-book-cover` to `#book-canvas` strictly during `pagereveal` / `pageswap` transitions between `index.html` and `reader.html`, clearing it immediately on `event.viewTransition.finished` so WebGL2 HTML-in-Canvas compositing, zoom/pan, and curl rendering stay unaffected while reading.
- Style `::view-transition-group(active-book-cover)`, `::view-transition-old(active-book-cover)`, and `::view-transition-new(active-book-cover)` in CSS with smooth easing (`300ms cubic-bezier(0.22, 1, 0.36, 1)`).
- **Out of scope**: JS click interception or SPA routing, JS animation libraries, transitions to or from `settings.html`, or modifying WebGL curl shaders.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Add cross-document View Transition morphing for `.book-card__cover` when opening a book or returning from `reader.html`, respecting `prefers-reduced-motion` and preserving native link activation.
- `book-scroller`: Add transient cross-document View Transition participation on `#book-canvas` during navigation to/from the library while leaving reading, zoom/pan, and WebGL rendering untouched.

## Impact

- Affected files (during implementation): new `src/viewTransition.ts`, new `src/viewTransition.test.ts`, `src/library.ts`, `src/library.css`, `src/main.ts`, `src/style.css`.
- Zero new runtime dependencies; zero JS scroll/animation loops; native anchor navigation and fallback behavior remain intact.
