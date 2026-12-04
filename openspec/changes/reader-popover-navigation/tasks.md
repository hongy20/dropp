# Tasks

## 1. Catalog TOC Metadata & Pure Navigation Helpers

- [ ] 1.1 Add `BookTocEntry` and optional `toc?: readonly BookTocEntry[]` to `BookManifest` in `src/books/catalog.ts`, inspect actual page headings in `public/books/*`, and populate verified TOC entries for catalog books (`malaga`, `daily-prophet`, `celestia`, and any newly registered books); update catalog unit tests to assert all `toc` pages are integers within `1..pageCount`.
- [ ] 1.2 Create `src/popoverNavigation.ts` exporting pure helpers `sanitizeToc(toc, pageCount)`, `resolveActiveTocIndex(toc, activePages)`, and `buildThumbnailItems(book, activePages, bookmarks, resolveUrl)`, plus `src/popoverNavigation.test.ts` covering bounds sanitization, spread active-section resolution, and thumbnail active/bookmarked flags; run `npm test` to confirm pass.

## 2. Popover UI, Lazy Thumbnail Strip, and Contents Tab

- [ ] 2.1 Update `reader.html` and `src/style.css` to add an accessible `role="tablist"` (`Pages` | `Contents`, hidden when `toc` is empty), a lazy-loaded horizontal `.reading-popover__thumbs` strip preserving `--page-aspect` with active and bookmarked indicators, and a scrollable `.reading-popover__toc` list inside `#reading-popover` while keeping `Bookmark` and `Bookmarks` directly accessible.
- [ ] 2.2 Wire thumbnail strip lazy rendering, active thumbnail scroll-into-view on open, `Contents` tab switching (including `ArrowLeft`/`ArrowRight` tab keyboard support), active section highlighting, and instant jump + zoom reset + popover close in `src/main.ts`.

## 3. Verification

- [ ] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm zero errors or formatting issues.
- [ ] 3.2 Manually inspect in Chrome (`npm run dev`): open `reader.html?book=malaga` and `reader.html?book=celestia` in portrait and landscape modes, open `.page-indicator`, verify thumbnails lazy-load cleanly with active/bookmark markers, switch to `Contents` to verify active section highlighting and instant jump (including while zoomed in), and confirm `Escape`/outside-click dismissal and zero regressions to native scroll-snap.
