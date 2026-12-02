# book-scroller Specification

## Purpose

Provides the native CSS horizontal scroll-snap book container, renderer-agnostic HTML/SVG page structure, paper layout styling, and zero-JS navigation physics for Dropp.

## Requirements

### Requirement: Vite and strict TypeScript project scaffolding

The project SHALL be initialized with Vite (`vanilla-ts`), configured with `strict: true` in `tsconfig.json`, stripped of template demo boilerplate, and include a `.gitignore` for `node_modules/` and `dist/`, npm scripts `dev`, `build`, and `preview`, and zero runtime dependencies in `package.json`.

#### Scenario: Clean development server and production build

- **WHEN** `npm install && npm run build` is executed
- **THEN** the build succeeds with zero TypeScript errors and `package.json` contains no runtime `dependencies`

### Requirement: Book scroller and renderer-agnostic page DOM structure

`reader.html` SHALL render `.book` with `1..N` `.page` elements and `--page-aspect` from the selected catalog book, populated with inline `<svg>` content inside `.page__content` without embedded page-number badges, plus `Library` and `Settings` links in `.controls`, an external bottom `.page-indicator` outside `<canvas>`, and preserved native SVG links.

#### Scenario: Eighteen accessible HTML/SVG pages rendered

- **WHEN** `reader.html` is loaded in Chrome with the default Málaga catalog book
- **THEN** `.book` contains 18 `.page` elements rendering inline `page_1.svg` through `page_18.svg` cleanly without `.page__badge` overlays inside `.page__content`, and `.controls` includes `Library` and `Settings` links

#### Scenario: Selected catalog book renders N accessible HTML/SVG pages

- **WHEN** `reader.html?book=<id>` is loaded in Chrome for a catalog book with `N` pages
- **THEN** `.book` contains `N` `.page` elements rendering inline `page_1.svg` through `page_N.svg` with `--page-aspect` set from the book manifest and zero page-number badges inside `.page__content`

### Requirement: Native horizontal flex scroll-snap container with momentum multi-page swipe

`.book` SHALL be styled as `display: flex`, `overflow-x: auto`, `overflow-y: hidden`, `scroll-snap-type: x mandatory`, fill the viewport (`100dvh`), hide its scrollbar, and set both `overscroll-behavior-x: none` and `overscroll-behavior-y: none` (including on `html, body` so browser back/forward history gestures, edge elastic bounce-back, and Android pull-to-refresh or vertical overscroll are suppressed during horizontal turns). Each `.page` SHALL be `flex: 0 0 100%` of the scroller width with `scroll-snap-align: center` and `scroll-snap-stop: normal`, centering its `.page__content` with reasonable surrounding padding so fast, strong swipes can traverse multiple pages via native momentum.

#### Scenario: Normal gesture snaps to the adjacent page

- **WHEN** the user performs a normal swipe, drag, `Shift+wheel`, or keyboard arrow navigation
- **THEN** `.book` scrolls using native momentum and settles center-snapped on the adjacent page without triggering browser back/forward history gestures

#### Scenario: Strong fast swipe advances multiple pages via native momentum

- **WHEN** the user performs a strong, fast horizontal swipe across `.book`
- **THEN** native CSS scroll momentum carries across intermediate pages before settling center-snapped on a further page with zero JS physics

#### Scenario: Downward drag mid-horizontal-turn does not trigger pull-to-refresh or vertical overscroll

- **WHEN** the user drags horizontally on a mobile touch device in horizontal layout and pulls their finger downward during the turn
- **THEN** vertical overscroll and pull-to-refresh remain suppressed so curl tracking continues uninterrupted

### Requirement: Bottom-centered page number badge

The reader SHALL display the active page indicator (`.page-indicator`) outside `.page__content` and `<canvas>`, fixed horizontally centered near the bottom edge of the viewport, formatting portrait pages as `Page N / Total` and landscape spreads as `Pages L–R / Total` (or `Page N / Total` on single-sided cover/back spreads), and auto-fading after `2500 ms` of inactivity.

#### Scenario: Page number badge is centered at the bottom of each page

- **WHEN** the reader displays page `1` or interior landscape spread `(2, 3)`
- **THEN** `.page-indicator` renders outside `.page__content` and `<canvas>` horizontally centered near the bottom of the viewport showing `Page 1 / Total` or `Pages 2–3 / Total`

#### Scenario: Page indicator auto-fades after idle period and wakes on interaction

- **WHEN** no page change or user interaction occurs for `2500 ms`
- **THEN** `.page-indicator` fades out smoothly (`opacity: 0`, respecting `prefers-reduced-motion`), and immediately fades back in when the user turns a page or interacts via pointer, wheel, or keyboard

### Requirement: Responsive aspect-ratio-preserving paper page styling

Each `.page__content` element SHALL preserve its aspect ratio and paper-like visual styling, dynamically fitting within the available padded `.page` area across mobile portrait and desktop viewports without ever overflowing or triggering inner/vertical scrollbars.

#### Scenario: Pages always fit within available padded viewport space without scrollbars

- **WHEN** the viewport is viewed in mobile portrait mode or resized across arbitrary aspect ratios
- **THEN** `.page__content` maintains its aspect ratio, stays fully contained within the padded `.page` bounds, and triggers zero inner or vertical scrollbars

### Requirement: Zero-JS navigation physics and no DOM movement

All page-turn dragging, touch tracking, momentum, and snapping at `scale === 1` SHALL come exclusively from native CSS scrolling. The codebase SHALL NOT use JS animation libraries or mutate DOM element positions or scroll offsets (`style.transform`, `left`, `scrollLeft`, `scrollTo()`), and SHALL NOT register pointer, touch, or wheel listeners for page-turn navigation; scoped listeners MAY handle zoom and bounded pan when zooming or zoomed in.

#### Scenario: Static inspection confirms zero navigation listeners or DOM movement

- **WHEN** `src/` is searched for page-turn navigation handlers or DOM position/scroll mutations (`style.transform`, `scrollLeft`, `scrollTo`)
- **THEN** zero page-turn navigation mutations are found and page turning at `scale = 1` uses native CSS `scroll-snap` only

### Requirement: Inline DOM SVG page content for screen-reader accessibility

Each `.page__content` SHALL mount its page artwork at runtime via `fetch()` (using base-URL-aware paths via `import.meta.env.BASE_URL`, prioritizing page 1 first) as a real inline `<svg>` DOM element (rather than an `<img>`) and notify the drawable canvas (`canvas.requestPaint?.()`) on mount so SVG `<text>` content and semantics are exposed to screen readers without ID or `@font-face` collisions across the 18 pages.

#### Scenario: Screen readers can access inline SVG text across all 18 pages

- **WHEN** the reader loads in Chrome
- **THEN** each `.page__content` contains an inline `<svg>` element fetched at runtime whose `<text>` nodes are present in the accessibility tree and render without font or ID collisions

### Requirement: Native SVG hyperlinks preserved inside inline page SVGs

Existing native SVG `<a href="...">` elements inside `public/pages/page_*.svg` SHALL be preserved untouched and exposed as natively clickable and keyboard-focusable hyperlinks when mounted inline, with zero JS click handlers and zero edits to `public/pages/page_*.svg`.

#### Scenario: URLs inside page SVGs open as native SVG hyperlinks

- **WHEN** a user clicks or activates via keyboard an existing `<a href="...">` link rendered inside an inline page `<svg>`
- **THEN** the browser navigates via the native SVG `<a href="...">` element with zero JS click interception

### Requirement: Vertical single-page flex scroll-snap layout in portrait

When vertical page layout is active in portrait/single-page mode, `.book` SHALL lay out pages vertically (`flex-direction: column`, `overflow-y: auto`, `overflow-x: hidden`, `scroll-snap-type: y mandatory`, `overscroll-behavior-y: none`) with each `.page` snapping center-aligned via native vertical scroll physics; in landscape orientation, `.book` SHALL remain horizontal.

#### Scenario: Vertical swipe snaps between pages in portrait mode

- **WHEN** vertical layout is active in portrait orientation and the user swipes up or down
- **THEN** `.book` scrolls vertically with native momentum and settles center-snapped on the target page with zero JS scroll physics

#### Scenario: Landscape orientation enforces horizontal layout

- **WHEN** the viewport is in landscape orientation while vertical layout is selected
- **THEN** `.book` keeps horizontal pagination and ignores vertical single-page stacking

### Requirement: Reader pinch-to-zoom with scroll lock and snap-to-1 reset

`reader.html` SHALL support zooming via 2-finger pinch (Pointer Events), `Ctrl+wheel`, and double-tap/double-click up to a maximum zoom (`4x`), disabling page turning while `scale > 1`, snapping back to `scale = 1` when released near `1` (`<= 1.08`) to re-enable native CSS scroll-snap turning, and disabling native browser zoom on `reader.html`.

#### Scenario: Zooming in disables page turning and enforces max zoom

- **WHEN** the user pinches out, `Ctrl+wheel` zooms in, or double-taps on `reader.html`
- **THEN** the page zooms up to at most `4x`, native browser zoom is suppressed, and page turning is locked while `scale > 1`

#### Scenario: Zooming out near 1 snaps back to 1 and re-enables page turning

- **WHEN** the user zooms out to `<= 1.08` and releases (or double-taps while zoomed in)
- **THEN** zoom snaps cleanly to `scale = 1` with zero pan offset and native CSS `scroll-snap` page turning is re-enabled

### Requirement: Bounded panning while zoomed in

While `scale > 1`, dragging with a single pointer or pan gesture SHALL pan across the zoomed page(s) with pan offsets clamped to meaningful bounds around visible page content so the user cannot pan excessively outside the page area.

#### Scenario: Panning is bounded to visible page edges

- **WHEN** the user drags to pan while zoomed in (`scale > 1`)
- **THEN** the view pans smoothly with the drag and clamps before leaving the visible page bounds

### Requirement: Landscape physical magazine double-page spread layout

On `@media (orientation: landscape)`, `.book` SHALL lay out pages as a physical magazine: the first spread displays Page 1 on the right half only; middle spreads display paired `(2, 3)` through `(16, 17)` side-by-side sharing a central spine; the last spread displays Page 18 on the left half only. In landscape `stack` mode, each two-page `.spread` SHALL transition as one unit via pure CSS. On `@media (orientation: portrait)`, single-page layout (`1..18`) SHALL remain unchanged.

#### Scenario: Initial landscape spread shows Page 1 on the right half

- **WHEN** the reader is viewed in landscape orientation at the initial scroll position
- **THEN** only Page 1 is visible, positioned on the right half of the central spine with the left half empty

#### Scenario: Interior landscape spreads show paired even-left and odd-right pages

- **WHEN** the reader is scrolled to any interior spread in landscape orientation
- **THEN** the even page renders on the left half and the next odd page renders on the right half, meeting cleanly at the central spine

#### Scenario: Final landscape spread shows Page 18 on the left half

- **WHEN** the reader is scrolled to the end in landscape orientation
- **THEN** only Page 18 is visible, positioned on the left half of the central spine with the right half empty

#### Scenario: Landscape stack mode transitions the full two-page spread as one unit

- **WHEN** `stack` mode is active in landscape orientation and the user swipes between spreads
- **THEN** each two-page `.spread` slides and rises from underneath as a single unit via pure CSS without JS scroll mutations

#### Scenario: Portrait orientation preserves single-page 1..18 layout

- **WHEN** the viewport is in portrait orientation
- **THEN** `.book` snaps across all 18 single pages (`1..18`) identically to the single-page layout
