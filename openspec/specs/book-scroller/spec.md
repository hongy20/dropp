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

`reader.html` SHALL render `.book` with `1..N` `.page` elements and `--page-aspect` from the selected catalog book, populated with inline `<svg>` content inside `.page__content` without embedded page-number badges, plus minimal icon-only top-left `Library` and top-right `Fullscreen` corner controls (without `Settings` or `Motion light` controls in `reader.html`), an external bottom `.page-indicator` outside `<canvas>`, and preserved native SVG links.

#### Scenario: Eighteen accessible HTML/SVG pages rendered

- **WHEN** `reader.html` is loaded in Chrome with the default Málaga catalog book
- **THEN** `.book` contains 18 `.page` elements rendering inline `page_1.svg` through `page_18.svg` cleanly without `.page__badge` overlays inside `.page__content`, and reader chrome contains only the icon-only `Library` and `Fullscreen` corner controls

#### Scenario: Selected catalog book renders N accessible HTML/SVG pages

- **WHEN** `reader.html?book=<id>` is loaded in Chrome for a catalog book with `N` pages
- **THEN** `.book` contains `N` `.page` elements rendering inline `page_1.svg` through `page_N.svg` with `--page-aspect` set from the book manifest and zero page-number badges inside `.page__content`

### Requirement: Native horizontal flex scroll-snap container with momentum multi-page swipe

`.book` SHALL be styled as `display: flex`, `overflow-x: auto`, `overflow-y: hidden`, `scroll-snap-type: x mandatory`, fill the viewport (`100dvh`), hide its scrollbar, and set `overscroll-behavior: none` (including on `html, body` to suppress history swipe, bounce, and pull-to-refresh). Each `.page` SHALL use `flex: 0 0 100%`, `scroll-snap-align: center`, and `scroll-snap-stop: normal`, centering padded `.page__content` for native multi-page momentum.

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

The reader SHALL display the active page indicator (`.page-indicator`) outside `.page__content` and `<canvas>` as an interactive `<button>` centered near the bottom edge, formatting portrait pages as `Page N / Total` and landscape spreads as `Pages L–R / Total` (or `Page N / Total` on single-sided cover/back spreads), indicating when any visible page is bookmarked, toggling the bookmarks/jump popover, and auto-fading after `2500 ms` of inactivity while the popover is closed.

#### Scenario: Page number badge is centered at the bottom of each page

- **WHEN** the reader displays page `1` or interior landscape spread `(2, 3)`
- **THEN** `.page-indicator` renders outside `.page__content` and `<canvas>` horizontally centered near the bottom of the viewport showing `Page 1 / Total` or `Pages 2–3 / Total` plus an accessible bookmark state indicator when any visible page is bookmarked

#### Scenario: Page indicator auto-fades after idle period and wakes on interaction

- **WHEN** the bookmarks/jump popover is closed and no page change or user interaction occurs for `2500 ms`
- **THEN** `.page-indicator` fades out smoothly (`opacity: 0`, respecting `prefers-reduced-motion`), and immediately fades back in when the user turns a page or interacts via pointer, wheel, or keyboard

### Requirement: Responsive aspect-ratio-preserving paper page styling

Each `.page__content` element SHALL preserve its aspect ratio and paper-like visual styling, dynamically fitting within the available padded `.page` area across mobile portrait and desktop viewports without ever overflowing or triggering inner/vertical scrollbars.

#### Scenario: Pages always fit within available padded viewport space without scrollbars

- **WHEN** the viewport is viewed in mobile portrait mode or resized across arbitrary aspect ratios
- **THEN** `.page__content` maintains its aspect ratio, stays fully contained within the padded `.page` bounds, and triggers zero inner or vertical scrollbars

### Requirement: Zero-JS navigation physics and no DOM movement

All page-turn dragging, touch tracking, momentum, and snapping at `scale === 1` SHALL come exclusively from native CSS scrolling. The codebase SHALL NOT use JS animation libraries, animate scroll offsets, or register pointer, touch, or wheel listeners for page-turn navigation; scoped listeners MAY handle zoom/pan while zoomed, and one-shot `scrollIntoView({ behavior: "instant" })` MAY execute strictly for initial saved-page resume or discrete bookmark/scrubber jumps.

#### Scenario: Static inspection confirms zero navigation listeners or DOM movement

- **WHEN** `src/` is searched for page-turn navigation handlers or animated scroll/position mutations (`style.transform` for page motion, `scrollTo` smooth animations)
- **THEN** zero page-turn navigation listeners or JS scroll animations are found, page turning at `scale = 1` uses native CSS `scroll-snap` only, and discrete jumps occur solely on initial resume or explicit bookmark/scrubber selection

### Requirement: Inline DOM SVG page content for screen-reader accessibility

Each `.page__content` SHALL mount its page artwork at runtime via `fetch()` (using base-URL-aware paths via `import.meta.env.BASE_URL`, prioritizing page 1 first) as a real inline `<svg>` DOM element (rather than an `<img>`) and notify the drawable canvas (`canvas.requestPaint?.()`) on mount so SVG `<text>` content and semantics are exposed to screen readers without ID or `@font-face` collisions across the 18 pages.

#### Scenario: Screen readers can access inline SVG text across all 18 pages

- **WHEN** the reader loads in Chrome
- **THEN** each `.page__content` contains an inline `<svg>` element fetched at runtime whose `<text>` nodes are present in the accessibility tree and render without font or ID collisions

### Requirement: Native SVG hyperlinks preserved inside inline page SVGs

Existing native SVG `<a href="...">` elements inside `public/books/<id>/page_*.svg` SHALL be preserved untouched and exposed as natively clickable and keyboard-focusable hyperlinks when mounted inline, with zero JS click handlers and zero edits to `public/books/<id>/page_*.svg`.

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

### Requirement: Minimal auto-fading corner chrome and fullscreen toggle

`reader.html` SHALL provide a top-left icon-only `<a href="./">` (`aria-label="Back to library"`) and a top-right icon-only `<button>` (`aria-label="Enter fullscreen"` / `"Exit fullscreen"`, hidden when `document.fullscreenEnabled` is false) using the native Fullscreen API (`fullscreenchange`-synced) plus optional `f` key toggle; both controls SHALL auto-fade after `2500 ms` of inactivity and wake on interaction while staying visible on hover or focus.

#### Scenario: Clicking the fullscreen button toggles browser fullscreen state

- **WHEN** `document.fullscreenEnabled` is true and the visitor activates the top-right fullscreen button (or presses `f` outside text inputs without modifier keys)
- **THEN** the reader enters or exits fullscreen via the native Fullscreen API and updates the button's `aria-label`, `aria-pressed`, and icon to match `fullscreenchange`

#### Scenario: Unsupported fullscreen hides the fullscreen button cleanly

- **WHEN** `document.fullscreenEnabled` is false
- **THEN** the fullscreen toggle button is hidden without leaving an empty gap or breaking the top-left library link

#### Scenario: Corner controls auto-fade during reading and stay visible while hovered or focused

- **WHEN** no interaction occurs for `2500 ms` and neither corner control is hovered or keyboard-focused
- **THEN** both corner controls fade smoothly to `opacity: 0` (respecting `prefers-reduced-motion`) and reappear immediately upon pointer movement, pointer press, scroll, wheel, keyboard input, hover, or focus

### Requirement: Reader surround theme

`reader.html` SHALL apply the persisted reading surround `theme` (`dark`, `sepia`, or `light`; default `dark`) via `body[data-theme]` to style the viewport background and floating chrome contrast without modifying page SVG artwork or WebGL curl rendering.

#### Scenario: Persisted theme styles the reader surround and chrome contrast

- **WHEN** `reader.html` loads with `theme` set to `dark`, `sepia`, or `light`
- **THEN** `document.body.dataset.theme` matches that theme, updating the reader backdrop and floating control contrast while leaving SVG page content and curl geometry unchanged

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
