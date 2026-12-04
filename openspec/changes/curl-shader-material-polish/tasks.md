# Tasks

## 1. Pure Material Shading Helpers & Tests

- [ ] 1.1 Create `src/gl/materialShading.ts` exporting pure reference helpers `resolveSpineEdge(options)` (covering landscape left/right, portrait horizontal/vertical, and front/back face parity), `gutterOcclusion(uvX, uvY, spineEdge, strength)`, and `computeFoilWeight(r, g, b)` matching the GLSL fragment logic.
- [ ] 1.2 Create `src/gl/materialShading.test.ts` verifying spine-edge parity across landscape forward/backward turns and portrait layouts, bounded finite gutter attenuation (`[0, 1]`, peaking strictly at the spine seam), and selective warm-gold foil weighting (high on gold/brass, near-zero on white paper, black ink, and cool blues); run `npm test` to confirm pass.

## 2. Fragment Shader & Renderer Uniform Integration

- [ ] 2.1 Export `computeCameraZ` from `src/gl/camera.ts` and update `src/shaders/page.frag.glsl` (leaving `src/shaders/cone.vert.glsl` untouched) to add `u_cameraPos`, `u_spineEdge`, and `u_gutterStrength`, UV-anchored procedural paper grain, binding-gutter crease shadow, and Blinn-Phong satin + selective warm-foil specular shading on both front and back faces.
- [ ] 2.2 Wire `u_cameraPos`, `u_spineEdge`, and `u_gutterStrength` in `src/gl/renderer.ts` across `curl`, `slide`, and `stack` draws (including flat fast-path pages and double-sided landscape curl leaves) while preserving idle-when-stationary redraw gating.

## 3. Verification

- [ ] 3.1 Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build` and confirm zero errors or formatting issues.
- [ ] 3.2 Manually inspect in Chrome (`npm run dev`): verify spine-gutter shading on landscape spreads and portrait pages, grain stability at 4× zoom on `arcadia-blueprints` / `malaga`, and warm-gold specular highlights on `celestia` while curling and tilting with `Motion light`, confirming zero extra redraws at rest.
