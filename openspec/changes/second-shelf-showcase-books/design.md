# Design

## Context

See [proposal.md](proposal.md) for motivation. `src/books/catalog.ts` currently lists three books (`malaga`, `daily-prophet`, `celestia`), which fill one landscape row on `index.html`. Extending the catalog with a second row of three 6-page books exercises the eye-level 3D perspective scrolling bookshelf (`perspective-bookshelf-scroll`) out of the box and showcases distinct print aesthetics across Dropp's curl, zoom, and animation capabilities.

## Goals / Non-Goals

**Goals:**

- Produce three visually distinct, high-craft 6-page showcase books (`flora-botanica`, `arcadia-blueprints`, `kaleido-folio`) with zero external assets or runtime dependencies.
- Reuse `scripts/png.ts` and `scripts/apng.ts` cleanly for deterministic procedural APNG generation on `flora-botanica` and `kaleido-folio`, while keeping `arcadia-blueprints` 100% pure vector SVG so 4× zoom reveals razor-sharp hairline drafting.
- Compose spreads `(2, 3)` and `(4, 5)` across `x = 1000` / `x = 0` so double-page landscape spreads join cleanly across the central gutter.

**Non-Goals:**

- Modifying existing books (`malaga`, `daily-prophet`, `celestia`), `src/gl/` shaders, or `src/gl/animatedPages.ts`.
- Adding external fonts, external raster textures, or runtime npm dependencies.

## Decisions

1. **Single deterministic generator module `scripts/generate-second-shelf.ts`**
   - **Decision**: Author one shared TypeScript generator script executed directly by Node 26 (`npm run generate:books` → `node scripts/generate-second-shelf.ts`) exporting pure generation helpers (`generateSecondShelfBooks()`) alongside a CLI entry guard so Vitest can test determinism and byte constraints in-process.
   - **Rationale**: Mirrors `scripts/generate-celestia.ts` and keeps shared SVG framing, deterministic PRNG, and indexed APNG helpers together without duplicating boilerplate across three scripts.
   - **Alternatives considered**: Three separate generator scripts (unnecessary duplication of palette/APNG/SVG framing utilities).

2. **One pure-vector blueprint book + two kinetic APNG books**
   - **Decision**: Keep `arcadia-blueprints` pure vector SVG (no embedded APNG, so `data-animated` is omitted) with 0.5–1.5 px technical linework, dimension callouts, and isometric axonometric drawings; embed compact indexed RGBA APNG plates (`data-animated="true"`, `data-frame-ms="90"` / `"80"`) in `flora-botanica` (gentle botanical wind/pollen drift & bloom opening) and `kaleido-folio` (rotating optical moiré & geometric phase rings).
   - **Rationale**: Exercises both crisp 4× zoom vector linework and WebGL2 animated APNG refresh across distinct palettes (cream herbarium, Prussian cyanotype, Bauhaus print).

3. **Bounded payload budget (`<= 500 KB` per book)**
   - **Decision**: Keep embedded procedural APNG dimensions compact (`~200x200` to `260x260`, 10–12 frames) with indexed 256-color palettes and deterministic PRNG so each 6-page book stays well under `500 KB` total.
   - **Rationale**: Fast static loading on GitHub Pages and smooth WebGL2 `texElementSubImage2D` texture uploads.

## Risks / Trade-offs

- **Bundle/repo asset size growth from 18 new SVG pages** → Indexed APNG frames + pure vector SVG keep total new asset footprint compact (`< 1.5 MB` across all three books combined), enforced in `scripts/generate-second-shelf.test.ts`.
- **Duplicate SVG IDs across pages in inline DOM mounting** → Prefix every `<defs>` ID with book- and page-unique tokens (even though `src/svgLoader.ts` also scopes IDs at runtime).
