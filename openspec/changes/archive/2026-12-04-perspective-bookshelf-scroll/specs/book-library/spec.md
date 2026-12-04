# Spec Delta

## MODIFIED Requirements

### Requirement: Wooden bookshelf cabinet backdrop and full-width thick wooden shelf boards

The library page SHALL render a wooden bookshelf background and full-width 3D thick wooden holding boards (front edge, receding top holding surface, and receding bottom underside surface) beneath compact book rows using CSS/inline SVG styling with zero external images and pure-CSS portrait/landscape row activation. `.book-card__meta` SHALL overlay the bottom of `.book-card__cover` with a semi-transparent dark backdrop so nothing extends below the support board.

#### Scenario: Full-width thick wooden board supports partial and full rows

- **WHEN** the library renders one or more books in portrait or landscape orientation
- **THEN** a full-width thick wooden 3D holding board spans the shelf row beneath every row of book covers with zero metadata extending below the board and zero external image requests

#### Scenario: Book metadata overlays the cover with a semi-transparent backdrop

- **WHEN** a visitor views or activates a book card on `index.html`
- **THEN** `.book-card__meta` renders inside `.book-card__cover` with a legible semi-transparent dark backdrop and sits cleanly above the holding board inside compact shelf rows

## ADDED Requirements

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
