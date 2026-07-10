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
- [x] Device-local persistence for the prototype
- [ ] Durable object identity and attachment storage beyond browser limits
- [ ] Complete undo/redo history for editing operations
- [ ] Rich inline text selection and formatting
- [ ] Resize and rotate handles for every object type
- [ ] Folder creation, moving, renaming, and deletion
- [ ] Page reordering, duplication, and recycle-bin recovery
- [ ] Portable workspace import/export
- [ ] Automated interaction and accessibility test coverage

## Current implementation status

The first interactive workspace is implemented. It contains realistic seed notes so navigation, references, page thumbnails, notebook/canvas switching, text editing, drawing, lasso links, templates, and imports can be exercised immediately. Content is automatically saved to the current browser on the current computer.

## Next work

1. Validate the production build and correct compilation or runtime failures.
2. Exercise the key navigation, creation, editing, drawing, linking, and import paths.
3. Replace prototype browser storage with a portable local workspace format and attachment store.
4. Add rich text selection, object resizing/rotation, and fuller file operations.

The production build, static type analysis, lint rules, and initial product-level render tests now pass. Automated browser interaction coverage remains part of the next verification expansion.

Advanced concepts such as collaboration, graph analysis, AI assistance, spaced repetition, and presentation pathways remain intentionally back-burnered.
