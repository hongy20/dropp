# Tasks

## 1. Procedural Kinetic Atlas Generator & Tests

- [x] 1.1 Create `scripts/generate-celestia.ts` reusing `scripts/png.ts` and `scripts/apng.ts` to procedurally render looping RGBA APNG plates (solar-system orrery, lunar/planetary ecliptic cycle, shimmering aurora borealis & pulsing pulsar, and twinkling starfield) embedded into 6 static `1000 x 1414` SVG pages (`public/books/celestia/page_1.svg`..`page_6.svg`) with `data-animated="true"` / `data-frame-ms="80"`, continuous spine-aligned spreads `(2, 3)` and `(4, 5)`, accessible SVG `<text>`, and native `<a href>` observatory links; add `"generate:celestia": "node scripts/generate-celestia.ts"` to `package.json`.
- [x] 1.2 Create `scripts/generate-celestia.test.ts` verifying byte-for-byte determinism across repeated runs, valid APNG (`acTL`/`fcTL`/`fdAT`) signatures, `data-animated="true"` and `data-frame-ms` attributes, unique SVG IDs, native `<a href>` links, and lightweight file sizes (`<= 500 KB` total), then run `npm test` to confirm pass.

## 2. Generate Pages & Register Catalog Entry

- [x] 2.1 Run `npm run generate:celestia` to generate `public/books/celestia/page_1.svg` through `page_6.svg` and inspect generated output sizes.
- [x] 2.2 Register `celestia` (`title: "Celestia"`, `subtitle: "A Kinetic Star Atlas"`, `pageCount: 6`, `aspectRatio: "1000 / 1414"`) in `src/books/catalog.ts` and add/update unit test assertions covering `resolveBook("celestia")` and `getBookPagePaths()`; verify `npm test` passes.

## 3. Verification

- [x] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm zero errors or formatting issues.
- [ ] 3.2 Manually inspect `Celestia` in Chrome (`npm run dev`): verify it appears as the 3rd book on `index.html`, open `reader.html?book=celestia` across portrait and landscape `Curl`, `Slide`, and `Stack` modes to confirm animated APNG plates loop smoothly in WebGL2, spreads `(2, 3)` and `(4, 5)` align cleanly across the spine, and `<a href>` links remain clickable.
