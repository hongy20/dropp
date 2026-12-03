# Spec Delta

## MODIFIED Requirements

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
