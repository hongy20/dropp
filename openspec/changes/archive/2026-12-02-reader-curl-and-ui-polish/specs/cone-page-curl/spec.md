# Spec Delta

## MODIFIED Requirements

### Requirement: Double-sided paired textures in landscape spread curl mode

In landscape `curl` mode, forward turns SHALL curl right-to-left across the spine (`p in [0, 1)`) with the outgoing right page on front and incoming left page on back (`!gl_FrontFacing`). Backward turns in landscape double-page mode ONLY SHALL mirror the curl across the spine (`x = 0`) using `q = 1 - p`, lifting the outer-left edge toward `+Z` with locked direction. Portrait `curl` SHALL keep its unmirrored curl and warm blank-paper back face.

#### Scenario: Flipping forward from Page 1 shows Page 2 on the curled back face and Page 3 revealed on the right

- **WHEN** the user flips forward from Page 1 in landscape `curl` mode
- **THEN** the turning leaf shows Page 1 on its front face, Page 2 (readable when landed on the left) on its curled back face, and Page 3 stationary on the right half underneath

#### Scenario: Flipping forward from an interior spread shows the next even page on the curled back face

- **WHEN** the user flips forward from spread `(2k, 2k+1)` to `(2k+2, 2k+3)` in landscape `curl` mode
- **THEN** page `2k` stays flat on the left, page `2k+3` renders flat on the right underneath, and the turning leaf displays page `2k+1` on the front and page `2k+2` on the curled back face

#### Scenario: Flipping backward curls the left page back across the spine with its paired odd page on the reverse face

- **WHEN** the user swipes backward from spread `(2k+2, 2k+3)` to `(2k, 2k+1)` in landscape `curl` mode
- **THEN** the turning leaf lifts from the outer-left edge toward `+Z` using the X-mirrored curl (`q = 1 - p`) and turns left-to-right onto the right half, showing page `2k+2` initially facing the camera and page `2k+1` on the revealed underside without direction snaps on partial release

#### Scenario: Mirrored backward curl CPU reference satisfies isometry and endpoint identities

- **WHEN** the unit test suite evaluates the mirrored landscape backward curl reference across `q in [0, 1]` and `conicContribution in [-1, 1]`
- **THEN** all deformed vertices are finite, `q = 0` rests flat on `[-pageWidth, 0]`, mid-turn lifts into `z > 0`, `q = 1` lands flat on `[0, pageWidth]`, and isometric distance/arc-length invariants hold within floating-point tolerance

#### Scenario: Portrait single-page curl retains warm blank-paper back face

- **WHEN** the user turns forward or backward in portrait single-page `curl` mode
- **THEN** the turning page keeps its existing unmirrored curl trajectory (`u_flipX = 0`, never applying the landscape double-page X-mirrored backward curl) and renders the warm blank-paper tone on its reverse face without a paired back-page texture
