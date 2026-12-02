# Spec Delta

## ADDED Requirements

### Requirement: Auto-generated static SVG showcase book with embedded APNG

The repository SHALL include a reproducible generator script producing a 4-page static SVG _The Daily Prophet_ showcase book (`daily-prophet`) under `public/books/daily-prophet/` from committed source keyframes (`scripts/assets/daily-prophet/*.png`) and registered in `src/books/catalog.ts`, featuring embedded animated PNG (`APNG`) cartoon moving photographs across its pages, servable statically with zero runtime dependencies.

#### Scenario: Showcase book appears in catalog and renders generated SVG pages

- **WHEN** the library and reader load the showcase book from `src/books/catalog.ts`
- **THEN** all 4 generated SVG pages (including their embedded APNG moving photographs) load cleanly with zero 404s and can be regenerated deterministically by the generator script
