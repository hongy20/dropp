# Design

## Context

See [proposal.md](proposal.md) for motivation. Currently, [reader.html](../../../reader.html) renders `<nav class="controls">` at top-center containing `Library`, `Settings`, and `Motion light` buttons, which stay permanently visible over the top of the book. Meanwhile, [pageIndicator.ts](../../../src/pageIndicator.ts) already implements a `2500 ms` idle auto-fade timer for `.page-indicator`.

## Goals / Non-Goals

**Goals:**

- Reduce reader top chrome to two quiet, icon-only floating corner controls (top-left `Library`, top-right `Fullscreen`) that auto-fade cleanly alongside reading inactivity and reappear on interaction.
- Wire native Fullscreen API (`requestFullscreen` / `exitFullscreen` + `fullscreenchange` + `f` shortcut) via a small, pure unit-testable module (`src/fullscreen.ts`) that stays safe when unsupported.
- Relocate `Motion light` into `settings.html` and add persisted `theme` (`dark`, `sepia`, `light`) to `src/settingsStore.ts` without modifying WebGL curl shaders or CSS scroll-snap mechanics.

**Non-Goals:**

- Changing cone page-curl shaders, zoom/pan gestures, or page-turn physics.
- Adding a floating settings drawer inside `reader.html` (all preferences live in `settings.html`).

## Decisions

1. **Two independent corner icon buttons instead of a centered top pill**
   - **Decision**: Replace `<nav class="controls">` in `reader.html` with lightweight corner elements inside `<header class="reader-chrome">` (or direct corner controls: top-left `<a class="chrome-btn chrome-btn--back" href="./" aria-label="Back to library">` and top-right `<button id="controls-fullscreen" class="chrome-btn chrome-btn--fullscreen" type="button" aria-label="Enter fullscreen" aria-pressed="false">`) using crisp inline `20x20` SVG icons inside `>= 40x40px` hit targets, inset by `env(safe-area-inset-top)` / `env(safe-area-inset-left/right)`.
   - **Rationale**: Corner placement clears the central reading axis completely (including the top gutter/spine in landscape spread mode) and eliminates visual clutter.
   - **Alternatives considered**: Keeping a centered pill with fewer buttons (still sits over the book's central top edge / spine); swipe-down drawer (adds touch interception risk near scroll-snap container).

2. **Idle auto-fade controller with hover/focus hold**
   - **Decision**: Extract or share a small idle-visibility helper (`src/chromeIdle.ts` or extend idle pattern from `src/pageIndicator.ts`) managing `2500 ms` inactivity timeout for the corner controls. Pause/cancel hiding while either corner button has `:hover` or `:focus-visible` (and wake immediately on `pointerdown`, `pointermove`, `wheel`, `keydown`, or `scroll`), using `opacity` + `transition` gated behind `@media (prefers-reduced-motion: no-preference)`.
   - **Rationale**: Keeps the reader completely unobstructed during focused reading while remaining instantly discoverable on hover, tap, scroll, or keyboard Tab.
   - **Alternatives considered**: Always-hidden until edge-tap (harder to discover on desktop); always-visible (distracting).

3. **Fullscreen isolation & keyboard shortcut**
   - **Decision**: Create `src/fullscreen.ts` wrapping `document.fullscreenEnabled`, `document.fullscreenElement`, `document.documentElement.requestFullscreen()`, `document.exitFullscreen()`, and `fullscreenchange`. Hide the button (`hidden = true`) when `fullscreenEnabled` is false. Bind `f` keydown only when `!event.ctrlKey && !event.metaKey && !event.altKey` and `event.target` is not an input/textarea/select/contentEditable. Stop pointer propagation only on the corner buttons if needed so tapping fullscreen never triggers canvas double-tap zoom.
   - **Rationale**: Pure dependency-injected helper enables deterministic Vitest coverage without a real browser fullscreen surface.

4. **Moving `Motion light` permission + persistence to `settings.html`**
   - **Decision**: Extend `ReaderSettings` in `src/settingsStore.ts` with `theme: "dark" | "sepia" | "light"` (default `"dark"`) and `motionLighting: boolean` (default `false`). In `src/settings.ts`, evaluate `motionLighting` capability (`typeof DeviceOrientationEvent !== "undefined"` and `curl` supported) and call `DeviceOrientationEvent.requestPermission()` directly inside the checkbox `change` handler when present. On `reader.html`, if `settings.motionLighting && effectiveMode === "curl"`, call `motionLighting.enable()` automatically (which handles non-iOS browsers immediately and silently falls back to static `DEFAULT_LIGHT_POS` if permission wasn't granted or sensors are absent).
   - **Rationale**: Preserves iOS Safari's user-gesture requirement for `requestPermission()` inside `settings.html` while keeping `reader.html` free of top-bar controls.

5. **Surround themes via CSS custom properties on `body[data-theme]`**
   - **Decision**: Define `--reader-bg`, `--chrome-bg`, `--chrome-fg`, `--chrome-border`, and `--indicator-bg` on `body[data-theme="dark" | "sepia" | "light"]` (`#1a1917` charcoal for `dark`, `#e8dfd0` warm parchment for `sepia`, `#f2f1ee` studio paper gray for `light`).
   - **Rationale**: Pure CSS variables decouple surround ergonomics from WebGL shaders and inline SVG page colors.

## Risks / Trade-offs

- **iOS Safari permission state across page navigation (`settings.html` → `reader.html`)** → Calling `DeviceOrientationEvent.requestPermission()` on the toggle gesture in `settings.html` grants origin-level orientation access in the same browsing session; if a returning user opens `reader.html` directly in a fresh session where permission was reset, `motionLighting.enable()` catches rejection and falls back silently to `DEFAULT_STATIC_LIGHT_POS`.
- **Fullscreen button click bubbling into canvas zoom/tap handlers** → Bind zoom/pan listeners on `<canvas>` / `.book` or ignore events originating inside `.reader-chrome` so clicking top-right fullscreen never zooms the page.
