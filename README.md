# Lattice

Lattice is a desktop-first, local workspace for connected notes and canvases. Its V1 combines a familiar file and page system with notebook and canvas surfaces, deep links, automatic references, page thumbnails, freehand drawing, lasso-selected content, templates, and imported source material.

## Current behavior

- The app opens to a dashboard with recent notes and canvases, imported material, templates, quick access, and folder-system access.
- Notebook or Canvas is chosen when an item is created and remains fixed for that item.
- The active file path is shown in a centered top capsule with a dedicated Back/Forward pill immediately to its left.
- Notes, canvases, pages, and binary attachments save automatically to IndexedDB on the current device.
- Back and Forward restore the item, page, selection, zoom, pan, and scroll journey.
- Breadcrumbs show the workspace and folder location followed by the primary saved link chain that leads to the active item and page. The path is derived from durable connections regardless of how the item was opened; a count-bearing control exposes long paths, alternate routes, grouped parallel links, and explicitly marked cycle revisits in a bounded scrollable popover.
- Links are blue and every link contributes an automatic incoming reference.
- Lasso mode temporarily surrounds text, drawings, shapes, images, or PDFs, then makes the enclosed material itself the deep-link target; the lasso outline disappears.
- Linked text is blue, linked drawing strokes are clickable along their painted path, and linked shapes, images, and PDFs use their own bounds with a compact link cue.
- Notebook mode includes a page-thumbnail navigator.
- Canvas mode is virtually unbounded, with mouse/spacebar panning, pointer-centered zoom, and fit-to-content.
- PNG/JPEG files can be placed on a page or used as its visual template.
- PDFs render locally with page controls and linkable passage regions.
- Rich text formatting, vector drawing, brush controls, object transforms, fonts, line spacing, and page templates are available.
- The local file explorer behaves like a desktop tree: expand/collapse, select, open, inline rename, nested folder creation, standalone multi-file import, drag-and-drop moves, Trash/restore, and code-native file/folder icons.
- Files and folders have stable direct-link identities. Moving or renaming them preserves links; Trash marks links broken until the same item is restored.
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
