# Lattice V1 project plan

## Product direction

Lattice is a desktop-first, local note workspace inspired by the strongest parts of Zettelkasten. Notes may be explored page by page or on a canvas. Text, drawings, page regions, images, PDFs, pages, notes, and folders are intended to become stable link destinations. Back and Forward preserve the user's journey; automatic references reveal the surrounding network.

AI is explicitly out of scope. The application should remain usable without paid services or an internet connection.

## V1 scope

- [x] Desktop workspace with file explorer, search, path breadcrumbs, Back/Forward, and local save state
- [x] Notebook mode with a page-thumbnail viewer and page creation
- [x] Canvas mode using the same note material
- [x] Editable and movable text blocks
- [x] Basic mouse drawing with color and brush-size controls
- [x] Lasso-created deep-link regions
- [x] Blue link language, automatic references, and linked-region navigation
- [x] Built-in blank, ruled, grid, and dotted templates
- [x] PNG/JPEG placement and use as a page template
- [x] PDF placement as linked source material
- [x] Per-note font and line-spacing controls
- [x] Durable device-local persistence with stable object identity and separate attachment blobs
- [x] Complete undo/redo history for editing operations
- [x] Rich inline text selection and formatting
- [x] Move, resize, rotate, nudge, link, and recycle controls for page objects
- [x] Folder creation, moving, renaming, and deletion
- [x] Page reordering, duplication, and recycle-bin recovery
- [x] Portable `.lattice` workspace import/export
- [x] Automated model, storage, interaction, render, and accessibility test coverage

## Current implementation status

The V1 workspace is implemented. It contains realistic seed notes so navigation, exact backlinks, page thumbnails, notebook/canvas switching, rich text, vector drawing, lasso links, transforms, templates, PDF rendering, and imports can be exercised immediately. IndexedDB stores workspace structure and attachment blobs separately, migrates the legacy localStorage format once, and reports save failures without hiding them.

Links use stable object references and can target notes, pages, folders, text spans, shapes, images, PDFs, and lasso/PDF regions. Navigation history restores the note, page, selected object, canvas viewport, notebook zoom, and scroll position. Broken destinations remain visible and can be repaired or restored from the recycle bin.

## Next work

V1 implementation and verification are complete. The production build, static type analysis, lint rules, model/storage tests, rendered-product checks, accessibility audit, and browser interaction acceptance pass.

The next iteration can concentrate on polish and deliberately deferred concepts: collaboration, graph analysis, spaced repetition, presentation pathways, touch input, and optional advanced link visualizations. These remain outside the V1 boundary.

AI assistance remains explicitly out of scope.
