# Proposal

## Why

`src/books/catalog.ts` currently holds three books (`malaga`, `daily-prophet`, and `celestia`), which fit on a single 3-column landscape shelf row on `index.html`. Adding a second row of three distinct showcase titles brings the catalog to six books (2 landscape rows / 3 portrait rows), overflowing `.cabinet` on standard viewports so the eye-level 3D perspective scrolling bookshelf (`perspective-bookshelf-scroll`) is immediately demonstrable on desktop and mobile.

## What Changes

- Create a deterministic, zero-dependency generator script (`scripts/generate-second-shelf.ts`, wired to `"generate:books": "node scripts/generate-second-shelf.ts"` in `package.json`, reusing `scripts/png.ts` and `scripts/apng.ts`) producing three new 6-page `1000 / 1414` static SVG showcase books under `public/books/`:
  1. **`flora-botanica` — _Flora Botanica_** (`subtitle: "Field Notes of the Conservatory"`, 6 pages, `1000 / 1414`): pressed botanical herbarium plates on warm cream rag paper with Latin taxonomy annotations, continuous spine-aligned spreads `(2, 3)` and `(4, 5)`, embedded looping kinetic APNG plates (`data-animated="true"`, `data-frame-ms="90"`), and native `<a href>` conservatory links.
  2. **`arcadia-blueprints` — _Arcadia_** (`subtitle: "Architectural Folio & Blueprints"`, 6 pages, `1000 / 1414`): Prussian-blue cyanotype technical drafting sheets with crisp pure-vector white hairline elevations, isometric cutaways, continuous spine-aligned spreads `(2, 3)` and `(4, 5)` showcasing sharp 4× zoom vector clarity, scale rulers, and native `<a href>` archive links.
  3. **`kaleido-folio` — _Kaleido_** (`subtitle: "Kinetic Optical & Geometric Plates"`, 6 pages, `1000 / 1414`): Bauhaus / op-art print monograph on warm off-white stock with vermilion, cobalt, ochre, and charcoal ink plates, continuous spine-aligned geometric spreads `(2, 3)` and `(4, 5)`, embedded looping kinetic APNG geometric/moiré plates (`data-animated="true"`, `data-frame-ms="80"`), and native `<a href>` exhibition links.
- Register all three titles in `src/books/catalog.ts` (bringing the catalog to 6 entries) and add unit tests in `scripts/generate-second-shelf.test.ts` and catalog tests.
- **Out of scope**: External raster or font assets, runtime dependencies, WebGL shader edits, or modifications to `malaga`, `daily-prophet`, or `celestia`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Add a requirement for three procedurally generated second-row showcase books (`flora-botanica`, `arcadia-blueprints`, `kaleido-folio`), their deterministic generator script, continuous landscape spread composition, and `data-animated` contract on kinetic titles.

## Impact

- Affected files (during implementation): new `scripts/generate-second-shelf.ts`, new `scripts/generate-second-shelf.test.ts`, `public/books/flora-botanica/page_1.svg`..`page_6.svg`, `public/books/arcadia-blueprints/page_1.svg`..`page_6.svg`, `public/books/kaleido-folio/page_1.svg`..`page_6.svg`, `package.json` (`generate:books` script), `src/books/catalog.ts`, and catalog tests.
- Zero runtime dependencies; zero changes to `src/gl/` shaders or `animatedPages.ts`.
