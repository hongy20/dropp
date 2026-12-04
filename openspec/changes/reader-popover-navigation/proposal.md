# Proposal

## Why

In multi-page books like the 18-page *Málaga* brochure, jumping via a bare numeric range scrubber (`1..N`) requires guessing which page holds a given spread or section. Adding a lazy-loaded horizontal page thumbnail strip and an optional Table of Contents (`Contents`) tab inside the existing bottom `#reading-popover` lets readers visually browse pages and jump to named chapters without adding any top-bar chrome.

## What Changes

- Extend `BookManifest` in `src/books/catalog.ts` with `BookTocEntry` (`{ readonly title: string; readonly page: number }`) and an optional `readonly toc?: readonly BookTocEntry[]` field, populated with chapter/plate entries for catalog books.
- Add a pure, unit-testable helper module `src/popoverNavigation.ts` (with `src/popoverNavigation.test.ts`) to sanitize TOC entries against `1..pageCount`, resolve the active TOC entry for the current visible page(s), and build thumbnail strip view-model descriptors (`pageNumber`, `svgPath`, `isActive`, `isBookmarked`).
- Upgrade `#reading-popover` in `reader.html`, `src/main.ts`, and `src/style.css`:
  - Keep the popover compact (`width: min(360px, calc(100vw - 24px))`) with the current page header, `Bookmark` toggle, and saved `Bookmarks` list directly accessible.
  - Render an accessible `role="tablist"` (`Pages` | `Contents`) with keyboard arrow support whenever the active book defines `toc` entries; omit the tablist and render the `Pages` view directly when `toc` is absent.
  - **`Pages` view (default)**: lazy-loaded horizontal scrollable thumbnail strip (`<img loading="lazy" decoding="async">`) preserving the book's `--page-aspect`, highlighting active page(s), showing a bookmark dot on bookmarked thumbnails, auto-scrolling the active thumbnail into view on open, paired with the existing `1..N` range scrubber below.
  - **`Contents` view**: compact scrollable TOC list (`title` + `Page N`) highlighting the current section; clicking any thumbnail or TOC item executes the existing instant discrete jump (`jumpToPageInstant`, resetting zoom if zoomed) and closes the popover cleanly.
- **Out of scope**: Offline PWA caching / service workers, adding top-bar buttons, JS-animated scroll transitions, or full-text search.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Extend `BookManifest` with optional `toc` chapter/section entries (`{ title, page }`) validated within `1..pageCount`.
- `book-scroller`: Extend the `.page-indicator` popover to include a lazy-loaded horizontal page thumbnail strip and an optional `Contents` TOC tab alongside saved bookmarks and the page scrubber.

## Impact

- Affected files (during implementation): `src/books/catalog.ts`, new `src/popoverNavigation.ts`, new `src/popoverNavigation.test.ts`, `reader.html`, `src/main.ts`, `src/style.css`.
- Zero new runtime dependencies; preserves native CSS `scroll-snap` navigation at `scale = 1` and minimal top corner chrome.
