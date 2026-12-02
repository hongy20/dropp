# Spec Delta

## MODIFIED Requirements

### Requirement: Wooden bookshelf cabinet backdrop and full-width thick wooden shelf boards

The library page SHALL render a wooden bookshelf background and full-width thick wooden shelf boards directly beneath compact book rows using CSS/inline SVG styling with zero external image dependencies. `.book-card__meta` SHALL overlay the bottom of `.book-card__cover` with a semi-transparent dark backdrop so nothing extends below the support board.

#### Scenario: Full-width thick wooden board supports partial and full rows

- **WHEN** the library renders one or more books in portrait or landscape orientation
- **THEN** a thick wooden shelf board spans the full shelf row width directly beneath every row of book covers with zero metadata extending below the board and zero external image requests

#### Scenario: Book metadata overlays the cover with a semi-transparent backdrop

- **WHEN** a visitor views or hovers/focuses a book card on `index.html`
- **THEN** `.book-card__meta` renders inside `.book-card__cover` with a legible semi-transparent dark backdrop, lifts seamlessly with the cover on `:hover`/`:focus-visible`, and sits cleanly inside compact shelf rows
