# Tasks

## 1. Settings Store & Settings Page Extensions

- [ ] 1.1 Extend `ReaderSettings`, `DEFAULT_SETTINGS`, `readSettings()`, `writeSettings()`, and `evaluateSettingsCapabilities()` in `src/settingsStore.ts` with `theme` (`"dark" | "sepia" | "light"`, default `"dark"`) and `motionLighting` (`boolean`, default `false`, gated on `supportsOrientation` + `curl` support), and update `src/settingsStore.test.ts` to pass `npm test`.
- [ ] 1.2 Add **Reading theme** radio controls (`dark`, `sepia`, `light`) and an opt-in **Motion light** toggle with capability explanation (`aria-describedby`) and gesture-bound `DeviceOrientationEvent.requestPermission()` handling to `settings.html`, `src/settings.css`, and `src/settings.ts`; verify preference persistence and disabled-state explanations in Chrome.

## 2. Fullscreen & Auto-Fading Corner Chrome

- [ ] 2.1 Create `src/fullscreen.ts` and `src/fullscreen.test.ts` implementing native Fullscreen API detection, `toggle()`, `fullscreenchange` synchronization, `aria-label`/`aria-pressed` updates, and `f` shortcut handling (ignoring modifier keys and text inputs), and verify `npm test` passes.
- [ ] 2.2 Create `src/chromeIdle.ts` (and unit tests in `src/chromeIdle.test.ts`) managing the `2500 ms` auto-fade timer for reader chrome with pointer/wheel/scroll/keyboard wake and hover/focus-within hold, and verify `npm test` passes.

## 3. Minimal Reader Chrome & Surround Themes

- [ ] 3.1 Replace `<nav class="controls">` in `reader.html` and `src/style.css` with the two minimal icon-only corner buttons (top-left `Library` `<a href="./">` and top-right `Fullscreen` `<button>`), remove `Settings` and `Motion light` controls from `reader.html`, and add `body[data-theme="dark" | "sepia" | "light"]` CSS variables with auto-fade and `prefers-reduced-motion` support; verify zero layout/zoom interference.
- [ ] 3.2 Update `src/main.ts` to apply `body.dataset.theme`, wire `src/fullscreen.ts` and `src/chromeIdle.ts`, and automatically enable `createMotionLightingController()` in `curl` mode when `settings.motionLighting` is `true` (falling back silently to `DEFAULT_LIGHT_POS` when unsupported/denied); verify existing `src/gl/motionLighting.test.ts` passes.

## 4. Verification

- [ ] 4.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm all checks pass cleanly.
- [ ] 4.2 Manually verify in Chrome (`npm run dev`) across portrait and landscape viewports: top corners show only the two icon buttons, both auto-fade after `2.5 s` and wake cleanly, fullscreen toggles via button and `f` key, themes (`dark`/`sepia`/`light`) switch surround appearance cleanly, and `Motion light` lives solely in `settings.html`.
