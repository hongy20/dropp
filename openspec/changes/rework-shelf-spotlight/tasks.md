# Tasks

## 1. Shelf Spotlight Beam & Dark-Room Contrast

- [x] 1.1 Replace the behind-card spotlight pseudo-element and bright resting shelf in `src/library.css` with a dark-by-default gallery resting state (`.cabinet::after` ambient dark veil and dimmed `.book-card` resting filter) plus a wide, soft-topped front-overlaid overhead spotlight beam on the active `.book-card` (`pointer-events: none`, blurred penumbra, zero sharp apex or rectangular clip lines) and warm ledge bounce highlight beneath the book; verify `.book-card__meta` text remains sharp and legible.
- [x] 1.2 Ensure hovering or keyboard-focusing a `.book-card` illuminates only that book while all others stay in the dark without applying `filter` or `opacity` to `.shelf__item` shelf boards, keep books completely stationary (no vertical lift/jump `transform`), and ensure `prefers-reduced-motion: reduce` preserves the spotlight and dark contrast cleanly; verify in Chrome DevTools across portrait (2-col) and landscape (3-col) layouts.

## 2. Verification

- [x] 2.1 Run `npm run lint`, `npm run format:check`, and `npm run build` and verify zero errors or formatting issues.
- [ ] 2.2 Manually inspect `index.html` via `npm run dev` in Chrome (resting dark-room state, mouse hover, keyboard `Tab` `:focus-visible`, stationary book position, and `prefers-reduced-motion: reduce`) and confirm the wide soft beam overlays the selected cover, unlit books remain in the dark, and shelf boards remain unbroken across rows.
