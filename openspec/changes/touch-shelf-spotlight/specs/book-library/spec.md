# Spec Delta

## MODIFIED Requirements

### Requirement: Accessible book shelf landing page

`index.html` SHALL render a responsive, accessible book library listing every catalog entry with its cover thumbnail, title, page count, and a native `<a href="./reader.html?book=<id>">` link. Mouse clicks and keyboard activation SHALL navigate directly on the first activation without a JS click router, while touch taps SHALL toggle an unlit book's spotlight on the first tap and navigate via the native anchor on the second tap.

#### Scenario: Clicking a book card navigates to the reader for that book

- **WHEN** a visitor clicks a book card with a mouse or activates it with the keyboard (`Enter`)
- **THEN** the browser navigates directly via `<a href="./reader.html?book=<id>">` to the reader for that book on the first activation

#### Scenario: Second touch tap on a spotlighted book card navigates directly

- **WHEN** a visitor taps a book card that already has its touch spotlight active
- **THEN** the browser navigates directly via `<a href="./reader.html?book=<id>">` to the reader for that book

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
