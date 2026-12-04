# Spec Delta

## ADDED Requirements

### Requirement: Cross-document View Transition participation on reader navigation

On `@media (prefers-reduced-motion: no-preference)`, `reader.html` SHALL opt into native cross-document `@view-transition` and transiently assign `view-transition-name: active-book-cover` to `#book-canvas` during library-to-reader (`pagereveal`) and reader-to-library (`pageswap`) transitions, clearing the inline property on `finished` so WebGL2 HTML-in-Canvas rendering, zoom/pan, and native CSS scroll-snap stay untouched.

#### Scenario: Reader canvas participates transiently on entry and exit without affecting reading

- **WHEN** a visitor enters `reader.html?book=<id>` from `index.html` or returns via the top-left library link under `prefers-reduced-motion: no-preference`
- **THEN** `#book-canvas` participates as `active-book-cover` for the transition duration and clears its inline `view-transition-name` immediately upon completion without interrupting WebGL rendering or scroll-snap physics

#### Scenario: Reduced motion disables reader cross-document view transitions

- **WHEN** `prefers-reduced-motion: reduce` is active on `reader.html`
- **THEN** `@view-transition` is inactive and navigation completes instantaneously without transition effects
