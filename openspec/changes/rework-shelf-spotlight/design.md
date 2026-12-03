# Design

## Context

See [proposal.md](proposal.md) for motivation. Currently, [library.css](../../../src/library.css) renders `.book-card::before` behind `.book-card` (`z-index: -1`) using a narrow `conic-gradient` plus `radial-gradient`, which exposes a rounded box around the cover and leaves unlit sibling cards at `opacity: 0.72` / `brightness(0.86)`. Furthermore, `.shelf__item::after` renders the shared `300vw` wooden shelf board beneath each row, so any `opacity` or `filter` placed directly on `.shelf__item` would corrupt or clip the shelf boards.

## Goals / Non-Goals

**Goals:**

- Present a dark-room gallery resting ambiance by default so all books sit in soft low light until selected.
- Cast a wide, soft-topped realistic pure-CSS overhead light beam across the _front_ of the active book cover (`pointer-events: none`) with blurred/feathered penumbra (no sharp triangular apex or rectangular clip lines), illuminating the active cover and pooling warmly onto the honey-oak shelf ledge beneath it.
- Keep books completely stationary on hover/focus (no vertical jump/lift transform) while keeping the active book, its title/metadata, and `:focus-visible` indicator crisp and readable.
- Keep the implementation 100% CSS in `src/library.css` with zero JS, zero external assets, and zero shelf-board stacking glitches.

**Non-Goals:**

- Mouse-tracking spotlight angles via JavaScript.
- Altering shelf column counts, book card sizing, or cover lift animations.

## Decisions

1. **Dark-by-default resting state on `.cabinet::after` and `.book-card`**
   - **Decision**: Render `.cabinet::after` (`z-index: 1`, `opacity: 1`) permanently as a dark-room ambient veil and apply resting low-light dimming (`filter: brightness(0.48) contrast(1.04) saturate(0.82)`) directly to `.book-card`, restoring full brightness (`filter: brightness(1.04) contrast(1.02) saturate(1.04)`) on `.book-card:hover, .book-card:focus-visible`.
   - **Rationale**: Eliminates the jarring flash when hovering switches the whole shelf from bright to dark, keeps `.shelf__item::after` shelf boards intact without per-item `opacity`/`filter`, and lets the active spotlight beam pop naturally out of the resting gallery dark.
   - **Alternatives considered**: Bright resting state with `:has()` sibling darkening (feels jumpy on hover entry/exit).

2. **Wide, soft-topped front-overlaid volumetric beam via blurred `conic-gradient` + `radial-gradient` and intersected masks**
   - **Decision**: Render `.book-card::before` at `z-index: 4` (`pointer-events: none`, `mix-blend-mode: screen`, `filter: blur(12px)`) across wide bounds (`left: -64%; right: -64%; top: -54px`) combining a soft top-aperture `radial-gradient` and a wide-angle `conic-gradient` (`108deg` cone originating at `50% -26%`) masked vertically and horizontally via `mask-composite: intersect`, paired with a wider blurred ledge bounce on `.book-card::after`.
   - **Rationale**: Originating the cone well above the card with `blur(12px)` and intersecting vertical/horizontal fade masks produces a realistic overhead lamp spread with a soft top opening and zero sharp edges.

3. **Stationary leaned-back books without vertical lift**
   - **Decision**: Apply a static `transform: perspective(640px) rotateX(10deg)` anchored at `transform-origin: 50% 100%` on `.book-card__cover` paired with a bottom rim and shelf-contact shadow so books rest forward on the oak ledge and lean back against the wall, while keeping `transform` completely static on hover/focus (no `translateY` lift or transition).
   - **Rationale**: Gives the shelf physical 3D depth without distracting physical "jumping" on hover while keeping `prefers-reduced-motion: reduce` instantly responsive.

## Risks / Trade-offs

- **Front overlay reducing `.book-card__meta` text contrast** → Keep beam alpha modest (`~0.28–0.38` at top, tapering to `~0.08–0.14` over the bottom metadata scrim) and keep `.book-card__meta` dark gradient scrim intact so white/cream typography stays WCAG-legible.
- **Dimming `.cabinet` background without hiding shelf boards** → Test stacking order of `.shelf__item::after` (`z-index: 0`), `.book-card` resting (`z-index: 2`), and active `.book-card` (`z-index: 3`) in Chrome across both portrait (2-column) and landscape (3-column) rows, including partial rows.
