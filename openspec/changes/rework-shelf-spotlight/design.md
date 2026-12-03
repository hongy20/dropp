# Design

## Context

See [proposal.md](proposal.md) for motivation. Currently, [library.css](../../../src/library.css) renders `.book-card::before` behind `.book-card` (`z-index: -1`) using a narrow `conic-gradient` plus `radial-gradient`, which exposes a rounded box around the cover and leaves unlit sibling cards at `opacity: 0.72` / `brightness(0.86)`. Furthermore, `.shelf__item::after` renders the shared `300vw` wooden shelf board beneath each row, so any `opacity` or `filter` placed directly on `.shelf__item` would corrupt or clip the shelf boards.

## Goals / Non-Goals

**Goals:**

- Cast a realistic pure-CSS overhead triangular light beam across the _front_ of the active book cover (`pointer-events: none`), fading smoothly from top to bottom and pooling warmly onto the honey-oak shelf ledge beneath the book.
- Darken all non-selected books dramatically ("placed in the dark") while keeping the active book, its title/metadata, and `:focus-visible` indicator crisp and readable.
- Keep the implementation 100% CSS in `src/library.css` with zero JS, zero external assets, and zero shelf-board stacking glitches.

**Non-Goals:**

- Mouse-tracking spotlight angles via JavaScript.
- Altering shelf column counts or book card sizing.

## Decisions

1. **Front-overlaid triangular beam via `.book-card__cover` / `.book-card` pseudo-element with soft feathered clip**
   - **Decision**: Render the overhead beam on a `z-index` layer above `.book-card__img` and `.book-card__meta` (or softly blended across the cover face with `pointer-events: none` and `mix-blend-mode: screen` / low-alpha warm cream-gold gradient) shaped as a downward-widening trapezoid/triangle originating above the top edge of the book (`top` bright warm highlight fading smoothly toward `bottom`), paired with a warm floor-bounce glow on the oak ledge directly underneath.
   - **Rationale**: Overlaying the beam on top of the cover (`z-index` above cover artwork) immediately reads as an external overhead lamp shining onto the book rather than a card backglow, while keeping rectangular box edges invisible by clipping/feathering the beam horizontally inside a wider pseudo-element or radial/linear mask.
   - **Alternatives considered**: Keeping `z-index: -1` behind the cover (fails to illuminate the cover face and always looks like a backdrop halo); adding SVG `<filter>` overlays (unnecessary DOM complexity compared to pure CSS gradients).

2. **High-contrast dark-room dimming targeted strictly at unselected `.book-card` elements**
   - **Decision**: Use `.shelf:has(.book-card:hover, .book-card:focus-visible) .shelf__item:not(:has(.book-card:hover, .book-card:focus-visible)) .book-card` with strong darkening (e.g., `filter: brightness(0.24) contrast(1.06) saturate(0.65)` and deeper cast shadow, avoiding `opacity` washout against the warm oak wall) plus an optional pure-CSS cabinet ambient darkening veil (`z-index: 1`, below active `.book-card` at `z-index: 3` and below `.shelf__item::after` board or layered carefully so active card & its shelf ledge shine out).
   - **Rationale**: `filter: brightness(...)` darkens the actual cover colors into realistic low-light shadow without letting the bright golden-oak wall bleed through like low `opacity` does. Keeping selectors strictly on `.book-card` prevents `.shelf__item::after` shelf boards from inheriting a stacking context or getting dimmed unevenly across columns.
   - **Alternatives considered**: Dimming `.shelf__item` directly (rejected because `.shelf__item::after` owns the full-width wooden board for the entire row).

## Risks / Trade-offs

- **Front overlay reducing `.book-card__meta` text contrast** → Keep beam alpha modest (`~0.28–0.38` at top, tapering to `~0.08–0.14` over the bottom metadata scrim) and keep `.book-card__meta` dark gradient scrim intact so white/cream typography stays WCAG-legible.
- **Dimming `.cabinet` background without hiding shelf boards** → Test stacking order of `.shelf__item::after` (`z-index: 0`), `.book-card` resting (`z-index: 2`), and active `.book-card` (`z-index: 3`) in Chrome across both portrait (2-column) and landscape (3-column) rows, including partial rows.
