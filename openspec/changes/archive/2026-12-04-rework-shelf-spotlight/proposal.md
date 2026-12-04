# Proposal

## Why

The wooden bookshelf spotlight in `src/library.css` should present a moody, dark gallery resting ambiance by default—rather than brightly lighting all books until hover—and illuminate only the hovered or keyboard-focused book with a wide, soft-topped overhead spotlight beam without making the book jump vertically.

## What Changes

- Set the bookshelf resting state on `index.html` to a dark-room gallery ambiance by default (`.cabinet` ambient darkening veil and dimmed `.book-card` covers while preserving recognizability and shelf board continuity).
- Rework the pure-CSS hover and keyboard `:focus-visible` spotlight on `index.html` into a wide, soft-topped overhead volumetric light beam overlaid **on top of** the active book cover (`pointer-events: none`, blurred feathered top aperture and penumbra, zero sharp apex or rectangular clip lines), paired with full cover illumination and a warm bounce highlight onto the honey-oak shelf ledge beneath it.
- Keep all books stationary on hover and focus (remove vertical cover lift/jump transforms; illumination and spotlight alone highlight the selected book), while preserving keyboard focus visibility, metadata legibility, zero JS, zero external assets, and `prefers-reduced-motion` support.
- **Out of scope**: JavaScript pointer-tracking spotlights, external image textures, reading progress overlays, and reader controls.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-library`: Rework the hover/focus spotlight requirement so an overhead triangular gradient beam overlays the selected book cover while all other books on the shelf are placed in the dark.

## Impact

- Affected files (during implementation): `src/library.css` (and `index.html` only if an inert backdrop veil element is needed; pure CSS on `.cabinet` / `.shelf` / `.book-card` is preferred).
- No changes to `src/library.ts`, `src/books/catalog.ts`, `reader.html`, `settings.html`, or runtime dependencies.
