# Proposal

## Why

The library currently contains only the static Málaga brochure, which does not demonstrate the range of rich, dynamic SVG capabilities (such as animated APNGs embedded inside SVG) that Dropp can render live through HTML-in-Canvas.

## What Changes

- Add a reproducible Node generator script (`scripts/generate-showcase.ts`, backed by zero-dependency PNG/APNG helpers in `scripts/apng.ts` and `scripts/png.ts`) that compiles a 4-page _The Daily Prophet_ broadsheet (`daily-prophet`) from committed cartoon source keyframes (`scripts/assets/daily-prophet/*.png`) into `public/books/daily-prophet/` and registers it in `src/books/catalog.ts` (keeping the built site 100% static with zero runtime dependencies).
- Include an **embedded animated PNG (APNG)** cartoon moving photograph on each of the 4 broadsheet pages (`page_1.svg` through `page_4.svg`), led by a cartoon prison-board mugshot on Page 1 (`"HAVE YOU SEEN THIS WIZARD?"`).
- Verify and support smooth animated texture refreshes in Chrome HTML-in-Canvas when an active visible page contains animated SVG media (such as APNG), while remaining idle with zero extra paints on static pages.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `book-library`: Add an auto-generated 4-page static SVG _The Daily Prophet_ showcase book (`daily-prophet`) with embedded cartoon APNG moving photographs to the repo catalog with a reproducible generator script.
- `webgl-html-in-canvas`: Refresh WebGL page textures smoothly when an active visible page contains animated embedded media (such as APNG) while staying idle on static pages.

## Impact

- **Files created/affected**: `scripts/apng.ts`, `scripts/apng.test.ts`, `scripts/png.ts`, `scripts/png.test.ts`, `scripts/assets/daily-prophet/*.png`, `scripts/generate-showcase.ts`, `scripts/generate-showcase.test.ts`, `public/books/daily-prophet/page_1.svg`..`page_4.svg`, `package.json`, `src/books/catalog.ts`, `src/books/catalog.test.ts`, `src/gl/animatedPages.ts`, `src/gl/animatedPages.test.ts`, `src/gl/textures.ts`, `src/gl/textures.test.ts`, `src/gl/renderer.ts`.
- **Dependencies**: Zero runtime dependencies (pure TypeScript using Node 26 built-ins only).
- **Unaffected**: `public/books/malaga/`, CSS scroll-snap physics, cone math.
