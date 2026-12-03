# Tasks

## 1. Reading Progress & Bookmarks Store

- [ ] 1.1 Create `src/readingStore.ts` (`readBookProgress`, `saveLastPage`, `toggleBookmark`, `removeBookmark`, `resolveInitialPage`, `computeProgressRatio`) with storage error handling and integer bounds validation, plus comprehensive unit tests in `src/readingStore.test.ts`; verify `npm test` passes.

## 2. Interactive Page Indicator & Jump/Bookmark Popover

- [ ] 2.1 Update `src/pageIndicator.ts` and `src/pageIndicator.test.ts` to support bookmark active-state display and pausing the `2500 ms` idle auto-fade timer while the popover is open; verify `npm test` passes.
- [ ] 2.2 Update `reader.html`, `src/style.css`, and `src/main.ts` to upgrade `.page-indicator` into an interactive trigger, render the bottom `#reading-popover` (bookmark toggle, saved bookmarks jump/remove list, `1..N` range scrubber), implement instant discrete resume (`?page=` / `#page-` / `lastPage`) and instant jump (resetting zoom if `scale > 1`), and persist `lastPage` cleanly without initial-load race overwrites.

## 3. Bookshelf Progress Display

- [ ] 3.1 Update `src/library.ts` and `src/library.css` to read `src/readingStore.ts` and display a thin progress bar along the bottom edge of `.book-card__cover` plus `Page N / Total` or `Finished` status text in `.book-card__meta` (staying strictly inside `.book-card__cover` above the wooden board); verify in Chrome across portrait and landscape rows.

## 4. Verification

- [ ] 4.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build`, confirming zero errors or regressions (and confirming `src/` contains zero JS page-turn navigation listeners or animated scroll physics).
- [ ] 4.2 Manually test in Chrome (`npm run dev`): turn pages, reload to verify automatic resume in portrait and landscape, test `?page=N` override, bookmark/unbookmark and jump via `.page-indicator` popover & scrubber, and verify progress bar + `Finished` badge on `index.html`.
