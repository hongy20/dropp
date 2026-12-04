# Proposal

## Why

The dark-room gallery bookshelf spotlight on `index.html` relies solely on CSS `:hover` and `:focus-visible`, so visitors on touch devices (`(hover: none)`) cannot preview or toggle a book's spotlight without immediately navigating away to `reader.html`. Supporting a two-tap touch spotlight lets touch users inspect books under the overhead beam and dismiss the spotlight back into the dark gallery before choosing to open a book.

## What Changes

- Add **two-tap touch spotlight selection** on `index.html`:
  - First touch tap on an unlit `.book-card` turns on that book's spotlight (`data-spotlight="true"`), turns off any previously spotlighted book, and prevents immediate navigation.
  - Second touch tap on the already-spotlighted `.book-card` lets the native `<a href="./reader.html?book=<id>">` link navigate directly to the reader.
  - Tapping outside any `.book-card` (cabinet backdrop, shelf board, header whitespace) or pressing `Escape` dismisses the active spotlight back to the resting dark-room ambiance.
- Keep desktop mouse clicks and keyboard `Enter` completely unchanged (single click or single `Enter` navigates immediately), clear any lingering touch spotlight when mouse interaction resumes on hybrid devices, and clear stale state on `pageshow` (bfcache restore after navigating back from the reader).
- Gate CSS `:hover` spotlight rules behind `@media (hover: hover)` so mobile Chrome's sticky `:hover` cannot fight `data-spotlight="true"`, while keeping `:focus-visible` and `[data-spotlight="true"]` unconditional.
- Add a pure-CSS micro-cue on touch-spotlighted cards (`.book-card[data-spotlight="true"] .book-card__pages::after`) showing `" · Tap to open"` without extra DOM nodes or layout shift.
- Implement a small, unit-testable DOM controller in `src/shelfSpotlight.ts` (wired from `src/library.ts`) with Vitest unit tests in `src/shelfSpotlight.test.ts`.
- **Out of scope**: Reworking the spotlight beam graphics (covered by `rework-shelf-spotlight`), global header light switches, long-press handlers, or reader touch gestures.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Update the landing page navigation and shelf spotlight requirements to support two-tap touch spotlight toggling, tap-outside / `Escape` dismissal, sticky-hover prevention on touch devices, and a tap-to-open visual cue while preserving single-click mouse and keyboard navigation.

## Impact

- Affected files (during implementation): `src/shelfSpotlight.ts` (new), `src/shelfSpotlight.test.ts` (new), `src/library.ts`, `src/library.css`.
- Zero new runtime dependencies; zero touch-scroll listeners (`touchstart`/`touchmove`); `index.html`, `src/books/catalog.ts`, `reader.html`, and `settings.html` remain untouched.
