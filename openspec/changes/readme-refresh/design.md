# Design

## Context

See [proposal.md](proposal.md) for motivation. Because `README.md` summarizes the repository's scripts, `public/books/` entries, and `src/` modules, it should be applied last—after the preceding changes (`second-shelf-showcase-books`, `cross-document-view-transitions`, `curl-shader-material-polish`, `reader-popover-navigation`) are merged—so every listed file path and npm script matches the actual working tree.

## Goals / Non-Goals

**Goals:**

- Synchronize `README.md` Overview, Available scripts, Repository Structure, and Specifications with the current repository on disk.
- Preserve every existing `project-tooling` constraint (Chrome 157+ without flags, zero Hong–Card–Chen citations, zero progress-tracking sections, concise tone).

**Non-Goals:**

- Modifying source code, tests, shaders, book assets, or CI configuration.

## Decisions

1. **Apply last, verifying every path against disk**
   - **Decision**: During `apply`, verify every directory, file path, npm script, and spec link listed in `README.md` directly against `package.json`, `src/`, `public/books/`, and `openspec/specs/` at the moment of editing.
   - **Rationale**: Prevents documentation drift if any preceding change names a helper module slightly differently.
