# Design

## Context

See [proposal.md](proposal.md) for motivation and [spec.md](specs/book-library/spec.md) for behavioral requirements. Currently, [library.css](../../../src/library.css) illuminates `.book-card` exclusively via `.book-card:hover` and `.book-card:focus-visible`, and [library.ts](../../../src/library.ts) renders native `<a class="book-card">` elements with no touch interaction handling. Because touch screens do not emit hover before a tap and mobile Chrome synthesizes a sticky `:hover` state after tapping an `<a>` element, touch users currently navigate immediately on the first tap and cannot inspect or dismiss a book's spotlight.

## Goals / Non-Goals

**Goals:**

- Allow touch users to toggle a book's spotlight on with one tap, switch between books with one tap, dismiss by tapping outside (or pressing `Escape`), and open the spotlighted book on the second tap.
- Keep mouse clicks and keyboard `Tab`/`Enter` activation 100% single-action and native.
- Prevent sticky `:hover` states on touch devices from overriding `data-spotlight="true"` dismissal.
- Keep touch scrolling completely native with zero `touchstart`/`touchmove` listeners.
- Keep the logic isolated in a pure DOM controller with unit tests matching the repo's existing controller pattern (`src/fullscreen.ts`, `src/chromeIdle.ts`).

**Non-Goals:**

- Replacing native `<a href="./reader.html?book=<id>">` links with a JS click router.
- Adding extra interactive buttons inside `<a>` or header light-switch toggles.
- Modifying the spotlight beam's visual rendering (owned by `rework-shelf-spotlight`).

## Decisions

1. **Intercept `click` rather than `pointerdown` or `touchstart`**
   - **Decision**: Attach a `click` listener on the shelf container (and document for outside-tap dismissal) and inspect `(event as PointerEvent).pointerType` combined with a passive `pointerdown` tracker for the most recent pointer type (cleared on non-touch `pointerdown` and `keydown`). Only when the click originates from `"touch"` and the target `.book-card` does not already have `data-spotlight="true"` does the handler call `event.preventDefault()`, clear any other active card's `data-spotlight`, and set `data-spotlight="true"` on the tapped card.
   - **Rationale**: Touch-dragging to scroll the page natively suppresses the browser's synthesized `click` event, so zero `touchstart`/`touchmove` listeners or manual drag-threshold calculations are needed. On the second tap of an already-spotlighted card, `click` proceeds uninterrupted through the native `<a href>`, preserving standard link behavior (history, target, preload).
   - **Alternatives considered**: Tracking `touchstart`/`touchend` coordinates manually (duplicates browser tap detection and risks interfering with passive scroll conventions) or intercepting `pointerup` (fires before `click` and cannot cancel native anchor navigation cleanly).

2. **Gate `:hover` spotlight rules behind `@media (hover: hover)`**
   - **Decision**: Wrap `.book-card:hover` spotlight selectors (`::before`, `::after`, brightness/contrast filter, `z-index`, `.book-card__cover` shadow) inside `@media (hover: hover)`, while keeping `.book-card:focus-visible` and `.book-card[data-spotlight="true"]` unconditional.
   - **Rationale**: Mobile Chrome latches `:hover` onto the last tapped anchor until another element is tapped; gating `:hover` behind `@media (hover: hover)` ensures tapping outside a book card on a touch screen returns the shelf cleanly to the dark resting state without a lingering `:hover` spotlight.
   - **Alternatives considered**: Relying solely on `pointerType === "touch"` in JS without `@media (hover: hover)` (leaves a sticky `:hover` beam visible on Chrome Android after tapping outside).

3. **Pure DOM controller in `src/shelfSpotlight.ts` with hybrid & bfcache cleanup**
   - **Decision**: Export `attachTouchSpotlight(root, doc?, win?)` returning `{ getActiveCard(), clear(), dispose() }` from `src/shelfSpotlight.ts`, wired in `src/library.ts` after cards are appended. Listen for:
     - `click` on `doc` outside any `.book-card` → `clear()`
     - `keydown` (`Escape`) on `doc` → `clear()`
     - `pointermove` with `pointerType === "mouse"` on `doc` → `clear()` (hybrid laptop handoff)
     - `pageshow` on `win` → `clear()` (clears stale spotlight when returning via Back button / bfcache)
   - **Rationale**: Separating DOM event logic from `src/library.ts` keeps `src/library.ts` focused on rendering and allows deterministic Vitest unit testing in `src/shelfSpotlight.test.ts` with mocked DOM events and targets.
   - **Alternatives considered**: Inline listeners inside `src/library.ts` (harder to unit test cleanly without importing page bootstrap side effects).

4. **Pure-CSS `" · Tap to open"` micro-cue**
   - **Decision**: Render `.book-card[data-spotlight="true"] .book-card__pages::after { content: " · Tap to open"; }` in `src/library.css`.
   - **Rationale**: Communicates the two-tap action directly inside the illuminated metadata scrim without injecting invalid interactive elements inside `<a>`, changing card dimensions, or showing noise on mouse hover or keyboard focus.
   - **Alternatives considered**: Adding a separate badge element or tooltip (adds layout complexity and visual clutter).

## Risks / Trade-offs

- **Two-tap discoverability on touch** → Immediate overhead spotlight illumination plus `" · Tap to open"` appended on the metadata line makes the second-tap action explicit without blocking quick double-taps.
- **Browsers emitting `MouseEvent` instead of `PointerEvent` on `click` in older or synthetic environments** → Maintain a short-lived fallback flag updated on passive `pointerdown` (`lastPointerType`), cleared on mouse `pointerdown`/`pointermove` and keyboard `keydown`, so `click` still identifies touch taps reliably even when a synthetic/legacy `MouseEvent` lacks `pointerType`.
- **Hybrid touch + mouse devices (`(hover: hover)` with a touchscreen)** → Clearing `data-spotlight="true"` on `pointermove` (`pointerType === "mouse"`) prevents a previous touch spotlight from sticking after the user switches back to a mouse or trackpad.
