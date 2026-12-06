# Tasks

## 1. Pure View Transition Helper & Tests

- [x] 1.1 Create `src/viewTransition.ts` exporting `resolveTransitionBookId(url, defaultBookId)`, `isLibraryUrl(url)`, `attachLibraryViewTransitions(shelfEl, defaultBookId)`, and `attachReaderViewTransitions(canvasEl)` using transient `view-transition-name: active-book-cover` assignment on `pageswap`/`pagereveal` and cleanup on `event.viewTransition.finished` (respecting `prefers-reduced-motion: reduce` and excluding `settings.html`).
- [x] 1.2 Create `src/viewTransition.test.ts` testing `resolveTransitionBookId` (explicit `?book=`, omitted `?book=` fallback, `settings.html` exclusion, subpath `/dropp/` URLs), `isLibraryUrl`, and transient `view-transition-name` assignment and `finished` cleanup on mock `pageswap`/`pagereveal` events; run `npm test` to confirm pass.

## 2. Wire Library & Reader CSS and Entrypoints

- [x] 2.1 Update `src/library.ts` to stamp `data-book-id` on `.book-card` and call `attachLibraryViewTransitions(shelf, BOOKS[0].id)`, and update `src/library.css` with `@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }` and `::view-transition-*(active-book-cover)` styling.
- [x] 2.2 Update `src/main.ts` to call `attachReaderViewTransitions(canvas)` and update `src/style.css` with `@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }` and matching `::view-transition-*(active-book-cover)` styling without altering `.book` or WebGL curl behavior.

## 3. Verification

- [x] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm zero errors or formatting issues.
- [ ] 3.2 Manually inspect in Chrome 157+ (`npm run dev`): verify opening any book morphs its cover from the 3D shelf into the reader, returning via the back link or browser Back morphs back to the same shelf card, `settings.html` transitions remain instant, `prefers-reduced-motion: reduce` disables the morph, and WebGL curl/zoom/3D shelf perspective work normally afterward.
