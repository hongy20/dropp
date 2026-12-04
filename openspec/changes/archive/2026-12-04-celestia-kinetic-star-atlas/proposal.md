# Proposal

## Why

Dropp's wooden bookshelf currently holds two books—`Málaga` (`public/books/malaga/page_1.svg`, a static 18-page brochure) and `The Daily Prophet` (`public/books/daily-prophet/page_1.svg`, a 4-page cartoon broadsheet)—which also leaves the 3-column landscape shelf row incomplete. Neither title was crafted specifically around Dropp's across-the-spine double-page spread layout or dark-ground illuminated bookbinding contrast.

## What Changes

- Add a third showcase book—_**Celestia: A Kinetic Star Atlas**_ (`id: "celestia"`, 6 pages, aspect ratio `1000 / 1414`)—completing the 3-column landscape shelf row with a midnight-indigo and antique-gold astronomical field atlas.
- Create a deterministic, zero-dependency generator script (`scripts/generate-celestia.ts`, wired to `npm run generate:celestia`) reusing `scripts/png.ts` and `scripts/apng.ts` to synthesize procedural RGBA kinetic APNG plates embedded inside crisp copperplate-inspired vector SVG pages (`public/books/celestia/page_1.svg`..`page_6.svg`):
  - **Page 1 (Front Cover)**: Gold-foil astrolabe medallion framing an orbiting procedural brass solar-system orrery APNG on midnight-navy linen.
  - **Pages 2–3 (Spread 1 — _The Clockwork Ecliptic_)**: Continuous across-the-spine celestial chart uniting left and right pages across the central gutter, featuring constellation linework, a kinetic lunar-phase & planetary orbit APNG centerpiece, classical margin notes, and native `<a href>` observatory reference links.
  - **Pages 4–5 (Spread 2 — _Phenomena of the Deep Sky_)**: Continuous across-the-spine deep-sky plate featuring a shimmering procedural aurora borealis wave and pulsing pulsar/comet APNG plate, orbital data tables, and vector diagrams.
  - **Page 6 (Back Cover)**: Illuminated colophon, celestial legend, and twinkling starfield medallion APNG.
- Register `celestia` in `src/books/catalog.ts` and mark animated pages with `data-animated="true"` and `data-frame-ms` so Dropp's existing WebGL2 HTML-in-Canvas refresh pipeline (`src/gl/animatedPages.ts`) animates them out of the box.
- **Out of scope**: External raster assets, runtime dependencies, or changes to WebGL curl shaders and `animatedPages.ts`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Add a requirement for the procedurally generated 6-page kinetic star atlas showcase book (`celestia`), its deterministic zero-dependency generator script, continuous landscape spread composition, and `data-animated` contract.

## Impact

- Affected files (during implementation): new `scripts/generate-celestia.ts`, `scripts/generate-celestia.test.ts`, `public/books/celestia/page_1.svg`..`page_6.svg`, `package.json` (`generate:celestia` script), `src/books/catalog.ts`, and any catalog tests.
- Zero runtime dependencies; zero modifications to `src/gl/` shaders or `animatedPages.ts`.
