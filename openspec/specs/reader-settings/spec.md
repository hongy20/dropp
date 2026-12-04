# reader-settings Specification

## Purpose

Provides a dedicated settings page (`settings.html`), browser-persisted reader preferences (`localStorage`), and feature-availability explanations for disabled options across Dropp.

## Requirements

### Requirement: Dedicated multi-page settings entrypoint and navigation

`settings.html` SHALL be served and built as a Vite multi-page entrypoint alongside `index.html` and `reader.html`, reachable via native `<a href="./settings.html">` from the library (`index.html`), with a native return link back to `./` (or a sanitized same-origin `./...` `?return=` target when supplied).

#### Scenario: Visitor opens settings from the library or reader and navigates back

- **WHEN** a visitor opens `settings.html` from `index.html` (or via a safe relative `?return=` URL) and activates the return link
- **THEN** the browser navigates cleanly back to `./` or the sanitized relative return target without broken relative paths

### Requirement: Persisted reader preferences with defaults

`settings.html` SHALL let visitors choose transition mode (`slide`, `stack`, `curl`; default `slide`), portrait layout direction (`horizontal`, `vertical`; default `horizontal`), reading surround theme (`dark`, `sepia`, `light`; default `dark`), and opt-in motion lighting (`boolean`; default `false`), persisting selections in `localStorage` and falling back safely to defaults when storage is empty, invalid, or unavailable.

#### Scenario: Selected settings persist across browser reloads

- **WHEN** a visitor selects a transition mode, portrait layout direction, reading theme, and motion-lighting preference in `settings.html` and reloads or opens `reader.html`
- **THEN** the reader applies the persisted preferences and defaults cleanly to `slide`, `horizontal`, `dark`, and `false` when no stored preference exists

### Requirement: Feature detection and explanations for disabled settings

`settings.html` SHALL evaluate browser and viewport support for each option (HTML-in-Canvas/WebGL2 for `curl`, CSS `view()` scroll-driven animations for `stack`/`curl`, portrait orientation applicability for `vertical`, and `DeviceOrientationEvent` plus `curl` capability for `motionLighting`), disable unsupported options, show an accessible explanation (`aria-describedby`), and invoke `DeviceOrientationEvent.requestPermission()` from the toggle gesture when present.

#### Scenario: Unsupported browser or viewport disables inapplicable options with explanation

- **WHEN** `settings.html` loads in a browser lacking HTML-in-Canvas/WebGL2, CSS `view()` timelines, or `DeviceOrientationEvent`, or in a landscape viewport where portrait-only vertical layout does not apply
- **THEN** each affected setting control is disabled and paired with an accessible explanation describing why it is disabled
