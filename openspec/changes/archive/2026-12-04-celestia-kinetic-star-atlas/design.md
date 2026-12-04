# Design

## Context

See [proposal.md](proposal.md) for motivation. Existing helpers [png.ts](../../../scripts/png.ts) and [apng.ts](../../../scripts/apng.ts) already provide pure TypeScript RGBA encoding and animated PNG (`acTL`/`fcTL`/`fdAT`) assembly with zero runtime dependencies, while [animatedPages.ts](../../../src/gl/animatedPages.ts) automatically drives HTML-in-Canvas texture refreshes for any mounted SVG declaring `data-animated="true"` and `data-frame-ms`.

## Goals / Non-Goals

**Goals:**

- Deliver a visually striking 6-page midnight-indigo & antique-gold astronomical showcase book (`celestia`) that looks rich both on the wooden library shelf and during 3D cone page turns.
- Showcase continuous across-the-spine panorama spreads (`(2, 3)` and `(4, 5)`) tuned to Dropp's landscape spread geometry (`1000 x 1414` per half-spread).
- Generate crisp procedural looping APNG plates directly in pure TypeScript with deterministic math and lightweight output size (`< 500 KB` total across all 6 SVG files).

**Non-Goals:**

- Adding external image files or third-party graphics/compression packages.
- Modifying WebGL shaders, curl math, or `animatedPages.ts`.

## Decisions

1. **Pure-TypeScript procedural RGBA frame synthesis + existing `encodeApng`**
   - **Decision**: Render compact `180x180` / `220x140` 12–16 frame looping animations (anti-aliased SDF circles/rings/rays/aurora sine curtains/twinkling stars on a deterministic seeded PRNG) at `frameDelayMs = 80` (`~12.5 fps`, matching `data-frame-ms="80"`), encoded via `scripts/apng.ts` (`encodeApng`) as base64 `data:image/png;base64,...` inside ornate SVG frames.
   - **Rationale**: Compact pixel buffers compress tightly via existing zlib deflate in `scripts/png.ts`, loop seamlessly with zero seam frames (`angle = 2π * frameIndex / frameCount`), and scale cleanly inside crisp vector astrolabe rings and engraved borders.
   - **Alternatives considered**: Large `500x500` raster frames (bloats SVG data URIs and slows `texElementSubImage2D` uploads); pure CSS `<animate>` inside SVG (existing HTML-in-Canvas refresh contract relies on `data-animated="true"` + `data-frame-ms` tested with APNGs).

2. **Exact spine-coordinate continuity across spreads `(2, 3)` and `(4, 5)`**
   - **Decision**: Define shared spread coordinate helpers where a `2000 x 1414` virtual panorama (`X in [0, 2000]`, `Y in [0, 1414]`) emits left-page geometry (`x <= 1000`) into `page_2.svg` / `page_4.svg` and right-page geometry (`x >= 1000`, shifted by `-1000`) into `page_3.svg` / `page_5.svg`, with a soft central gutter vignette so the crease enhances depth rather than clipping labels.
   - **Rationale**: Guarantees pixel-exact continuity across the spine in landscape spread mode while keeping typography/cards inside safe margins (`80..920` on each page) so each page still stands alone cleanly in portrait mode.

3. **Accessible vector text + native hyperlinks**
   - **Decision**: Keep all titles, constellation labels, orbital tables, and colophon notes as real SVG `<text>` elements (using system serif/monospace fallbacks—zero external `@font-face` requests) and include native `<a href="https://science.nasa.gov/..." target="_blank" rel="noopener">` observatory links styled subtly in gold.
   - **Rationale**: Preserves screen-reader accessibility and zero external network dependencies.

## Risks / Trade-offs

- **Total generated SVG size inflating git repo or initial fetch** → Cap APNG canvas dimensions (`<= 220px`) and frame counts (`12–16` frames) and assert a strict file-size budget (`<= 120 KB` per page / `<= 500 KB` total) inside `scripts/generate-celestia.test.ts`.
- **ID collisions across inline-mounted SVG pages** → Use unique `celestia-p<N>-...` IDs (and rely on `svgLoader.ts` scoping) so gradients/clipPaths never collide across pages.
