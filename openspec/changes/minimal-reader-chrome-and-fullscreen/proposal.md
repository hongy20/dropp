# Proposal

## Why

`reader.html` currently renders a persistent centered top bar with three labeled controls (`← Library`, `Settings`, `Motion light`) that draws attention away from the book content, while lacking an enter/exit fullscreen control and reading surround themes. Visitors should experience minimal, auto-fading corner controls inside the reader and configure preferences (including motion lighting and reading theme) in `settings.html`.

## What Changes

- Replace the persistent centered `.controls` bar on `reader.html` with **two minimal, icon-only, auto-fading corner buttons**:
  - Top-left: native `<a href="./">` back-to-library icon link (`aria-label="Back to library"`).
  - Top-right: `<button>` enter/exit fullscreen toggle (`aria-label="Enter fullscreen"` / `"Exit fullscreen"`, `aria-pressed`, synced to `fullscreenchange`, hidden when `document.fullscreenEnabled` is false).
  - Remove both the `Settings` link and the `Motion light` button from `reader.html`.
- Auto-fade both corner controls after `2500 ms` of inactivity and wake them on pointer, wheel, scroll, keyboard, hover, or focus (holding visible while hovered or keyboard-focused, respecting `prefers-reduced-motion`). Support pressing `f` (without modifiers or active form input) to toggle fullscreen when supported.
- **BREAKING / UI move**: Move the opt-in `Motion light` toggle out of `reader.html` into `settings.html` and persist `motionLighting: boolean` (default `false`) in `src/settingsStore.ts`, requesting `DeviceOrientationEvent.requestPermission()` directly from the settings toggle gesture when required and activating orientation-driven `u_lightPos` in `reader.html` whenever enabled in `curl` mode.
- Add a persisted **Reading theme** preference (`theme: "dark" | "sepia" | "light"`, default `"dark"`) in `src/settingsStore.ts` and `settings.html`, applied to `reader.html` via `body[data-theme]` for viewport surround and chrome contrast without altering SVG page artwork or WebGL curl math.
- **Out of scope**: Cone page-curl shader math, reading progress/bookmarks, and bookshelf spotlight styling.

## Capabilities

### New Capabilities

### Modified Capabilities

- `book-scroller`: Replace top bar `Library`/`Settings` links with minimal icon-only Library and Fullscreen corner controls, add auto-fading chrome & fullscreen toggle behavior, and add reader surround theme support.
- `book-library`: Update the reader back-to-library navigation requirement to specify the minimal icon-only top-left corner link.
- `reader-settings`: Extend persisted settings with `theme` and `motionLighting`, add capability/permission handling for motion lighting in `settings.html`, and reflect that `settings.html` is reached from the library rather than a reader top-bar button.
- `motion-lighting`: Move the opt-in `Motion light` toggle from `.controls` in `reader.html` to `settings.html` backed by persisted `motionLighting` preference.

## Impact

- Affected files (during implementation): `reader.html`, `src/style.css`, `src/main.ts`, `settings.html`, `src/settings.ts`, `src/settings.css`, `src/settingsStore.ts`, `src/pageIndicator.ts` (or a shared idle chrome helper), new `src/fullscreen.ts`, and unit tests (`src/settingsStore.test.ts`, `src/gl/motionLighting.test.ts`, new fullscreen/chrome-idle tests).
- Zero new runtime dependencies; preserves native CSS scroll-snap physics and WebGL2 HTML-in-Canvas behavior.
