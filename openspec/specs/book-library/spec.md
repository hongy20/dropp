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

`index.html` SHALL render a responsive, accessible book library listing every entry in the catalog with its cover thumbnail, title, page count, and a native `<a href="./reader.html?book=<id>">` link with no JS click router required.

#### Scenario: Clicking a book card navigates to the reader for that book

- **WHEN** a visitor opens `index.html` and activates a book card's link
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

The library page SHALL render a wooden bookshelf background and full-width thick wooden shelf boards directly beneath compact book rows using CSS/inline SVG styling with zero external image dependencies. `.book-card__meta` SHALL overlay the bottom of `.book-card__cover` with a semi-transparent dark backdrop so nothing extends below the support board.

#### Scenario: Full-width thick wooden board supports partial and full rows

- **WHEN** the library renders one or more books in portrait or landscape orientation
- **THEN** a thick wooden shelf board spans the full shelf row width directly beneath every row of book covers with zero metadata extending below the board and zero external image requests

#### Scenario: Book metadata overlays the cover with a semi-transparent backdrop

- **WHEN** a visitor views or hovers/focuses a book card on `index.html`
- **THEN** `.book-card__meta` renders inside `.book-card__cover` with a legible semi-transparent dark backdrop, lifts seamlessly with the cover on `:hover`/`:focus-visible`, and sits cleanly inside compact shelf rows

### Requirement: Spotlight highlight effect for hovered and focused book selection

In the resting state, the bookshelf and all book cards SHALL appear in a dim dark-room gallery ambiance; on hover or focus (`:hover` / `:focus-visible`), a pure-CSS wide, soft-topped overhead spotlight beam SHALL overlay the selected cover and illuminate it and the shelf ledge beneath while non-selected books remain dark and the active card stays stationary without vertical lift, preserving focus visibility, metadata legibility, and `prefers-reduced-motion` accessibility.

#### Scenario: Resting state keeps the bookshelf in dark-room gallery ambiance

- **WHEN** no book card is hovered or keyboard-focused
- **THEN** the bookcase backdrop and every book card on the shelf render in dim low-light shadow with no spotlight beam active while remaining recognizable and legible

#### Scenario: Hovering or focusing a book card activates the wide soft spotlight without jumping

- **WHEN** a visitor hovers over or focuses a book card with the keyboard
- **THEN** a wide, soft-topped warm overhead spotlight beam overlays the front of that book cover (`pointer-events: none`, with blurred/feathered edges and no sharp apex or rectangular bounding-box lines), brings that cover to full brightness, and illuminates the shelf ledge beneath it without translating the card vertically, while all other books remain in the dark and the active card remains focusable and legible

#### Scenario: Reduced-motion preference preserves spotlight illumination without transition motion

- **WHEN** `prefers-reduced-motion: reduce` is active and a visitor hovers or focuses a book card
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
