# Lattice

Lattice is a desktop-first, local connected-note workspace. Its V1 combines a familiar file and page system with notebook and canvas surfaces, deep links, automatic references, page thumbnails, freehand drawing, lasso regions, templates, and imported source material.

## Current behavior

- Notes, pages, and binary attachments save automatically to IndexedDB on the current device.
- Back and Forward restore the note, page, selection, zoom, pan, and scroll journey.
- Breadcrumbs show the workspace, folder, note, and page location.
- Links are blue and every link contributes an automatic incoming reference.
- Lasso mode turns any selected text, drawing, image, PDF passage, or page region into a deep link.
- Notebook mode includes a page-thumbnail navigator.
- Canvas mode is virtually unbounded, with mouse/spacebar panning, pointer-centered zoom, and fit-to-content.
- PNG/JPEG files can be placed on a page or used as its visual template.
- PDFs render locally with page controls and linkable passage regions.
- Rich text formatting, vector drawing, brush controls, object transforms, fonts, line spacing, and page templates are available.
- Folder and page lifecycle tools include create, move, rename, reorder, duplicate, Trash, restore, and permanent delete.
- Portable `.lattice` files provide self-contained workspace backup and transfer.
- Undo and redo cover editing, creation, deletion, and transform gestures.

Lattice is local-first and has no AI or paid-service dependency. Browser storage quotas still depend on the device and browser, so `.lattice` exports are recommended for backups.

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
