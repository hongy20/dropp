# Tasks

## 1. Landscape Backward Left-to-Right Curl

- [x] 1.1 Add `u_flipX` spine-mirroring support to `src/shaders/cone.vert.glsl` (`pos.x = -pos.x` when `u_flipX > 0.5`), add pure `resolveLandscapeTurnDirection` and X-mirrored backward curl CPU reference helper `deformVertexLandscapeBackwardCurl` in `src/gl/coneMath.ts`, and verify unit tests in `src/gl/coneMath.test.ts` pass (`npm test`) for endpoints (`q = 0` on `[-W, 0]`, `q = 1` on `[0, W]`), `+Z` lift, isometry, and turn-direction locking.
- [x] 1.2 Wire `landscapeTurnDir` locking and `u_flipX` / `q = 1 - p` evaluation (plus mirrored `grabNormX` pointer tracking on backward drags) into `src/gl/renderer.ts`, verifying `tsc && vite build` succeeds and backward landscape swipes in Chrome `curl` mode lift from the outer-left edge and flip left-to-right cleanly without partial-release snaps.

## 2. Floating Bottom Page Indicator Outside Page Content

- [x] 2.1 Remove `.page__badge` creation from `src/main.ts` and add `<output id="page-indicator" class="page-indicator" aria-live="polite" aria-atomic="true"></output>` outside `<canvas>` in `reader.html` styled via `src/style.css` (removing unused `.page__badge` rules), verifying `npm run build` succeeds and `.page__content` textures contain zero embedded page badges.
- [x] 2.2 Create `src/pageIndicator.ts` (formatting `Page N / Total` and `Pages L–R / Total`, managing `2500 ms` idle auto-fade and interaction wakeups) with unit tests in `src/pageIndicator.test.ts`, and wire `onActivePagesChange` from `src/gl/renderer.ts` in `src/main.ts`, verifying `npm test` passes and the indicator auto-fades after 2.5 s idle in Chrome.

## 3. Compact Bookshelf with Cover-Overlaid Metadata

- [x] 3.1 Move `.book-card__meta` inside `.book-card__cover` in `src/library.ts` and update `src/library.css` with a semi-transparent dark backdrop (`position: absolute; inset-inline: 0; bottom: 0`), flush wooden shelf board placement (`bottom: 0`), and compact row sizing (smaller `.book-card` max-width, slimmer shelf board, tighter row spacing), verifying in Chrome portrait and landscape views that zero metadata extends below the support board and hover lift moves cover and metadata together.

## 4. Integration & Tooling Verification

- [x] 4.1 Run `npm run format:check`, `npm run lint`, `npm test`, and `npm run build` and confirm all exit `0`, plus verify all three changes visually in Chrome 157+ (landscape backward curl, bottom auto-fading page indicator, and compact bookshelf cover metadata).

## Workflow follow-up

- Sync delta specs and archive `reader-curl-and-ui-polish` via `openspec-archive-change` after implementation and verification are complete.
