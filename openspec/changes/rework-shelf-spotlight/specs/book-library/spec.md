# Spec Delta

## MODIFIED Requirements

### Requirement: Spotlight highlight effect for hovered and focused book selection

In the resting state, the bookshelf and all book cards SHALL appear in a dim dark-room gallery ambiance by default; when a book card is hovered or focused (`:hover` / `:focus-visible`), a pure-CSS wide, soft-topped overhead spotlight beam SHALL overlay the front of the selected cover and illuminate it alongside the shelf ledge beneath it while all non-selected books remain in the dark and the active card remains stationary without vertical lift, preserving keyboard focus visibility, metadata legibility, and `prefers-reduced-motion` accessibility.

#### Scenario: Resting state keeps the bookshelf in dark-room gallery ambiance

- **WHEN** no book card is hovered or keyboard-focused
- **THEN** the bookcase backdrop and every book card on the shelf render in dim low-light shadow with no spotlight beam active while remaining recognizable and legible

#### Scenario: Hovering or focusing a book card activates the wide soft spotlight without jumping

- **WHEN** a visitor hovers over or focuses a book card with the keyboard
- **THEN** a wide, soft-topped warm overhead spotlight beam overlays the front of that book cover (`pointer-events: none`, with blurred/feathered edges and no sharp apex or rectangular bounding-box lines), brings that cover to full brightness, and illuminates the shelf ledge beneath it without translating the card vertically, while all other books remain in the dark and the active card remains focusable and legible

#### Scenario: Reduced-motion preference preserves spotlight illumination without transition motion

- **WHEN** `prefers-reduced-motion: reduce` is active and a visitor hovers or focuses a book card
- **THEN** the front spotlight overlay, cover illumination, ledge highlight, and stationary positioning apply cleanly without animated transitions or cover lift transforms
