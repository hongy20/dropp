# Spec Delta

## MODIFIED Requirements

### Requirement: Book scroller and renderer-agnostic page DOM structure

`reader.html` SHALL render `.book` with `1..N` `.page` elements and `--page-aspect` from the selected catalog book, populated with inline `<svg>` content inside `.page__content` without embedded page-number badges, plus `Library` and `Settings` links in `.controls`, an external bottom `.page-indicator` outside `<canvas>`, and preserved native SVG links.

#### Scenario: Eighteen accessible HTML/SVG pages rendered

- **WHEN** `reader.html` is loaded in Chrome with the default Málaga catalog book
- **THEN** `.book` contains 18 `.page` elements rendering inline `page_1.svg` through `page_18.svg` cleanly without `.page__badge` overlays inside `.page__content`, and `.controls` includes `Library` and `Settings` links

#### Scenario: Selected catalog book renders N accessible HTML/SVG pages

- **WHEN** `reader.html?book=<id>` is loaded in Chrome for a catalog book with `N` pages
- **THEN** `.book` contains `N` `.page` elements rendering inline `page_1.svg` through `page_N.svg` with `--page-aspect` set from the book manifest and zero page-number badges inside `.page__content`

### Requirement: Bottom-centered page number badge

The reader SHALL display the active page indicator (`.page-indicator`) outside `.page__content` and `<canvas>`, fixed horizontally centered near the bottom edge of the viewport, formatting portrait pages as `Page N / Total` and landscape spreads as `Pages L–R / Total` (or `Page N / Total` on single-sided cover/back spreads), and auto-fading after `2500 ms` of inactivity.

#### Scenario: Page number badge is centered at the bottom of each page

- **WHEN** the reader displays page `1` or interior landscape spread `(2, 3)`
- **THEN** `.page-indicator` renders outside `.page__content` and `<canvas>` horizontally centered near the bottom of the viewport showing `Page 1 / Total` or `Pages 2–3 / Total`

#### Scenario: Page indicator auto-fades after idle period and wakes on interaction

- **WHEN** no page change or user interaction occurs for `2500 ms`
- **THEN** `.page-indicator` fades out smoothly (`opacity: 0`, respecting `prefers-reduced-motion`), and immediately fades back in when the user turns a page or interacts via pointer, wheel, or keyboard
