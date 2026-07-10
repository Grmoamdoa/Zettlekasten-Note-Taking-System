# Lattice

Lattice is a desktop-first, local connected-note workspace. Its V1 combines a familiar file and page system with notebook and canvas surfaces, deep links, automatic references, page thumbnails, freehand drawing, lasso regions, templates, and imported source material.

## Current behavior

- Notes and pages are editable and saved automatically in the current browser.
- Back and Forward preserve the active note/page journey.
- Breadcrumbs show the workspace, folder, note, and page location.
- Links are blue and every link contributes an automatic incoming reference.
- Lasso mode turns a selected page region into a deep link.
- Notebook mode includes a page-thumbnail navigator.
- Canvas mode makes the same page objects spatial and movable.
- PNG/JPEG files can be placed on a page or used as its visual template.
- PDFs can be placed as source-material cards.
- Drawing, brush color, brush size, fonts, line spacing, and page templates are available.

The prototype intentionally uses device-local browser storage. Imports are capped at 1.5 MB until the portable workspace and attachment store are implemented.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

The development workspace opens at `http://localhost:3000`.

## Verification

```bash
npm run lint
npx tsc --noEmit
npm test
```

See `PROJECT_PLAN.md` for the current V1 boundary and next work.
