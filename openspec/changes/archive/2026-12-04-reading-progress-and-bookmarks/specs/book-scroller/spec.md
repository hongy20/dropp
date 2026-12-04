# Spec Delta

## MODIFIED Requirements

### Requirement: Zero-JS navigation physics and no DOM movement

All page-turn dragging, touch tracking, momentum, and snapping at `scale === 1` SHALL come exclusively from native CSS scrolling. The codebase SHALL NOT use JS animation libraries, animate scroll offsets, or register pointer, touch, or wheel listeners for page-turn navigation; scoped listeners MAY handle zoom/pan while zoomed, and one-shot `scrollIntoView({ behavior: "instant" })` MAY execute strictly for initial saved-page resume or discrete bookmark/scrubber jumps.

#### Scenario: Static inspection confirms zero navigation listeners or DOM movement

- **WHEN** `src/` is searched for page-turn navigation handlers or animated scroll/position mutations (`style.transform` for page motion, `scrollTo` smooth animations)
- **THEN** zero page-turn navigation listeners or JS scroll animations are found, page turning at `scale = 1` uses native CSS `scroll-snap` only, and discrete jumps occur solely on initial resume or explicit bookmark/scrubber selection

### Requirement: Bottom-centered page number badge

The reader SHALL display the active page indicator (`.page-indicator`) outside `.page__content` and `<canvas>` as an interactive `<button>` centered near the bottom edge, formatting portrait pages as `Page N / Total` and landscape spreads as `Pages L–R / Total` (or `Page N / Total` on single-sided cover/back spreads), indicating when any visible page is bookmarked, toggling the bookmarks/jump popover, and auto-fading after `2500 ms` of inactivity while the popover is closed.

#### Scenario: Page number badge is centered at the bottom of each page

- **WHEN** the reader displays page `1` or interior landscape spread `(2, 3)`
- **THEN** `.page-indicator` renders outside `.page__content` and `<canvas>` horizontally centered near the bottom of the viewport showing `Page 1 / Total` or `Pages 2–3 / Total` plus an accessible bookmark state indicator when any visible page is bookmarked

#### Scenario: Page indicator auto-fades after idle period and wakes on interaction

- **WHEN** the bookmarks/jump popover is closed and no page change or user interaction occurs for `2500 ms`
- **THEN** `.page-indicator` fades out smoothly (`opacity: 0`, respecting `prefers-reduced-motion`), and immediately fades back in when the user turns a page or interacts via pointer, wheel, or keyboard

## ADDED Requirements

### Requirement: Persisted reading progress and automatic resume

`reader.html` SHALL persist the active 1-based page number per book ID in `localStorage` (`dropp:reading-progress`, degrading safely if storage is unavailable) on page change, and SHALL restore the saved page on load via an instant discrete jump to the target `.page` (portrait) or `.spread` (landscape), overridden when `?page=<n>` or `#page-<n>` is present.

#### Scenario: Reopening a book resumes at the last-read page

- **WHEN** a visitor reads to page `7` of a book, leaves, and reopens `reader.html?book=<id>` without `?page=` or `#page-`
- **THEN** the reader opens directly at page `7` (or its owning landscape spread) via an instant jump and updates `.page-indicator` and WebGL rendering immediately

#### Scenario: Explicit URL page parameter or hash overrides saved progress

- **WHEN** a visitor opens `reader.html?book=<id>&page=3` or `#page-3` while page `7` is saved
- **THEN** the reader opens at page `3` cleanly without JS animation

### Requirement: Per-book bookmarks and jump-to-page popover

Activating `.page-indicator` SHALL open a compact bottom popover above `.page-indicator` with controls to bookmark/unbookmark the current page, jump directly to or remove any saved bookmark for the current book, and scrub via a range input (`1..N`) to jump instantaneously to any page; the popover SHALL close on jump, `Escape`, or outside click, and reset zoom to `scale = 1` before jumping if zoomed in.

#### Scenario: Visitor bookmarks a page and jumps back to it later

- **WHEN** a visitor opens the `.page-indicator` popover, toggles bookmark on page `5`, navigates elsewhere, and later selects bookmark `5` in the popover
- **THEN** the bookmark persists across reloads, the reader jumps instantaneously to page `5`, and the popover closes cleanly

#### Scenario: Visitor uses the page scrubber to jump directly to a page

- **WHEN** a visitor opens the `.page-indicator` popover and selects page `14` on the page scrubber
- **THEN** the reader jumps instantaneously to page `14` (or its owning spread in landscape) and updates `.page-indicator`
