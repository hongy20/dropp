# Tasks

## 1. Shelf Spotlight Beam & Dark-Room Contrast

- [x] 1.1 Replace the behind-card spotlight pseudo-element in `src/library.css` with a front-overlaid overhead triangular top-to-bottom warm light beam on the active `.book-card` / `.book-card__cover` (`pointer-events: none`, feathered edges with zero rectangular clip lines) plus the warm ledge bounce highlight beneath the book; verify resting state stays cleanly lit and `.book-card__meta` text remains sharp and legible.
- [x] 1.2 Update sibling darkening rules in `src/library.css` so hovering or keyboard-focusing any `.book-card` strongly darkens all unlit `.book-card` siblings into shadow without applying `filter` or `opacity` to `.shelf__item` shelf boards, and ensure `prefers-reduced-motion: reduce` preserves the spotlight and dark contrast without vertical cover lift transforms; verify in Chrome DevTools across portrait (2-col) and landscape (3-col) layouts.

## 2. Verification

- [x] 2.1 Run `npm run lint`, `npm run format:check`, and `npm run build` and verify zero errors or formatting issues.
- [ ] 2.2 Manually inspect `index.html` via `npm run dev` in Chrome (resting state, mouse hover, keyboard `Tab` `:focus-visible`, and `prefers-reduced-motion: reduce`) and confirm the triangular beam overlays the selected cover, unlit books fall into darkness, and shelf boards remain unbroken across rows.
