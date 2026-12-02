# Proposal

## Why

Three reader and bookshelf UX/visual issues need refinement after recent feature work:

1. In landscape double-page `curl` mode, swiping backward currently plays the right-to-left cone curl in reverse (`p: 1 -> 0`), causing the turning leaf to curl backward from the right rather than lifting its outer-left edge toward the viewer and flipping left-to-right across the central spine.
2. In `reader.html`, `.page__badge` is rendered inside `.page__content` (overlapping page artwork and deforming/curling with the paper texture) rather than staying outside the page at the bottom of the viewport and fading out automatically when idle.
3. On the bookshelf (`index.html`), `.book-card__meta` sits below the wooden support board and bookshelf rows are taller than necessary, leaving metadata hanging outside the shelf board.

## What Changes

- **Left-to-right backward curl in landscape double-page mode**: Mirror the isometric cone/cylinder curl deformation across the central spine (`x = 0`) parameterized by `q = 1 - p` (`u_flipX` in `cone.vert.glsl`, turn-direction locking in `renderer.ts`, and CPU reference helper in `coneMath.ts`) when turning backward in landscape `curl` mode so the outer-left edge lifts toward the viewer (`+Z`) and turns left-to-right onto the right half.
- **Floating bottom page indicator outside page content**: Remove `.page__badge` from `.page__content` in `reader.html` / `src/main.ts` and render a fixed bottom-centered `.page-indicator` outside `<canvas>` that displays the active page (`Page N / Total`) or landscape spread (`Pages L–R / Total`) and automatically fades out after an idle period (`2500 ms`), reappearing on page changes or user interaction.
- **Compact bookshelf with cover-overlaid metadata**: Move `.book-card__meta` inside `.book-card__cover` in `src/library.ts` / `src/library.css` with a semi-transparent dark backdrop so nothing extends below the wooden support board, and reduce bookshelf row height via narrower book card width, slimmer shelf boards, and tighter row spacing.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `cone-page-curl`: Mirror landscape backward curl across the spine (`q = 1 - p`) so backward page flips curl left-to-right lifting toward `+Z` with locked turn direction.
- `book-scroller`: Move page numbering out of `.page__content` into a fixed bottom `.page-indicator` overlay outside `<canvas>` with idle auto-fade.
- `book-library`: Overlay `.book-card__meta` onto `.book-card__cover` with a semi-transparent backdrop above the wooden support board and tighten shelf row height.

## Impact

- **Affected files**: `src/shaders/cone.vert.glsl`, `src/gl/coneMath.ts`, `src/gl/coneMath.test.ts`, `src/gl/renderer.ts`, `reader.html`, `src/main.ts`, `src/style.css`, `src/pageIndicator.ts`, `src/pageIndicator.test.ts`, `src/library.ts`, `src/library.css`.
- **Out of scope**: Portrait single-page curl physics, native CSS `scroll-snap` navigation mechanics, `showcase-svg-books` content, `settings.html`.
- **Dependencies**: Zero new runtime dependencies.
