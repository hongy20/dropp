# Spec Delta

## MODIFIED Requirements

### Requirement: Book scroller and renderer-agnostic page DOM structure

`reader.html` SHALL render `.book` with `1..N` `.page` elements and `--page-aspect` from the selected catalog book, populated with inline `<svg>` content inside `.page__content` without embedded page-number badges, plus minimal icon-only top-left `Library` and top-right `Fullscreen` corner controls (without `Settings` or `Motion light` controls in `reader.html`), an external bottom `.page-indicator` outside `<canvas>`, and preserved native SVG links.

#### Scenario: Eighteen accessible HTML/SVG pages rendered

- **WHEN** `reader.html` is loaded in Chrome with the default Málaga catalog book
- **THEN** `.book` contains 18 `.page` elements rendering inline `page_1.svg` through `page_18.svg` cleanly without `.page__badge` overlays inside `.page__content`, and reader chrome contains only the icon-only `Library` and `Fullscreen` corner controls

#### Scenario: Selected catalog book renders N accessible HTML/SVG pages

- **WHEN** `reader.html?book=<id>` is loaded in Chrome for a catalog book with `N` pages
- **THEN** `.book` contains `N` `.page` elements rendering inline `page_1.svg` through `page_N.svg` with `--page-aspect` set from the book manifest and zero page-number badges inside `.page__content`

## ADDED Requirements

### Requirement: Minimal auto-fading corner chrome and fullscreen toggle

`reader.html` SHALL provide a top-left icon-only `<a href="./">` (`aria-label="Back to library"`) and a top-right icon-only `<button>` (`aria-label="Enter fullscreen"` / `"Exit fullscreen"`, hidden when `document.fullscreenEnabled` is false) using the native Fullscreen API (`fullscreenchange`-synced) plus optional `f` key toggle; both controls SHALL auto-fade after `2500 ms` of inactivity and wake on interaction while staying visible on hover or focus.

#### Scenario: Clicking the fullscreen button toggles browser fullscreen state

- **WHEN** `document.fullscreenEnabled` is true and the visitor activates the top-right fullscreen button (or presses `f` outside text inputs without modifier keys)
- **THEN** the reader enters or exits fullscreen via the native Fullscreen API and updates the button's `aria-label`, `aria-pressed`, and icon to match `fullscreenchange`

#### Scenario: Unsupported fullscreen hides the fullscreen button cleanly

- **WHEN** `document.fullscreenEnabled` is false
- **THEN** the fullscreen toggle button is hidden without leaving an empty gap or breaking the top-left library link

#### Scenario: Corner controls auto-fade during reading and stay visible while hovered or focused

- **WHEN** no interaction occurs for `2500 ms` and neither corner control is hovered or keyboard-focused
- **THEN** both corner controls fade smoothly to `opacity: 0` (respecting `prefers-reduced-motion`) and reappear immediately upon pointer movement, pointer press, scroll, wheel, keyboard input, hover, or focus

### Requirement: Reader surround theme

`reader.html` SHALL apply the persisted reading surround `theme` (`dark`, `sepia`, or `light`; default `dark`) via `body[data-theme]` to style the viewport background and floating chrome contrast without modifying page SVG artwork or WebGL curl rendering.

#### Scenario: Persisted theme styles the reader surround and chrome contrast

- **WHEN** `reader.html` loads with `theme` set to `dark`, `sepia`, or `light`
- **THEN** `document.body.dataset.theme` matches that theme, updating the reader backdrop and floating control contrast while leaving SVG page content and curl geometry unchanged
