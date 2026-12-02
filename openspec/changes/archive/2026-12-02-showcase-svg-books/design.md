# Design

## Context

See [proposal.md](proposal.md). `src/books/catalog.ts` currently lists only `malaga`, and `src/gl/renderer.ts` relies on `CanvasPaintEvent` (`onPaint`) to re-upload textures via `texElementSubImage2D`.

## Goals / Non-Goals

**Goals:**

- Deterministic Node/TypeScript generator (`scripts/generate-showcase.ts` + `scripts/apng.ts` + `scripts/png.ts`) emitting valid, self-contained 4-page static SVG files under `public/books/daily-prophet/` with zero runtime dependencies.
- Showcase embedded cartoon APNG moving photographs inside a 4-page _The Daily Prophet_ broadsheet (`daily-prophet`, resolved `OQ-SHOWCASE-1`), led by a cartoon wizard holding an Azkaban prison board.
- Smooth APNG playback in Chrome HTML-in-Canvas WebGL2 textures without waking static pages.

**Non-Goals:**

- Runtime server-side SVG generation or adding heavy image-processing runtime dependencies.

## Decisions

1. **Zero-dependency indexed-color TypeScript APNG/SVG generator (`scripts/apng.ts`, `scripts/png.ts`, `scripts/generate-showcase.ts`)**:
   - Store compact normalized 8-bit grayscale cartoon source keyframes under `scripts/assets/daily-prophet/` and decode them in pure Node via `scripts/png.ts` (`node:zlib` `inflateSync`).
   - Construct valid minimal indexed-color (`PLTE`, bitDepth `8`, colorType `3`, Sub-filtered) PNG + APNG chunks (`IHDR`, `PLTE`, `acTL`, `fcTL`, `IDAT`, `fdAT`, `IEND` with IEEE 802.3 CRC32 and `deflateSync`) directly in `scripts/apng.ts`, supporting optional per-frame `frameDelays` in `fcTL` and using a 256-entry silver-gelatin sepia palette (`createSepiaPalette()`).
   - Store committed SIL Open Font License 1.1 (OFL-1.1) Latin-subset `.woff2` fonts under `scripts/assets/fonts/` (`UnifrakturMaguntia` 400 for blackletter mastheads and drop caps, `Cinzel Decorative` 700 for carved display headlines, `IM Fell English` 400/italic for vintage letterpress body copy) and embed them inline as scoped `data:font/woff2;base64,...` `@font-face` rules (`${prefix}-masthead`, `${prefix}-display`, `${prefix}-body`) so every SVG renders consistently both inline in `reader.html` and standalone in `<img>` covers on `index.html`.
   - Embed the resulting ~4.0–4.2 s multi-beat variable-delay `data:image/png;base64,...` cartoon moving photographs inside 4 broadsheet `<svg>` pages (`page_1.svg` .. `page_4.svg`) under `public/books/daily-prophet/`, runnable via `"generate:showcase": "node scripts/generate-showcase.ts"` under Node 26's native TypeScript type stripping.
2. **Adaptive HTML-in-Canvas APNG refresh (`src/gl/animatedPages.ts`, `src/gl/textures.ts`, `src/gl/renderer.ts`)**:
   - Detect animated pages via `data-animated="true"` (and read optional `data-frame-ms`).
   - Run an adaptive native-paint watchdog (`createAnimatedPageRefresher`) solely for currently rendered animated pages while `document.visibilityState === "visible"`. If Chrome emits native `paint` events for those animated elements, suppress extra `requestPaint()` calls; if Chrome does not emit native `paint` ticks for embedded SVG APNGs, schedule `canvas.requestPaint()` at `frameMs` and pass `forceElements` into `PageTextureManager.syncOnPaint` so only active animated pages re-upload while static pages remain 100% idle.

## Risks / Trade-offs

- **SVG size in Git** → Keep the generated APNG dimensions and frame count compact (`180×240` / `220×165`, 12–16 frames with variable 140–540 ms `fcTL` delays for ~4 s loops, indexed-color `PLTE` with Sub filtering) alongside compact Latin-subset WOFF2 fonts (~155 KB binary total) so all 4 SVG files remain under ~1 MB each and load quickly.
- **Unscoped SVG IDs / `@font-face` collisions** → Prefix all generated `<defs>` IDs and embedded `@font-face` font-family names per page (`p1-`..`p4-`) so mounting all pages inline simultaneously in `reader.html` causes zero ID or stylesheet collisions.

## Open Questions

- `OQ-SHOWCASE-1` **(Resolved)**: Focus on the embedded APNG showcase in a 4-page _The Daily Prophet_ broadsheet (`id: "daily-prophet"`), with one looping sepia cartoon APNG moving photograph per page (`page_1.svg` cartoon wizard holding `"AZKABAN • XY 390"` placard, `page_2.svg` Ministry owl post chaos keyframes, `page_3.svg` aerial broomstick seeker keyframes, `page_4.svg` bubbling apothecary cauldron & floating candles).
