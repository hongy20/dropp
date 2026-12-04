# Design

## Context

See [proposal.md](proposal.md) for motivation. `reader.html` already includes `#reading-popover` anchored above `.page-indicator` (`src/main.ts`, `src/style.css`), with pointer/wheel event isolation (`stopPropagation()`), auto-fade pause while open, and `jumpToPageInstant()` handling zoom reset and one-shot discrete `scrollIntoView({ behavior: "instant" })`.

## Goals / Non-Goals

**Goals:**

- Make page browsing visual and immediate inside `#reading-popover` via a lazy-loaded SVG thumbnail strip (`Pages`) and an optional `Contents` TOC tab.
- Keep saved bookmarks and the `1..N` range scrubber immediately usable without adding extra clicks or cluttering the top reader chrome.
- Keep pure view-model logic (`sanitizeToc`, `resolveActiveTocIndex`, `buildThumbnailItems`) decoupled from DOM code and unit-tested in Vitest.

**Non-Goals:**

- Service-worker offline caching, new top-bar buttons, full-text search, or smooth JS-animated jumps.
- Rendering live WebGL mini-canvases inside the popover (`<img loading="lazy">` pointing at static SVG assets is zero-GPU-cost and avoids touching HTML-in-Canvas textures).

## Decisions

1. **Reuse static `page_N.svg` URLs via `<img loading="lazy">` for thumbnails**
   - **Decision**: Render each thumbnail button in `#popover-thumbnails` with `<img loading="lazy" decoding="async" src={resolveSvgUrl(pagePath)}>` sized using `--page-aspect` (`height: 72px; aspect-ratio: var(--page-aspect)`), building thumbnail nodes lazily the first time the popover opens.
   - **Rationale**: Zero duplicate WebGL textures, zero inline SVG ID collisions, and deferred image decoding until the popover is opened and scrolled horizontally.

2. **Optional `toc` metadata on `BookManifest` with automatic `Contents` tab gating**
   - **Decision**: Add `readonly toc?: readonly BookTocEntry[]` (`{ title, page }`) to `BookManifest` in `src/books/catalog.ts`. Populate verified TOC entries for catalog books (`malaga`, `daily-prophet`, `celestia`, and the second-shelf books once registered—or safeguard gracefully if a book omits `toc`). When `sanitizeToc(book.toc, book.pageCount)` returns empty, hide the `role="tablist"` bar and show the `Pages` panel directly.
   - **Rationale**: Keeps `toc` optional for future books without rendering an empty `Contents` tab.

3. **Keep bookmarks visible outside tabs**
   - **Decision**: Keep the `#reading-popover__header` (`Page N / Total` + `Bookmark` toggle) and `#popover-bookmarks-list` outside the `Pages` / `Contents` tabpanels so bookmark toggling and jumping work in one click regardless of the active tab.
   - **Rationale**: Preserves existing UX expectations from `reading-progress-and-bookmarks`.

4. **Horizontal wheel-isolation inside `#reading-popover`**
   - **Decision**: `#reading-popover` already stops propagation of `pointerdown` and `wheel` so scrolling the thumbnail strip or TOC list never scrolls `.book` underneath; clicking any thumbnail or TOC item resets zoom (`jumpToPageInstant`), closes the popover, and leaves native scroll-snap clean.

## Risks / Trade-offs

- **Málaga TOC titles matching actual page content** → During implementation (`tasks.md`), inspect the headings/titles inside `public/books/malaga/page_1.svg`..`page_18.svg` (and the other books) rather than guessing section titles so every `toc` entry accurately matches its page.
- **Popover height on compact mobile viewports** → Constrain `.reading-popover` to `max-height: min(68dvh, 420px)` with `overflow-y: auto` and compact `72px` thumbnail height so it never collides with top chrome on short viewports.
