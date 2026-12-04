# Spec Delta

## ADDED Requirements

### Requirement: Cross-document View Transitions between bookshelf and reader

On `@media (prefers-reduced-motion: no-preference)`, `index.html` SHALL opt into native cross-document `@view-transition` and transiently assign `view-transition-name: active-book-cover` to the target book's `.book-card__cover` during `pageswap` to `reader.html` and `pagereveal` from `reader.html`, clearing it once settled without altering single-click mouse, keyboard `Enter`, or two-tap touch navigation.

#### Scenario: Opening a book morphs its cover smoothly into the reader

- **WHEN** `prefers-reduced-motion: no-preference` is active and a visitor navigates from `index.html` to `reader.html?book=<id>`
- **THEN** the browser captures that book's `.book-card__cover` under `active-book-cover` and morphs it smoothly into the reader without JS click routing or page-turn animation code

#### Scenario: Returning from the reader morphs back to the active shelf card and cleans up

- **WHEN** `prefers-reduced-motion: no-preference` is active and a visitor navigates back from `reader.html?book=<id>` to `index.html`
- **THEN** the matching `.book-card__cover` receives `active-book-cover` during `pagereveal` and clears its inline `view-transition-name` once the transition finishes so resting 3D shelf cards keep zero permanent stacking-context overrides

#### Scenario: Reduced motion, settings navigation, and unsupported browsers fall back cleanly

- **WHEN** `prefers-reduced-motion: reduce` is active, the visitor navigates to `settings.html`, or the browser lacks MPA View Transitions
- **THEN** navigation proceeds instantaneously via native `<a href>` with zero errors and unchanged 3D shelf layout
