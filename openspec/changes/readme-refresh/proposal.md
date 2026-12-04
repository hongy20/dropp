# Proposal

## Why

`README.md` currently omits recently shipped features and modules—such as *Celestia* (`npm run generate:celestia`), 3D eye-level perspective bookshelf scrolling, touch shelf spotlight, minimal corner chrome with fullscreen and reading themes, reading progress/bookmarks, and modules like `src/readingStore.ts`, `src/shelfSpotlight.ts`, `src/chromeIdle.ts`, and `src/fullscreen.ts`—and will also need to reflect the newly proposed catalog books and reader enhancements once applied.

## What Changes

- Refresh `README.md` (scheduled as the final change to apply after the other active proposals land) so Overview, Available scripts, Repository Structure, and Specifications accurately reflect the current repository:
  - Document the updated showcase library (`public/books/`), all generator scripts (`generate:showcase`, `generate:celestia`, and `generate:books`), and the current `src/` modules and shaders.
  - Summarize the current reader & bookshelf capabilities concisely (3D perspective bookshelf, dark-room & touch spotlight, `Slide` / `Stack` / `Curl` modes, landscape spreads, zoom/pan, reading progress/bookmarks/TOC/thumbnails, cross-document transitions, opt-in motion lighting, reading themes, and paper/foil curl shading).
  - Preserve the existing `project-tooling` constraints: approachable tone, zero runtime dependencies, **Chrome 157+** with no experimental flag instructions, zero Hong–Card–Chen citations, zero project-progress tracking, and valid links to `openspec/` and `openspec/specs/`.
- **Out of scope**: Any changes to TypeScript, CSS, GLSL shaders, book assets, or CI workflows.

## Capabilities

### New Capabilities

### Modified Capabilities

- `project-tooling`: Ensure `README.md` stays synchronized with the current showcase books, npm generator scripts, and `src/` repository layout while preserving existing tone and content boundaries.

## Impact

- Affected files (during implementation): `README.md` only.
- Zero runtime dependencies; zero code or workflow changes.
