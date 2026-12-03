# Proposal

## Why

The wooden bookshelf spotlight in `src/library.css` currently renders a rectangular glow behind `.book-card` (`z-index: -1`) and only lightly fades sibling covers (`opacity: 0.72`). Instead of reading as a focused overhead spotlight illuminating one book in a darkened gallery bay, the box boundaries show around the card and unlit sibling books remain too bright.

## What Changes

- Rework the pure-CSS hover and keyboard `:focus-visible` spotlight on `index.html` into an overhead triangular light beam overlaid **on top of** the active book cover (`pointer-events: none`) with a smooth top-to-bottom warm gradient and warm bounce highlight onto the honey-oak shelf ledge beneath it.
- Plunge all non-selected sibling books on the shelf into dramatic darkness while a book is hovered or focused so only the lit book stands out from the dark, without dimming `.shelf__item` shelf boards or shifting layout.
- Preserve the comfortable full-lit resting state when no book is hovered or focused, keyboard focus visibility, metadata legibility, zero JS, zero external assets, and `prefers-reduced-motion` support.
- **Out of scope**: JavaScript pointer-tracking spotlights, external image textures, reading progress overlays, and reader controls.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Rework the hover/focus spotlight requirement so an overhead triangular gradient beam overlays the selected book cover while all other books on the shelf are placed in the dark.

## Impact

- Affected files (during implementation): `src/library.css` (and `index.html` only if an inert backdrop veil element is needed; pure CSS on `.cabinet` / `.shelf` / `.book-card` is preferred).
- No changes to `src/library.ts`, `src/books/catalog.ts`, `reader.html`, `settings.html`, or runtime dependencies.
