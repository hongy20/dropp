# Spec Delta

## MODIFIED Requirements

### Requirement: Per-book bookmarks and jump-to-page popover

Activating `.page-indicator` SHALL open a compact bottom popover above `.page-indicator` with controls to bookmark/unbookmark the current page, jump directly to or remove saved bookmarks, browse a lazy-loaded horizontal page thumbnail strip (`Pages`) plus range scrubber (`1..N`), and switch to a `Contents` TOC tab when the book defines `toc` metadata; the popover SHALL close on jump, `Escape`, or outside click, and reset zoom to `scale = 1` before jumping if zoomed in.

#### Scenario: Visitor bookmarks a page and jumps back to it later

- **WHEN** a visitor opens the `.page-indicator` popover, toggles bookmark on page `5`, navigates elsewhere, and later selects bookmark `5` in the popover
- **THEN** the bookmark persists across reloads, the reader jumps instantaneously to page `5`, and the popover closes cleanly

#### Scenario: Visitor uses the page scrubber to jump directly to a page

- **WHEN** a visitor opens the `.page-indicator` popover and selects page `14` on the page scrubber
- **THEN** the reader jumps instantaneously to page `14` (or its owning spread in landscape) and updates `.page-indicator`

#### Scenario: Visitor browses and jumps via the lazy-loaded thumbnail strip

- **WHEN** a visitor opens the `.page-indicator` popover and clicks thumbnail `8` in the `Pages` thumbnail strip
- **THEN** active and bookmarked thumbnails are visually marked, clicking thumbnail `8` resets zoom if zoomed, jumps instantaneously to page `8` (or its owning spread), and closes the popover

#### Scenario: Visitor jumps via the Contents tab when TOC metadata exists

- **WHEN** the active book defines `toc` entries and the visitor switches to the `Contents` tab and selects a section
- **THEN** the `Contents` list highlights the currently active section, selecting an entry jumps instantaneously to that section's page, and books without `toc` omit the `Contents` tab cleanly
