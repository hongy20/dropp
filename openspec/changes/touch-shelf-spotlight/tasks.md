# Tasks

## 1. Touch Spotlight Controller & Tests

- [ ] 1.1 Create `src/shelfSpotlight.ts` exporting `attachTouchSpotlight(root, doc?, win?)` with passive `pointerdown` fallback tracking, `click` interception strictly for `pointerType === "touch"` (first tap sets `data-spotlight="true"` and calls `preventDefault()`, tapping another card moves `data-spotlight="true"`, second tap on the active card allows native anchor navigation, mouse/keyboard clicks pass through untouched), outside-card click dismissal, `Escape` dismissal, mouse `pointermove` handoff cleanup, `pageshow` bfcache cleanup, and `dispose()`; wire it in `src/library.ts` after rendering cards.
- [ ] 1.2 Add unit tests in `src/shelfSpotlight.test.ts` covering first touch tap activation, switching spotlight to another book, second touch tap native navigation, outside click dismissal, `Escape` key dismissal, mouse click single-tap pass-through, mouse `pointermove` cleanup, `pageshow` cleanup, and `dispose()`, and verify `npm test` passes.

## 2. CSS Touch Spotlight State & Sticky-Hover Prevention

- [ ] 2.1 Update `src/library.css` to mirror all active spotlight styles (overhead beam `::before`, ledge bounce `::after`, `z-index`, cover brightness/contrast/saturation, and `.book-card__cover` shadow) onto `.book-card[data-spotlight="true"]`, wrap `:hover` spotlight rules inside `@media (hover: hover)` while keeping `:focus-visible` and `[data-spotlight="true"]` unconditional, add `.book-card[data-spotlight="true"] .book-card__pages::after { content: " · Tap to open"; }`, and confirm `prefers-reduced-motion: reduce` applies cleanly without animations.

## 3. Verification

- [ ] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm all checks pass cleanly with zero warnings or formatting errors.
- [ ] 3.2 Manually inspect `index.html` via `npm run dev` in Chrome DevTools (touch device emulation and desktop): verify two-tap spotlight-then-open, switching spotlight between books, tap-outside and `Escape` dismissal without sticky `:hover`, native touch scrolling starting on a book card without toggling spotlight, single-click mouse and keyboard `Tab`/`Enter` navigation, and returning via browser Back clearing stale `data-spotlight`.
