# Design

## Context

See [proposal.md](proposal.md) for motivation. Currently, `reader.html` starts at `scrollLeft = 0` on every load, `.page-indicator` is a passive `<output>` element (`src/pageIndicator.ts`), and `index.html` (`src/library.ts`) only displays total page counts. Per `AGENTS.md`, `reader.html` must never add JS page-turn physics or animated scroll loops, and top chrome must remain minimal.

## Goals / Non-Goals

**Goals:**

- Persist per-book `lastPage` and `bookmarks` cleanly in `localStorage` via a zero-dependency pure module (`src/readingStore.ts`).
- Resume saved pages on initial load and perform bookmark / scrubber jumps via discrete, one-shot `scrollIntoView({ behavior: "instant", inline: "center", block: "center" })`.
- Attach the bookmark toggle, saved bookmark list, and jump-to-page scrubber to a compact bottom popover triggered by the existing `.page-indicator` control, adding zero top-bar buttons.
- Surface per-book reading progress subtly inside `.book-card__cover` on `index.html`.

**Non-Goals:**

- Smooth/animated JS scroll transitions when jumping.
- Text-range annotations, bookmark titles/notes, or remote cloud sync.

## Decisions

1. **Pure storage model in `src/readingStore.ts`**
   - **Decision**: Store a single JSON dictionary under `dropp:reading-progress`: `Record<string, { lastPage: number; bookmarks: number[]; updatedAt: number }>`. Provide pure functions accepting optional `StorageLike` (`readReadingMap`, `readBookProgress`, `saveLastPage`, `toggleBookmark`, `removeBookmark`, `resolveInitialPage`, `computeProgressRatio`) with strict integer bounds clamping (`1..pageCount`), sorted deduplicated `bookmarks`, and silent fallback if `localStorage` throws or contains malformed JSON.
   - **Rationale**: Mirrors `src/settingsStore.ts`, keeping storage logic 100% unit-testable in Node/Vitest without DOM dependencies.

2. **One-shot discrete `scrollIntoView({ behavior: "instant" })` scoped to target element**
   - **Decision**: Stamp each `.page` with `data-page="${pageNumber}"` and `id="page-${pageNumber}"`. For initial resume or popover jump to 1-based `targetPage`, find the `.page[data-page="${targetPage}"]` element, locate its enclosing `.spread` when in landscape spread mode (or the `.page` itself in portrait), ensure zoom is reset to `scale = 1` if zoomed, and call `targetEl.scrollIntoView({ behavior: "instant", inline: "center", block: "center" })`, followed by reading active pages and notifying `pageIndicator` / WebGL renderer (`requestPaint()`).
   - **Rationale**: `scrollIntoView({ behavior: "instant" })` works identically across portrait horizontal, portrait vertical, and landscape spread layouts without writing `scrollLeft`/`scrollTop` pixel math or animating anything.
   - **Alternatives considered**: Writing `book.scrollLeft = ...` pixel math (fragile across horizontal/vertical portrait layouts and landscape spreads).

3. **Bookmark & spread semantics**
   - **Decision**: When viewing landscape spread `(2, 3)`, toggling bookmark bookmarks/unbookmarks the visible spread's leading page (`2`, or `1` on `[null, 1]`, or `N` on `[N, null]`), while `.page-indicator` highlights its bookmark state if _any_ visible page in the active spread is in `bookmarks`.
   - **Rationale**: Prevents confusion where a user bookmarks spread `(2, 3)` in landscape and doesn't see a bookmark indicator when reopening in portrait or landscape.

4. **Bottom popover anchored to `.page-indicator`**
   - **Decision**: Convert `<output id="page-indicator">` into `<button id="page-indicator" type="button" aria-expanded="false" aria-controls="reading-popover">` (or pair an `aria-live="polite"` visually-hidden status span if needed so page-turn announcements still work cleanly) and place `<section id="reading-popover" class="reading-popover" hidden>` above it outside `<canvas>`. Pause `.page-indicator` idle auto-fade while `popoverOpen === true` and resume the `2500 ms` timer when closed.
   - **Rationale**: Zero extra top controls; `.page-indicator` is already where visitors look for current page status.

5. **Initial load order & race prevention**
   - **Decision**: Resolve `initialPage` _before_ binding persistence listeners in `main.ts` so the first `onActivePagesChange([1])` during initial mount doesn't overwrite the saved `lastPage` back to `1` before the instant resume jump runs.
   - **Rationale**: Avoids a subtle bug where opening a book at saved page `9` immediately overwrites `lastPage = 1`.

## Risks / Trade-offs

- **Initial `onActivePagesChange` overwriting `lastPage = 1` on open** → Guard `saveLastPage` behind a `hasRestoredInitialPage` flag set right after the one-shot resume jump settles.
- **Popover pointer/wheel events waking or scrolling `.book` underneath** → Stop propagation of pointer/wheel events inside `#reading-popover` (without interfering with native `.book` scroll when closed) and close on outside `pointerdown` or `Escape`.
