# Proposal

## Why

`src/shaders/page.frag.glsl` currently applies only flat Lambert diffuse shading (`0.55 + 0.45 * ndotl`), leaving open spreads without a physical spine-gutter shadow, paper surfaces without subtle tactile grain, and metallic-gold showcase plates (such as *Celestia* under 3D curl or `Motion light`) completely matte.

## What Changes

- Keep `src/shaders/cone.vert.glsl` cone/cylinder deformation equations completely untouched, preserving Hong, Card & Chen isometry and all existing `coneMath.test.ts` invariants.
- Enhance `src/shaders/page.frag.glsl` and read-only shader uniforms in `src/gl/renderer.ts` with a pure procedural paper and foil material pass (zero external textures, zero runtime dependencies):
  1. **UV-anchored procedural paper fiber grain**: deterministic 2D value/hash noise evaluated in page `v_uv` coordinates (`~±1.8%` subtle luminance modulation) applied softly to front and blank back-face paper without screen-space shimmer during curl or zoom.
  2. **Binding-gutter ambient occlusion crease shadow**: driven by `uniform int u_spineEdge` (`0 = none`, `1 = left edge v_uv.x -> 0`, `2 = right edge v_uv.x -> 1`, `3 = top edge v_uv.y -> 0`) and `uniform float u_gutterStrength` (`[0, 1]`), shading a soft crease along the bound spine edge of landscape spread pages (right page `1`, left page `2`, mirrored on double-sided back faces) and portrait horizontal (`1`) / vertical top-hinge (`3`) bindings, attenuated smoothly while a leaf turns.
  3. **Blinn-Phong soft satin sheen & selective warm metallic-foil specular glint**: using deformed surface normal `N`, light direction `L = normalize(u_lightPos - v_worldPos)`, and view direction `V = normalize(u_cameraPos - v_worldPos)` (`u_cameraPos` passed from `renderer.ts` matching `camera.ts`'s `(0, 0, camZ)`), add subtle broad paper satin sheen plus a warm metallic/foil specular highlight gated to saturated warm-gold inks while keeping white/cream paper, black ink, and dark backgrounds matte.
- Add pure, unit-testable CPU reference helpers in `src/gl/materialShading.ts` (+ `src/gl/materialShading.test.ts`) mirroring spine-edge resolution, gutter attenuation, and foil mask weight.
- **Out of scope**: Procedural page-turn sound/audio, external noise or normal-map image assets, UI material controls in `settings.html`, or edits to vertex curl math in `cone.vert.glsl` / `coneMath.ts`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `cone-page-curl`: Extend deformed normal Lambert shading to include view-dependent satin sheen and warm metallic-foil specular highlights (`u_cameraPos`), and add UV-anchored procedural paper grain plus binding-gutter crease shadow (`u_spineEdge`, `u_gutterStrength`).

## Impact

- Affected files (during implementation): `src/shaders/page.frag.glsl`, `src/gl/camera.ts` (expose `computeCameraZ`), `src/gl/renderer.ts`, new `src/gl/materialShading.ts`, new `src/gl/materialShading.test.ts`.
- Zero new runtime dependencies; `src/shaders/cone.vert.glsl` and `src/gl/coneMath.ts` remain untouched.
