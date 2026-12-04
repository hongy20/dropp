# Tasks

## 1. Procedural Second-Shelf Generator & Tests

- [ ] 1.1 Create `scripts/generate-second-shelf.ts` reusing `scripts/png.ts` and `scripts/apng.ts` to deterministically generate three 6-page `1000 x 1414` static SVG showcase books (`flora-botanica`, `arcadia-blueprints`, `kaleido-folio`) under `public/books/<id>/page_1.svg`..`page_6.svg` with continuous spine-aligned spreads `(2, 3)` and `(4, 5)`, pure-vector technical drafting for `arcadia-blueprints`, looping APNG plates (`data-animated="true"`, `data-frame-ms`) for `flora-botanica` and `kaleido-folio`, accessible SVG `<text>`, and native `<a href>` links; add `"generate:books": "node scripts/generate-second-shelf.ts"` to `package.json`.
- [ ] 1.2 Create `scripts/generate-second-shelf.test.ts` verifying byte-for-byte determinism across repeated generator runs, valid APNG (`acTL`/`fcTL`/`fdAT`) signatures and `data-animated="true"` / `data-frame-ms` attributes on animated pages, pure-vector output on `arcadia-blueprints`, unique SVG IDs, native `<a href>` links, and compact size (`<= 500 KB` per book), then run `npm test` to confirm pass.

## 2. Generate Assets & Register Catalog Entries

- [ ] 2.1 Run `npm run generate:books` to generate `public/books/flora-botanica/`, `public/books/arcadia-blueprints/`, and `public/books/kaleido-folio/` (`page_1.svg`..`page_6.svg`) and verify generated sizes.
- [ ] 2.2 Register `flora-botanica`, `arcadia-blueprints`, and `kaleido-folio` in `src/books/catalog.ts` (bringing catalog count to 6) and add/update catalog unit tests verifying `resolveBook()` and `getBookPagePaths()` for all 6 books; run `npm test` to confirm pass.

## 3. Verification

- [ ] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm zero errors or formatting issues.
- [ ] 3.2 Manually inspect `index.html` and `reader.html` in Chrome (`npm run dev`): verify 6 books render across 2 landscape rows / 3 portrait rows with eye-level 3D perspective vertical scrolling, and verify each new title in portrait and landscape `Curl`, `Slide`, and `Stack` modes (including 4× zoom clarity on `arcadia-blueprints`, APNG playback on `flora-botanica` and `kaleido-folio`, spine alignment on spreads `(2, 3)` and `(4, 5)`, and clickable `<a href>` links).
