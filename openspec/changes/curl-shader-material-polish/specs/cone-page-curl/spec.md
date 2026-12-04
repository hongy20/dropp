# Spec Delta

## MODIFIED Requirements

### Requirement: Deformed normal Lambert shading with configurable light position

The shader pipeline SHALL compute a deformed surface normal in vertex space and apply ambient plus Lambert diffuse shading driven by `u_lightPos`, combined with subtle view-dependent Blinn-Phong paper sheen and selective warm metallic-foil specular highlights using `u_cameraPos`, without requiring UI lighting controls.

#### Scenario: Curled surface exhibits shading gradient responsive to `u_lightPos`

- **WHEN** a page curls out of the `z = 0` plane or `u_lightPos` is configured to a new 3D position (statically or via `Motion light`)
- **THEN** the fragment shader shades vertices according to their deformed surface normals relative to `u_lightPos` and `u_cameraPos`, smoothly varying diffuse illumination and subtle paper satin sheen without altering vertex positions

#### Scenario: Warm gilded inks glint selectively while neutral paper stays matte

- **WHEN** a page containing warm gold/brass inks (such as *Celestia*) curls or tilts under `u_lightPos`
- **THEN** warm metallic ink regions exhibit a focused golden specular highlight while white/cream paper, black text, and dark backgrounds remain matte

## ADDED Requirements

### Requirement: Binding-gutter shadow and procedural paper/foil material pass

The fragment shader SHALL render UV-anchored procedural paper fiber grain (without screen-space shimmer or external textures) and a narrow exponential binding-gutter shadow driven by `u_spineEdge` and `u_gutterStrength`, mirroring spine edges onto double-sided spread back faces while preserving the flat fast path and idle-when-stationary redraw gating.

#### Scenario: Landscape spreads render a physical spine-gutter shadow at the central seam

- **WHEN** a double-page spread is displayed in landscape mode
- **THEN** the left page shades a subtle binding crease along its right edge (`u_spineEdge = 2`), the right page shades along its left edge (`u_spineEdge = 1`), and double-sided turning back faces mirror the spine edge cleanly

#### Scenario: Procedural paper grain stays anchored to page UVs during curl and zoom

- **WHEN** a page is zoomed in or curled in 3D
- **THEN** subtle paper grain remains locked to page texture coordinates (`v_uv`) without swimming, shimmering, or blurring inline SVG text

#### Scenario: Flat fast path, redraw gating, and vertex isometry remain intact

- **WHEN** pages rest stationary or render via the flat fast path (`u_isFlat = 1`)
- **THEN** the render loop stays idle with zero extra draw calls, flat pages keep exact pixel alignment with zero 3D finite-difference evaluation, and cone/cylinder vertex deformation remains unchanged
