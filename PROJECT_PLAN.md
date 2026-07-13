# Lattice V1 project plan

## Product direction

Lattice is a desktop-first, local note workspace inspired by the strongest parts of Zettelkasten. Notes may be explored page by page or on a canvas. Text, drawings, page regions, images, PDFs, pages, notes, and folders are intended to become stable link destinations. Back and Forward preserve the user's journey; automatic references reveal the surrounding network.

AI is explicitly out of scope. The application should remain usable without paid services or an internet connection.

## V1 scope

- [x] Desktop workspace with a first-class folder/note/external-file explorer, search, path breadcrumbs, Back/Forward, and local save state
- [x] Notebook mode with a page-thumbnail viewer and page creation
- [x] Canvas mode using the same note material, chosen permanently when a note is created
- [x] Editable and movable text blocks
- [x] Basic mouse drawing with color and brush-size controls
- [x] Lasso-selected, content-native deep links for text, strokes, shapes, images, and PDFs
- [x] Blue link language, automatic references, and linked-content navigation
- [x] Built-in blank, ruled, grid, and dotted templates
- [x] PNG/JPEG placement and use as a page template
- [x] PDF placement as linked source material
- [x] Per-note font and line-spacing controls
- [x] Durable device-local persistence with stable object identity and separate attachment blobs
- [x] Complete undo/redo history for editing operations
- [x] Rich inline text selection and formatting
- [x] Move, resize, rotate, nudge, link, and recycle controls for page objects
- [x] Folder creation, moving, renaming, and deletion
- [x] Desktop-style explorer interactions: expand/collapse, selection, inline rename, nested creation, standalone file import, drag-and-drop moves, and subtree Trash/restore
- [x] Stable direct links to both folders and first-class external files
- [x] Page reordering, duplication, and recycle-bin recovery
- [x] Portable `.lattice` workspace import/export
- [x] Automated model, storage, interaction, render, and accessibility test coverage

## Current implementation status

The V1 workspace is implemented and now opens on a dashboard-first home surface. It contains realistic seed notes so navigation, exact backlinks, page thumbnails, permanent notebook/canvas surfaces, rich text, vector drawing, freeform lasso links, transforms, templates, PDF rendering, and imports can be exercised immediately. Each new note asks for its title, folder, first-page style, and permanent Notebook or Canvas surface. The dashboard replaces passive totals with common destinations and recent work. The file explorer shows folders, notes, and imported external files as first-class records backed by separate IndexedDB blobs. The active file path lives in a dedicated bottom rail alongside separate rounded Back and Forward controls.

Product-polish fixes now in place include normal left-to-right typing without content-editable caret reversal, workspace menu actions that close the menu, working Help and Settings controls, honest noninteractive current-location crumbs, and panel actions that reopen the panel they target.

The file system now follows familiar desktop conventions. Folder disclosure controls open and close subtrees; single-click selects; double-click or Enter opens; F2 renames inline; Delete moves items to Trash; files, notes, and folders can be dragged into folders; and imported files may live independently of a note. Code-native folder, note, image, and document icons keep the tree legible. Folder subtrees and standalone files restore with their stable identities and repair their direct links.

The file system also has its own Finder-style workspace rather than relying on the note sidebar as its main domain. Dashboard, workspace-menu, folder-gateway, and deep-link entry points open a dedicated surface with locations, breadcrumbs, current-folder search, recents/all-notes/all-files scopes, grid/list views, sorting, import, new-folder, rename, move, link, and Trash actions. The sidebar remains a compact quick-navigation aid for note work; the dedicated surface is the place for deliberate file organization. Controls without a working behavior were removed from this surface instead of being left as decorative affordances.

Links use stable object references and can target notes, pages, folders, text spans, drawing strokes, shapes, images, PDFs, and legacy page regions. The lasso is a temporary selection gesture: enclosed words become inline blue anchors, enclosed strokes become blue clickable paths, and shapes or imported objects use their own visible bounds as targets. Linked content follows its saved destination on a single pointer action, including from inside editable text. No lasso outline is persisted for new links; legacy rectangular and polygon regions remain readable for existing workspaces. Navigation history restores the note, page, selected object, canvas viewport, notebook zoom, and scroll position. Broken destinations remain visible and can be repaired or restored from the recycle bin.

## Next work

V1 implementation and verification are complete. The production build, static type analysis, lint rules, model/storage tests, rendered-product checks, accessibility audit, and browser interaction acceptance pass. The latest browser acceptance covers opening the dedicated surface, navigating into a folder, toggling list view, and confirming the file path.

The next iteration can concentrate on deliberately deferred concepts: collaboration, graph analysis, spaced repetition, presentation pathways, touch input, and optional advanced link visualizations. These remain outside the V1 boundary. Further explorer parity can add multi-selection, copy/paste and duplication, sortable detail views, and an optional user-chosen on-disk directory adapter where the browser supports the File System Access API. The current explorer remains local-first and portable across supported browsers.

AI assistance remains explicitly out of scope.
