# Dropp

A lightweight, functional browser e-book reader built with vanilla TypeScript and zero frameworks, featuring realistic 3D page-curl animation powered by native CSS scroll-snap and Chrome HTML-in-Canvas WebGL2.

## Overview

- **Vanilla TypeScript, no frameworks**: Built directly on standard browser APIs, CSS, and WebGL2 with zero runtime dependencies.
- **Lightweight functional reader**: Browse a wooden bookshelf library, turn pages smoothly across `Slide`, `Stack`, and 3D `Curl` modes (including landscape double-page spreads), navigate native inline SVG links, zoom/pan cleanly, toggle opt-in motion lighting, and configure persisted reader settings (see [`openspec/`](openspec/) for planned and active features).
- **Spec-driven & vibe-coded**: All behavior is authored and tracked through [OpenSpec](openspec/) specifications with a minimal CI setup (`oxlint`, `oxfmt`, `vitest`, TypeScript + Vite build, and automated GitHub Pages deployment).

## Browser Requirements

- **Chrome 157+** (ships HTML-in-Canvas enabled by default; no flags required).

## Local Setup

Requires **Node.js 26 LTS** (see [`.nvmrc`](.nvmrc)):

```sh
nvm use
npm install
npm run dev
```

Available scripts:

- `npm run dev` — start the Vite dev server
- `npm run build` — type-check (`tsc`) and build production assets to `dist/`
- `npm test` — run unit tests (`vitest`)
- `npm run lint` — run `oxlint`
- `npm run format` / `npm run format:check` — format or check formatting with `oxfmt`
- `npm run generate:showcase` — regenerate _The Daily Prophet_ static SVG pages from source keyframes

## Repository Structure

```text
├── .github/workflows/
│   ├── ci.yml                # CI checks (lint, format, test, build)
│   └── deploy.yml            # GitHub Pages build & deployment
├── index.html                # Wooden bookshelf library landing page
├── reader.html               # E-book reader scroller & drawable WebGL canvas
├── settings.html             # Reader preferences & feature-availability page
├── public/books/
│   ├── malaga/               # Static vector book pages (page_1.svg .. page_18.svg)
│   └── daily-prophet/        # Generated showcase broadsheet with embedded APNGs (page_1.svg .. page_4.svg)
├── scripts/                  # Zero-dependency PNG/APNG helpers & generate-showcase.ts
├── src/
│   ├── books/catalog.ts      # Static book catalog manifest & lookup
│   ├── library.ts            # Library shelf entry point
│   ├── library.css           # Library shelf styling
│   ├── settings.ts           # Settings page entry point & feature checks
│   ├── settings.css          # Settings page styling
│   ├── settingsStore.ts      # Persisted reader preferences (localStorage)
│   ├── main.ts               # Reader entry point
│   ├── style.css             # Reader layout, scroll-snap, view(inline) timelines, modes
│   ├── pageIndicator.ts      # External bottom page indicator & auto-fade
│   ├── svgLoader.ts          # Base-aware inline SVG loader & ID/style scoping
│   ├── gl/                   # WebGL2 renderer, HTML-in-Canvas texture/geometry sync, curl math, spreads, zoom/pan, motion lighting, animated page refresh
│   └── shaders/              # GLSL ES 3.00 curl vertex & fragment shaders
└── openspec/
    ├── specs/                # Synced capability specifications
    └── changes/              # Proposed and archived OpenSpec changes
```

## Specifications

All behavior is specified under [`openspec/`](openspec/):

- [`openspec/specs/`](openspec/specs/) — synced capability specs:
  - [`book-library`](openspec/specs/book-library/spec.md)
  - [`book-scroller`](openspec/specs/book-scroller/spec.md)
  - [`cone-page-curl`](openspec/specs/cone-page-curl/spec.md)
  - [`css-scroll-state`](openspec/specs/css-scroll-state/spec.md)
  - [`motion-lighting`](openspec/specs/motion-lighting/spec.md)
  - [`project-tooling`](openspec/specs/project-tooling/spec.md)
  - [`public-demo-deployment`](openspec/specs/public-demo-deployment/spec.md)
  - [`reader-settings`](openspec/specs/reader-settings/spec.md)
  - [`webgl-html-in-canvas`](openspec/specs/webgl-html-in-canvas/spec.md)
