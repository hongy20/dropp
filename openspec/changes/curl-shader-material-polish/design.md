# Design

## Context

See [proposal.md](proposal.md) for motivation. All page deformation occurs in `src/shaders/cone.vert.glsl`, which must remain untouched per `AGENTS.md`. `src/shaders/page.frag.glsl` currently multiplies sampled texture RGB by a single scalar `0.55 + 0.45 * ndotl`.

## Goals / Non-Goals

**Goals:**

- Add subtle tactile paper grain, a realistic spine-gutter crease shadow, and view-dependent satin/metallic-gold specular shading purely in `page.frag.glsl` + uniform wiring.
- Keep zero extra render passes, zero external textures, and zero changes to `cone.vert.glsl` or redraw gating.
- Mirror spine-edge and foil/gutter math in a pure CPU module (`src/gl/materialShading.ts`) for deterministic unit tests.

**Non-Goals:**

- Procedural audio/sound effects or user-facing material sliders.
- Per-book shader overrides or metadata flags (foil detection is purely color/chroma-based on rendered pixels).
- Screen-space shadow mapping or multi-pass ambient occlusion.

## Decisions

1. **UV-anchored 2D value noise for paper grain**
   - **Decision**: Compute lightweight 2D hash value noise directly on `v_uv * vec2(220.0, 310.0)` (isotropic across `1000 / 1414` aspect) modulating luminance by `~±0.018`, attenuated slightly on deep dark tones so midnight backgrounds don't show noisy speckling.
   - **Rationale**: Anchoring noise to `v_uv` guarantees zero swimming during 3D curl or zoom/pan while keeping zero external asset overhead.

2. **Explicit `u_spineEdge` and `u_gutterStrength` uniforms**
   - **Decision**: Pass `u_spineEdge` (`0` none, `1` left `v_uv.x = 0`, `2` right `v_uv.x = 1`, `3` top `v_uv.y = 0`) and `u_gutterStrength` (`[0, 1]`) per draw call:
     - Landscape spreads: left page uses `u_spineEdge = 2`, right page uses `u_spineEdge = 1` (and when drawing a turning leaf, back face flips `u_spineEdge` between `1` and `2` because `gl_FrontFacing` switches `v_uv.x -> 1.0 - v_uv.x` to stay spine-aligned).
     - Portrait horizontal: `u_spineEdge = 1` with gentler strength (`0.55`).
     - Portrait vertical (top hinge): `u_spineEdge = 3` with gentler strength (`0.55`).
   - **Rationale**: Avoids hardcoding landscape vs. portrait assumptions inside GLSL; `resolveSpineEdge()` in `src/gl/materialShading.ts` is trivial to unit test.

3. **Selective warm metallic-foil weight from pixel chroma**
   - **Decision**: Compute `foilWeight = smoothstep(0.28, 0.58, chroma) * warmBias * luminanceGate` where `warmBias` favors gold/amber/brass hues (`r > b`, `g > 0.45 * r`, bounded luminance `[0.25, 0.92]`) so antique gold/amber ink glints brightly with a tight Blinn-Phong highlight (`pow(ndoth, 42.0)` tinted gold), while neutral cream paper, black text, and saturated cool blues receive only a subtle broad satin sheen (`pow(ndoth, 10.0) * 0.04`).
   - **Rationale**: Enhances _Celestia_, _Málaga_, _Flora Botanica_, and _Kaleido_ automatically with zero book-specific flags or extra texture channels.

4. **Shared `computeCameraZ` from `src/gl/camera.ts`**
   - **Decision**: Export `computeCameraZ(viewportHeight)` from `src/gl/camera.ts` (using the exact existing `fov = 45°` formula `0.5 * viewportHeight / tan(pi/8)`) and upload `u_cameraPos = (0, 0, camZ)` alongside `u_lightPos` once per frame in `renderer.ts`.
   - **Rationale**: Keeps specular half-vector `H = normalize(L + V)` physically consistent with the camera projection in `camera.ts`.

## Risks / Trade-offs

- **Back-face UV flip vs. spine edge on landscape turns** → Because `page.frag.glsl` samples `u_backPageTex` with `vec2(1.0 - v_uv.x, v_uv.y)`, the bound spine of the back page sits on the same `v_uv.x` edge (`0` for forward turns where back is an even left page whose spine is on its right in texture space -> `1 - v_uv.x` flips it to `v_uv.x = 0`!). Verify explicitly in `resolveSpineEdge` unit tests and visually in Chrome across forward and backward landscape turns.
- **Overly dark gutter or noisy text** → Keep gutter width narrow (`exp(-dist * 38.0) * 0.24 * u_gutterStrength`) and grain amplitude tiny (`±1.8%`) so typography near margins stays crisp and high-contrast.
