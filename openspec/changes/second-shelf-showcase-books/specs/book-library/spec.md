# Spec Delta

## ADDED Requirements

### Requirement: Second-row procedural showcase books

The repository SHALL include a deterministic generator script (`scripts/generate-second-shelf.ts`) producing three 6-page `1000 / 1414` static SVG books (`flora-botanica`, `arcadia-blueprints`, and `kaleido-folio`) registered in `src/books/catalog.ts`, with spine-aligned `(2, 3)` and `(4, 5)` spreads, pure-vector cyanotype plates for `arcadia-blueprints`, looping APNG plates (`data-animated="true"`, `data-frame-ms`) for the kinetic books, and native `<a href>` links.

#### Scenario: Catalog registers six books across two landscape rows and all pages load cleanly

- **WHEN** `index.html` or `reader.html?book=<id>` loads from `src/books/catalog.ts` for `flora-botanica`, `arcadia-blueprints`, or `kaleido-folio`
- **THEN** `index.html` displays six books across two 3-column landscape rows (three 2-column portrait rows) and all six static SVG pages per new book load cleanly with zero 404s

#### Scenario: Generator deterministically reproduces lightweight vector and APNG output

- **WHEN** `npm run generate:books` runs twice in succession
- **THEN** both runs produce byte-identical SVG files with unique internal SVG IDs, native `<a href>` links, pure-vector drafting for `arcadia-blueprints`, valid embedded APNG chunks (`data-animated="true"`, bounded `data-frame-ms`) for `flora-botanica` and `kaleido-folio`, and compact size (`<= 500 KB` per book)

#### Scenario: Interior landscape spreads align seamlessly across the central spine

- **WHEN** `reader.html?book=<id>` is viewed in landscape double-page spread mode on spreads `(2, 3)` and `(4, 5)` for any of the three new titles
- **THEN** border rules, botanical stems, blueprint dimension lines, and geometric motifs meet continuously across the right edge of pages `2`/`4` (`x = 1000`) and left edge of pages `3`/`5` (`x = 0`) while remaining legible per page in portrait mode
