# Spec Delta

## MODIFIED Requirements

### Requirement: Static repo-hosted SVG book catalog

`src/books/catalog.ts` SHALL define a typed catalog of repo-hosted SVG books (`id`, `title`, `subtitle?`, `pageCount`, `aspectRatio`, `basePath`, `coverPath`, `toc?`), starting with the Málaga brochure (`malaga`, 18 pages, `2115 / 2990`, `books/malaga`), plus a pure lookup helper (`resolveBook(id)`). Adding another book SHALL require only placing SVG pages under `public/books/<id>/` and adding an entry in `src/books/catalog.ts`.

#### Scenario: Catalog resolves known book and builds base-aware page paths

- **WHEN** `resolveBook("malaga")` is called
- **THEN** it returns the Málaga manifest with `pageCount: 18`, `aspectRatio: "2115 / 2990"`, and relative page paths `books/malaga/page_1.svg`..`books/malaga/page_18.svg`

#### Scenario: Catalog books with TOC metadata provide valid 1-based section entries

- **WHEN** a catalog book defines optional `toc` entries (`{ title, page }`)
- **THEN** every entry's `page` is an integer within `1..book.pageCount` and `title` is non-empty
