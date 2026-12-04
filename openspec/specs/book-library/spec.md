# book-library Specification

## Purpose

Provides a static catalog of repo-hosted SVG books, an accessible shelf landing page (`index.html`), and multi-page navigation into and back from the 3D book reader (`reader.html?book=<id>`).

## Requirements

### Requirement: Static repo-hosted SVG book catalog

`src/books/catalog.ts` SHALL define a typed catalog of repo-hosted SVG books (`id`, `title`, `subtitle?`, `pageCount`, `aspectRatio`, `basePath`, `coverPath`), starting with the Málaga brochure (`malaga`, 18 pages, `2115 / 2990`, `books/malaga`), plus a pure lookup helper (`resolveBook(id)`). Adding another book SHALL require only placing SVG pages under `public/books/<id>/` and adding an entry in `src/books/catalog.ts`.

#### Scenario: Catalog resolves known book and builds base-aware page paths

- **WHEN** `resolveBook("malaga")` is called
- **THEN** it returns the Málaga manifest with `pageCount: 18`, `aspectRatio: "2115 / 2990"`, and relative page paths `books/malaga/page_1.svg`..`books/malaga/page_18.svg`

### Requirement: Accessible book shelf landing page

`index.html` SHALL render a responsive, accessible book library listing every catalog entry with its cover thumbnail, title, page count, and a native `<a href="./reader.html?book=<id>">` link. Mouse clicks and keyboard activation SHALL navigate directly on the first activation without a JS click router, while touch taps SHALL toggle an unlit book's spotlight on the first tap and navigate via the native anchor on the second tap.

#### Scenario: Clicking a book card navigates to the reader for that book

- **WHEN** a visitor clicks a book card with a mouse or activates it with the keyboard (`Enter`)
- **THEN** the browser navigates directly via `<a href="./reader.html?book=<id>">` to the reader for that book on the first activation

#### Scenario: Second touch tap on a spotlighted book card navigates directly

- **WHEN** a visitor taps a book card that already has its touch spotlight active
- **THEN** the browser navigates directly via `<a href="./reader.html?book=<id>">` to the reader for that book

### Requirement: Reader book selection, fallback, and back-to-library navigation

`reader.html` SHALL read `?book=<id>` from `window.location.search`, default to the first catalog book when `book` is omitted, display an accessible not-found fallback with a link back to `./` when `<id>` does not match any catalog entry, update `document.title` to include the book title, and provide a native `<a href="./">` icon-only back-to-library link (`aria-label="Back to library"`) in the top-left corner chrome.

#### Scenario: Valid book query parameter loads the selected book

- **WHEN** a visitor opens `reader.html?book=malaga`
- **THEN** `document.title` includes the Málaga book title, 18 `.page` elements are rendered, and the minimal top-left corner chrome includes a clickable icon link back to `./`

#### Scenario: Omitted book query parameter defaults to the first catalog entry

- **WHEN** a visitor opens `reader.html` without a `book` query parameter
- **THEN** the reader loads the first book in `src/books/catalog.ts`

#### Scenario: Unknown book query parameter renders an accessible not-found fallback

- **WHEN** a visitor opens `reader.html?book=missing`
- **THEN** the reader displays an accessible not-found message with a native `<a href="./">` link back to the book library without crashing WebGL initialization

### Requirement: Multi-page Vite production build

`vite.config.ts` SHALL configure Rollup `build.rollupOptions.input` with `index.html`, `reader.html`, and `settings.html` using relative/base-aware asset links so both local dev/preview and subpath deployments (such as GitHub Pages `/dropp/`) resolve all entrypoints and assets with zero 404s. `index.html` SHALL include a native `<a href="./settings.html">` link to settings.

#### Scenario: Production build emits both library and reader entrypoints

- **WHEN** `npm run build` is executed
- **THEN** `dist/` contains `dist/index.html`, `dist/reader.html`, and `dist/settings.html` with valid bundled JS/CSS references

### Requirement: Orientation-based responsive bookshelf row layout

The book shelf grid in `index.html` / `src/library.css` SHALL display 2 book slots per row in portrait orientation (`(orientation: portrait)`) and 3 book slots per row in landscape orientation (`(orientation: landscape)`), reflowing purely via CSS without JS resize listeners.

#### Scenario: Portrait orientation displays 2 items per row

- **WHEN** the viewport is in portrait orientation
- **THEN** `.shelf` uses a 2-column grid layout with books aligned onto shelf rows

#### Scenario: Landscape orientation displays 3 items per row

- **WHEN** the viewport is in landscape orientation
- **THEN** `.shelf` uses a 3-column grid layout with books aligned onto shelf rows

### Requirement: Wooden bookshelf cabinet backdrop and full-width thick wooden shelf boards

The library page SHALL render a wooden bookshelf background and full-width 3D thick wooden holding boards (front edge, receding top holding surface, and receding bottom underside surface) beneath compact book rows using CSS/inline SVG styling with zero external images and pure-CSS portrait/landscape row activation. `.book-card__meta` SHALL overlay the bottom of `.book-card__cover` with a semi-transparent dark backdrop so nothing extends below the support board.

#### Scenario: Full-width thick wooden board supports partial and full rows

- **WHEN** the library renders one or more books in portrait or landscape orientation
- **THEN** a full-width thick wooden 3D holding board spans the shelf row beneath every row of book covers with zero metadata extending below the board and zero external image requests

#### Scenario: Book metadata overlays the cover with a semi-transparent backdrop

- **WHEN** a visitor views or activates a book card on `index.html`
- **THEN** `.book-card__meta` renders inside `.book-card__cover` with a legible semi-transparent dark backdrop and sits cleanly above the holding board inside compact shelf rows

### Requirement: Spotlight highlight effect for hovered and focused book selection

The bookshelf SHALL start in a dim dark-room gallery ambiance and illuminate a selected book card with an overhead spotlight beam, shelf contrast, and stationary posture via `:hover` (gated to `@media (hover: hover)`), `:focus-visible`, or touch two-tap toggle (`data-spotlight="true"`). Touch taps SHALL illuminate on tap 1 with a tap-to-open cue, switch on another card, navigate on tap 2, dismiss on outside tap, `Escape`, mouse move, or `pageshow`, and never block native scrolling.

#### Scenario: Resting state keeps the bookshelf in dark-room gallery ambiance

- **WHEN** no book card is hovered, keyboard-focused, or touch-spotlighted
- **THEN** the bookcase backdrop and every book card on the shelf render in dim low-light shadow with no spotlight beam active while remaining recognizable and legible

#### Scenario: Hovering or focusing a book card activates the spotlight highlight

- **WHEN** a visitor hovers over a book card on a hover-capable pointer or focuses it with the keyboard
- **THEN** a visible wide, soft-topped overhead spotlight beam illuminates that book card and its shelf surface without translating the card vertically while keeping the native link focusable and legible

#### Scenario: First touch tap on an unlit book illuminates its spotlight without navigating

- **WHEN** a visitor taps an unlit book card via touch
- **THEN** that book card enters the active spotlight state (`data-spotlight="true"`), displays the `" · Tap to open"` cue on its metadata line, and stays on the library page instead of navigating

#### Scenario: Touch tapping a different book moves the spotlight to the newly tapped book

- **WHEN** book A has the touch spotlight active and a visitor taps book B via touch
- **THEN** book A's spotlight turns off back into the dark gallery and book B becomes the single active spotlighted book without navigating

#### Scenario: Touch tapping outside any book card or pressing Escape dismisses the spotlight

- **WHEN** a book card has the touch spotlight active and the visitor taps outside any book card (such as the cabinet backdrop, shelf board, or header) or presses `Escape`
- **THEN** the active spotlight is cleared, all books return to the resting dark-room ambiance, and touch-only devices do not retain a sticky `:hover` highlight

#### Scenario: Touch scrolling starting on a book card scrolls natively without toggling spotlight

- **WHEN** a visitor touches a book card and drags to scroll the page
- **THEN** native scrolling proceeds unimpeded and the spotlight state is not toggled by the scroll gesture

#### Scenario: Resuming mouse interaction or restoring via Back clears stale touch spotlight

- **WHEN** a touch spotlight is active and the visitor moves a mouse pointer or returns to the library via browser history (`pageshow`)
- **THEN** any stale touch spotlight attribute is cleared so the gallery returns cleanly to mouse hover or resting dark-room behavior

#### Scenario: Reduced-motion preference preserves spotlight illumination without transition motion

- **WHEN** `prefers-reduced-motion: reduce` is active and a book card is hovered, keyboard-focused, or touch-spotlighted
- **THEN** the front spotlight overlay, cover illumination, ledge highlight, and stationary positioning apply cleanly without animated transitions or cover lift transforms

### Requirement: Auto-generated static SVG showcase book with embedded APNG

The repository SHALL include a reproducible generator script producing a 4-page static SVG _The Daily Prophet_ showcase book (`daily-prophet`) under `public/books/daily-prophet/` from committed source keyframes (`scripts/assets/daily-prophet/*.png`) and registered in `src/books/catalog.ts`, featuring embedded animated PNG (`APNG`) cartoon moving photographs across its pages, servable statically with zero runtime dependencies.

#### Scenario: Showcase book appears in catalog and renders generated SVG pages

- **WHEN** the library and reader load the showcase book from `src/books/catalog.ts`
- **THEN** all 4 generated SVG pages (including their embedded APNG moving photographs) load cleanly with zero 404s and can be regenerated deterministically by the generator script

### Requirement: Procedurally generated kinetic star atlas showcase book

The repository SHALL include a deterministic, zero-dependency generator script (`scripts/generate-celestia.ts`) producing 6 static SVG pages (`public/books/celestia/page_1.svg`..`page_6.svg`) registered in `src/books/catalog.ts` (`id: "celestia"`, `pageCount: 6`, `aspectRatio: "1000 / 1414"`), featuring embedded looping APNG plates (`data-animated="true"`, `data-frame-ms`), continuous spreads across `(2, 3)` and `(4, 5)`, accessible SVG text, and native `<a href>` links.

#### Scenario: Catalog registers Celestia and all six SVG pages load cleanly

- **WHEN** `index.html` or `reader.html?book=celestia` loads from `src/books/catalog.ts`
- **THEN** the bookshelf renders `Celestia` (`title: "Celestia"`, `subtitle: "A Kinetic Star Atlas"`) as the 3rd showcase book and all 6 static SVG pages (`page_1.svg`..`page_6.svg`) load with embedded looping APNG plates and zero 404s

#### Scenario: Generator deterministically reproduces lightweight SVG/APNG output

- **WHEN** `npm run generate:celestia` runs twice in succession
- **THEN** both runs produce byte-identical SVG files with valid embedded APNG chunks, `data-animated="true"` + bounded `data-frame-ms` attributes, zero external assets, and compact total file size

#### Scenario: Interior landscape spreads align seamlessly across the central spine

- **WHEN** `reader.html?book=celestia` is viewed in landscape double-page spread mode on spreads `(2, 3)` and `(4, 5)`
- **THEN** ecliptic arcs, border rules, and deep-sky celestial artwork meet continuously across the right edge of pages `2`/`4` (`x = 1000`) and the left edge of pages `3`/`5` (`x = 0`) while remaining readable per page in portrait mode

### Requirement: Bookshelf reading progress indicator

`index.html` SHALL read saved per-book reading progress from `localStorage` and render a subtle progress bar along the bottom edge of `.book-card__cover` alongside concise progress text in `.book-card__meta` (`Page N / Total`, `Finished` when on the final page, or `N pages` when unread), contained cleanly inside `.book-card__cover` above the wooden shelf board.

#### Scenario: Bookshelf card displays saved reading progress and finished state

- **WHEN** a visitor has saved progress for a catalog book in `localStorage` and opens `index.html`
- **THEN** that book's card displays its progress bar inside `.book-card__cover` and shows `Page N / Total` (or `Finished` on the final page) in `.book-card__meta` without extending below the wooden shelf board

#### Scenario: Unread book card shows total page count cleanly

- **WHEN** a catalog book has no saved reading progress
- **THEN** its card displays `N pages` with no partial progress bar fill

### Requirement: Eye-level 3D perspective scrolling bookshelf

`.library-header` SHALL remain pinned above a vertically scrollable `.cabinet` viewport with an eye-level 1-point perspective camera centered vertically. Eye-level rows SHALL show only the board's front edge; lower rows SHALL reveal the receding top holding surface; upper rows SHALL reveal the receding underside. Perspective SHALL update continuously during native scrolling with zero JS scroll listeners, preserving spotlights and link hit-testing.

#### Scenario: Row at eye level shows only the holding board front edge

- **WHEN** a shelf row's holding board is aligned with the vertical midpoint (eye level) of `.cabinet`
- **THEN** only the front edge of that wooden holding board is visible, with neither its top holding surface nor its bottom underside exposed

#### Scenario: Row below eye level reveals the holding board top surface

- **WHEN** a shelf row sits below the vertical midpoint of `.cabinet`
- **THEN** that row renders in looking-down 3D perspective, exposing the receding wooden top holding surface supporting the books beneath their covers

#### Scenario: Row above eye level reveals the holding board underside

- **WHEN** a shelf row sits above the vertical midpoint of `.cabinet`
- **THEN** that row renders in looking-up 3D perspective, exposing the receding wooden bottom underside surface of the holding board

#### Scenario: Scrolling transitions rows continuously across looking-down, eye-level, and looking-up perspective

- **WHEN** a multi-row shelf overflows `.cabinet` and the visitor scrolls vertically
- **THEN** `.library-header` stays pinned at the top and each row transitions smoothly from looking-down perspective through eye-level edge-on alignment to looking-up perspective using native scrolling and zero JS scroll listeners

#### Scenario: Orientation changes reflow 3D holding boards cleanly and preserve interactivity

- **WHEN** the viewport switches between portrait (2 columns) and landscape (3 columns)
- **THEN** the 3D wooden holding boards reflow purely via CSS without JS resize listeners, and all book links and spotlights remain accurately clickable and legible across all scrolled rows

#### Scenario: Reduced-motion preference preserves 3D shelf framing without animated transitions

- **WHEN** `prefers-reduced-motion: reduce` is active
- **THEN** the eye-level 3D perspective bookshelf geometry remains intact and legible without animated hover/focus transitions
