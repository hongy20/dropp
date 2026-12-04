# Design

## Context

See [proposal.md](proposal.md) for motivation. `index.html` uses an eye-level 3D perspective camera (`transform-style: preserve-3d` on `.shelf` and `.shelf__item`) and `reader.html` hosts live inline `<svg>` pages inside `<canvas id="book-canvas" content="drawable">`. Cross-document View Transitions must bridge these two documents cleanly without flattening 3D shelf geometry at rest or interfering with HTML-in-Canvas compositing during reading.

## Goals / Non-Goals

**Goals:**

- Smoothly morph the selected book cover between its shelf slot on `index.html` and the reader viewport on `reader.html` using native Chrome 157+ MPA `@view-transition`.
- Keep zero `view-transition-name` properties on DOM nodes outside the active transition window.
- Respect `prefers-reduced-motion: reduce` completely in CSS and guard JS hooks safely when `pageswap` / `pagereveal` are absent.

**Non-Goals:**

- Converting the app into an SPA or intercepting link clicks with JS routing.
- Animating transitions to or from `settings.html`.
- Modifying WebGL shaders or adding JS animation physics.

## Decisions

1. **Participate via `#book-canvas` on `reader.html`, not `.page__content`**
   - **Decision**: Assign `view-transition-name: active-book-cover` to `<canvas id="book-canvas">` on `reader.html` and `.book-card__cover` on `index.html`.
   - **Rationale**: `.page__content` elements live inside `<canvas content="drawable">` where CSS `visibility`/compositing is managed by HTML-in-Canvas and `geometrySync.ts`; `#book-canvas` is the visible top-level reader stage whose painted surface displays the active page immediately upon `pagereveal`.
   - **Alternatives considered**: Naming `.page__content` directly (unpredictable interaction with drawable `<canvas>` compositing and landscape spreads).

2. **Transient assignment on `pageswap` / `pagereveal` + cleanup on `finished`**
   - **Decision**: Assign `element.style.viewTransitionName = "active-book-cover"` strictly inside `pageswap` and `pagereveal` when `event.viewTransition` is active and the paired URL is `reader.html` (on library) or `index.html`/library root (on reader), then clear `element.style.viewTransitionName = ""` inside `event.viewTransition.finished.finally(...)`.
   - **Rationale**: Permanent `view-transition-name` creates isolating stacking contexts that flatten `transform-style: preserve-3d` on `.shelf__item` / `.book-card` and add unnecessary layer promotion on `#book-canvas`. Clearing on `finished` leaves both pages completely clean at rest.

3. **Pure URL resolution helper in `src/viewTransition.ts`**
   - **Decision**: Extract `resolveTransitionBookId(url, defaultBookId)` and `isLibraryPathname(pathname)` as pure functions so URL matching (including GitHub Pages `/dropp/` subpath deployments, omitted `?book=` defaulting to `malaga`, and `settings.html` exclusion) is thoroughly unit-tested in Vitest.

## Risks / Trade-offs

- **Canvas blank frame if `pagereveal` captures before first WebGL draw** → Trigger synchronous initial WebGL paint before `pagereveal` completes (or rely on `main.ts` running its initial sync before first frame, which already happens synchronously on startup); document manual Chrome verification for cover-to-page morph crispness, including resumed books (`initialPage > 1`).
- **Two-tap touch spotlight interaction on `index.html`** → Because `shelfSpotlight.ts` calls `preventDefault()` on tap 1 (preventing navigation) and lets tap 2 navigate natively, `pageswap` fires exclusively on tap 2 when actual navigation occurs—no conflict.
