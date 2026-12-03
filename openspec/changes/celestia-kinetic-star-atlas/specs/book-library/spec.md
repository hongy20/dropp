# Spec Delta

## ADDED Requirements

### Requirement: Procedurally generated kinetic star atlas showcase book

The repository SHALL include a deterministic, zero-dependency generator script (`scripts/generate-celestia.ts`) producing 6 static SVG pages (`public/books/celestia/page_1.svg`..`page_6.svg`) registered in `src/books/catalog.ts` (`id: "celestia"`, `pageCount: 6`, `aspectRatio: "1000 / 1414"`), featuring embedded looping APNG plates (`data-animated="true"`, `data-frame-ms`), continuous spreads across `(2, 3)` and `(4, 5)`, accessible SVG text, and native `<a href>` links.

#### Scenario: Catalog registers Celestia and all six SVG pages load cleanly

- **WHEN** `index.html` or `reader.html?book=celestia` loads from `src/books/catalog.ts`
- **THEN** the bookshelf renders `Celestia` (`title: "Celestia"`, `subtitle: "A Kinetic Star Atlas"`) as the 3rd showcase book and all 6 static SVG pages (`page_1.svg`..`page_6.svg`) load with embedded looping APNG plates and zero 404s

#### Scenario: Generator deterministically reproduces lightweight SVG/APNG output

- **WHEN** `npm run generate:celestia` runs twice in succession
- **THEN** both runs produce byte-identical SVG files with valid embedded APNG chunks, `data-animated="true"` + bounded `data-frame-ms` attributes, zero external assets, and compact total file size

#### Scenario: Interior landscape spreads align seamlessly across the central spine

- **WHEN** `reader.html?book=celestia` is viewed in landscape double-page spread mode on spreads `(2, 3)` and `(4, 5)`
- **THEN** ecliptic arcs, border rules, and deep-sky celestial artwork meet continuously across the right edge of pages `2`/`4` (`x = 1000`) and the left edge of pages `3`/`5` (`x = 0`) while remaining readable per page in portrait mode
