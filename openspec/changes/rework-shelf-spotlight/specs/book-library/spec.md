# Spec Delta

## MODIFIED Requirements

### Requirement: Spotlight highlight effect for hovered and focused book selection

In the resting state, all books on the shelf SHALL remain clearly visible; when a book card is hovered or focused (`:hover` / `:focus-visible`), a pure-CSS overhead triangular spotlight beam with a top-to-bottom warm gradient SHALL overlay the front of the selected cover while all non-selected books are strongly darkened into shadow, preserving keyboard focus visibility, metadata legibility, and `prefers-reduced-motion` accessibility.

#### Scenario: Hovering or focusing a book card activates the spotlight highlight

- **WHEN** a visitor hovers over or focuses a book card with the keyboard
- **THEN** a triangular top-to-bottom warm gradient spotlight overlays the front of that book cover (`pointer-events: none`, with no rectangular bounding-box edges) and illuminates the shelf ledge beneath it, while all other books on the shelf are strongly darkened into shadow and the active card remains focusable and legible

#### Scenario: Resting state keeps all shelf books comfortably visible

- **WHEN** no book card is hovered or keyboard-focused
- **THEN** every book card on the shelf renders at full resting brightness with no spotlight overlay or sibling darkening

#### Scenario: Reduced-motion preference preserves spotlight contrast without vertical lift

- **WHEN** `prefers-reduced-motion: reduce` is active and a visitor hovers or focuses a book card
- **THEN** the front spotlight overlay, ledge highlight, and dark-room sibling contrast still apply cleanly without cover lift transforms
