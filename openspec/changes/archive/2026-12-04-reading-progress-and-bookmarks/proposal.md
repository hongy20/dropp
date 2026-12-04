# Proposal

## Why

Closing or switching books resets `reader.html` back to Page 1, the wooden bookshelf in `index.html` shows no reading progress, and visitors cannot save bookmarks or jump quickly across multi-page books like the 18-page _Málaga_ brochure. At the same time, reader top chrome must stay uncluttered so visitors focus on reading.

## What Changes

- Add a pure, browser-persisted reading progress and bookmarks store (`src/readingStore.ts`, `localStorage` key `dropp:reading-progress`) keyed by `bookId`, tracking `lastPage` (1-based) and sorted unique `bookmarks: number[]`.
- Automatically persist active reading progress as pages turn and restore the saved page on book open via a one-shot instant discrete jump (`scrollIntoView({ behavior: "instant", inline: "center", block: "center" })`), honoring explicit `?page=<n>` or `#page-<n>` overrides and adding zero JS scroll animation physics.
- Upgrade the existing bottom-centered `.page-indicator` into an interactive trigger button (showing a subtle bookmark mark when any visible page is bookmarked and pausing auto-fade while open) that toggles a compact bottom popover drawer offering:
  - Toggle bookmark for the current page/spread
  - Saved bookmarks list with instant discrete jump and remove action
  - Discrete jump-to-page range scrubber (`1..N`)
- Display subtle reading progress on each bookshelf card in `index.html`: a thin progress bar along the bottom edge of `.book-card__cover` plus progress status text inside `.book-card__meta` (`Page N / Total`, `Finished`, or default `N pages` when unread).
- **Out of scope**: Adding any new top-bar buttons, cloud sync, text highlights/annotations, or JS-animated page transitions.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-scroller`: Scope one-shot instant `scrollIntoView` solely for saved-position resume and discrete bookmark/scrubber jumps; upgrade `.page-indicator` into an interactive bookmark/jump popover trigger; add per-book reading progress persistence/resume and bookmark/jump-to-page popover requirements.
- `book-library`: Add subtle per-book reading progress display inside `.book-card__cover` / `.book-card__meta` on `index.html`.

## Impact

- Affected files (during implementation): new `src/readingStore.ts` + `src/readingStore.test.ts`, `reader.html`, `src/main.ts`, `src/pageIndicator.ts`, `src/pageIndicator.test.ts`, `src/style.css`, `src/library.ts`, `src/library.css`.
- Zero new runtime dependencies; preserves native CSS `scroll-snap` physics at `scale = 1`.
