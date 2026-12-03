# Spec Delta

## ADDED Requirements

### Requirement: Bookshelf reading progress indicator

`index.html` SHALL read saved per-book reading progress from `localStorage` and render a subtle progress bar along the bottom edge of `.book-card__cover` alongside concise progress text in `.book-card__meta` (`Page N / Total`, `Finished` when on the final page, or `N pages` when unread), contained cleanly inside `.book-card__cover` above the wooden shelf board.

#### Scenario: Bookshelf card displays saved reading progress and finished state

- **WHEN** a visitor has saved progress for a catalog book in `localStorage` and opens `index.html`
- **THEN** that book's card displays its progress bar inside `.book-card__cover` and shows `Page N / Total` (or `Finished` on the final page) in `.book-card__meta` without extending below the wooden shelf board

#### Scenario: Unread book card shows total page count cleanly

- **WHEN** a catalog book has no saved reading progress
- **THEN** its card displays `N pages` with no partial progress bar fill
