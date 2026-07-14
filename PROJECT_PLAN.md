# Lattice V1 project plan

## Current work: Safari-safe precise text links

- [x] Reproduce the Characters → Xandala failure through the live Safari UI
- [x] Preserve the last non-empty text range when Safari collapses the live selection
- [x] Preserve intentional whole-block linking when no text range was selected
- [x] Label destination dialogs distinctly for text ranges, lasso selections, and objects
- [ ] Remove the reproduced incorrect Characters object link and create the precise Xandala link
- [x] Complete verification and publish the correction

Computer Use reproduced the issue on 2026-07-13: choosing Xandala from a dialog that appeared to represent selected text created an object-level link cue on the entire Characters text block while leaving the visible word plain. The implementation now keeps a dedicated last non-empty text range independent of the formatting caret, while retaining the intentional whole-block shortcut when no text range was selected.

The production build, server-render checks, the Safari-collapse regression, the surrounding link and formatting tests, TypeScript, and ESLint pass. The wider UI suite still contains the previously recorded Focus Preview scroll-reset timing failure plus occasional unrelated timing failures that pass when rerun in isolation.

## Current work: whole-word lasso selection

- [x] Promote any lasso-touched character to its complete whitespace-delimited word
- [x] Preserve attached punctuation and join adjacent selected words into one link span
- [x] Retain durable start/end metadata so the blue tap target can be reconstructed
- [x] Verify the whole-word behavior in tests and the live app, then publish it

Completed on 2026-07-13. Lasso text hits now expand from individual character geometry to complete whitespace-delimited words before contiguous link spans are created. Attached punctuation stays with the word, and neighboring touched words combine into a single blue tap target.

## Current work: durable precise-text tap targets

- [x] Persist exact block/start/end geometry with every new lassoed text connection
- [x] Reconstruct a missing inline anchor from its saved text-range connection during rendering
- [x] Verify in the live app that new lassoed text is blue and exposes pointer interaction
- [x] Complete full verification and publish the durable format

Completed on 2026-07-13. New text connections persist the originating block and exact start/end offsets, allowing the renderer to restore the inline anchor if authored HTML ever loses it. Live verification confirmed the link treatment is blue with pointer interaction. Legacy connections created without range metadata cannot infer their former selection and must be recreated once.

Verification passed the production build, both server-render checks, all 32 focused text-link and workspace-model tests, TypeScript, and ESLint. The broader suite's unrelated Focus Preview scroll-reset assertion remains timing-sensitive: it passed once in isolation but failed in subsequent whole-file runs. Stabilizing that pre-existing UI test remains a separate follow-up; it does not exercise text selection or link rendering.

## Current work: immediate inline-link rendering

- [x] Repaint externally created rich-text links even when the text editor retained focus
- [x] Preserve authored text and layout-only wrap exclusions during the repaint
- [x] Verify that a newly linked span immediately receives the blue inline-link treatment
- [x] Complete full verification and publish the correction

Completed on 2026-07-13. Rich text now compares incoming model HTML with a clone of the editor's authored HTML after removing temporary wrap exclusions. Normal typing remains a no-op because the authored DOM already matches the model, while an externally created lasso or inline link repaints immediately even if the contenteditable still owns focus. The new anchor therefore receives the existing blue inline-link style without requiring navigation, blur, or a reload.

The focused-editor regression keeps the editor focused while applying an external inline anchor and verifies that the linked span appears without changing its surrounding sentence. Verification passed the production build, both server-render checks, all 82 Vitest tests across 9 files, TypeScript, and ESLint.

## Current work: character-precise lasso links

- [x] Resolve a lasso over text to the exact rendered character spans it intersects
- [x] Keep spaces between selected words while leaving unselected lines and characters outside the link
- [x] Preserve whole-object lasso behavior for shapes, drawings, images, and PDFs
- [x] Verify native highlighted-text linking and drawn text linking, then publish the correction

Completed on 2026-07-13. A lasso over text now measures each rendered character against the drawn polygon and creates inline text-span sources only for the intersecting characters. Whitespace between hit words is retained so a lasso around one visual line produces one readable inline link, while whitespace at the selection edges and all untouched lines remain ordinary text. Visually separate hits remain separate spans. Existing inline links are skipped rather than nested.

The whole-object rule remains in place for shapes, drawing strokes, images, and PDFs. Native highlighted-text linking also prevents focus transfer on pointer-down and restores its saved range for keyboard activation. Verification passed the production build, both server-render checks, all 81 Vitest tests across 9 files, TypeScript, and ESLint.

## Current work: character-precise inline links

- [x] Preserve an exact non-empty text selection when focus moves to the link control
- [x] Allow a selection as small as one character to become an inline link without linking its surrounding text block
- [x] Reject selections that cross text-block boundaries and avoid persisting layout-only wrap elements
- [x] Add targeted interaction coverage and complete type, lint, test, and production-build verification

Completed on 2026-07-13. The link action now restores a saved inline range when the formatting toolbar receives focus, validates that both endpoints remain inside the same active text editor, and revalidates the editor before applying the link. Mouse, keyboard, and Command/Ctrl-K entry points therefore share the same character-precise behavior. Inline-link persistence now sanitizes authored HTML and removes temporary text-wrap exclusions before saving.

The interaction regression selects only the first “T” in a longer paragraph, deliberately clears the live browser selection, activates the toolbar link control from the keyboard, and verifies that only that one character becomes an anchor while the complete paragraph text remains unchanged. Verification passed the production build, both server-render checks, all 79 Vitest tests across 9 files, TypeScript, and ESLint. One unrelated Focus Preview scroll-reset assertion was transient on the first combined run; it passed both an immediate isolated rerun and the complete 79-test rerun.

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
- [x] Independently persisted per-text-box typography and rich-text formatting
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

Product-polish fixes now in place include normal left-to-right typing without content-editable caret reversal, workspace menu actions that close the menu, outside-click dismissal for the open workspace menu, working Help and Settings controls, honest noninteractive current-location crumbs, and panel actions that reopen the panel they target.

New Notes and Imported Material are now durable system folders added to existing workspaces without replacing stable identities. New-note creation defaults to New Notes unless the creator chooses another folder, while note and explorer imports are filed in Imported Material. Both destinations are direct dashboard buttons, and system folders are protected from destructive folder operations.

Notebook imports now make the PDF/PNG choice explicit: use the file as a full-page writable template or place it as a normal movable, resizable, rotatable, linkable object. Applying a template replaces the existing page surface and clears authored blocks, strokes, regions, and attachments from each page it overtakes. Custom templates persist in a newest-first dashboard catalog. PNG templates fill the notebook page as a skin; multi-page PDF templates render behind editable content, map their document pages across consecutive notebook pages, and expose direct Previous/Next notebook controls. Standalone PDF objects use a clean frame-filling preview, while PDF file/object links open a full named in-app viewer with document page navigation.

The file system now follows familiar desktop conventions. Folder disclosure controls open and close subtrees; single-click selects; double-click or Enter opens; F2 renames inline; Delete moves items to Trash; files, notes, and folders can be dragged into folders; and imported files may live independently of a note. Code-native folder, note, image, and document icons keep the tree legible. Folder subtrees and standalone files restore with their stable identities and repair their direct links.

The file system also has its own Finder-style workspace rather than relying on the note sidebar as its main domain. Dashboard, workspace-menu, folder-gateway, and deep-link entry points open a dedicated surface with locations, breadcrumbs, current-folder search, recents/all-notes/all-files scopes, grid/list views, sorting, import, new-folder, rename, move, link, and Trash actions. Its large Back control restores the exact launching dashboard or note/page, with Forward preserving the return path. The dashboard Your Notes and Imported Material headings are both direct folder targets, and imported-source rows show their original filenames. The sidebar remains a compact quick-navigation aid for note work; it now uses stable label/count/action columns and one overflow menu per row so nested names and management controls do not collide. The dedicated surface remains the place for deliberate file organization.

Links use stable object references and can target notes, pages, folders, text spans, drawing strokes, shapes, images, PDFs, and legacy page regions. The lasso is a temporary pixel-intersection gesture: over text it resolves the exact rendered character spans inside the polygon, while touching a drawing stroke, shape, or imported object promotes that complete non-text object into the blue link language. Legacy clipped-stroke links remain readable. Linked content follows its saved destination on a single pointer action, including from inside editable text. No lasso outline is persisted for new links; legacy rectangular and polygon regions remain readable for existing workspaces. Sidebar folder headers are direct buttons into the dedicated directory, and folder/file-system visits share the same Back/Forward journey as note visits. Note history restores the page, selected object, canvas viewport, notebook zoom, and scroll position. Broken destinations remain visible and can be repaired or restored from the recycle bin.

## Next work

### Trackpad zoom, pan, and expandable Focus Preview

- [x] Make Focus Preview expand into a substantially larger reading surface without losing its destination context
- [x] Let users continuously resize Focus Preview from a visible drag grip while keeping it inside the viewport
- [x] Add Focus Preview zoom-out, reset, and zoom-in controls
- [x] Support trackpad pinch zoom and two-finger panning inside Focus Preview
- [x] Give whole-page Focus Previews native vertical scrolling so every part of the page remains reachable at compact, expanded, and custom sizes
- [x] Preserve subject framing while allowing expanded model-rendered page and object previews to use the larger viewport
- [x] Add pointer-centered trackpad pinch zoom to Notebook mode while retaining native two-finger scrolling for panning
- [x] Preserve the existing Canvas trackpad zoom/pan behavior and its button controls
- [x] Add button and trackpad zoom plus two-axis scrolling to the full in-app PDF viewer
- [x] Open standalone bitmap files in an in-app viewer with the same button and trackpad zoom model
- [x] Add Focus Preview, Notebook, PDF, and standalone-image gesture regressions
- [x] Complete the final full test, type, lint, production-build, and live browser verification pass

Focus Preview now has a responsive internal viewport rather than a fixed 360px-only presentation. It can expand to a large centered surface, and its overlay controls zoom out, reset, or zoom in. Trackpad pinch gestures zoom around the pointer; ordinary two-finger movement uses native scrolling in both axes. Whole-page previews publish their complete scaled page extent to that scroll container, keeping the bottom of the page reachable at compact, expanded, and custom sizes. Model-rendered page/object previews measure their available viewport, so expanding the preview reveals materially more content instead of leaving the original small rendering stranded in a larger card.

Notebook mode retains its existing native scroll container for two-finger panning and now intercepts only pinch-style `ctrl`/`meta` wheel gestures for pointer-centered zoom. Canvas mode keeps its established pointer-centered pinch zoom and wheel panning. Full PDF viewing adds a fixed zoom control cluster while its document area remains independently scrollable in both axes, and standalone bitmap files now open in a matching local in-app viewer instead of relying on a browser tab. Placed images continue to open on their owning notebook page and therefore inherit the notebook viewport behavior and file-connection context.

Verification completed on 2026-07-13. `npm test` completed the production build, both server-render checks, and all 78 Vitest tests across 9 files. TypeScript and ESLint completed cleanly. Focused interaction coverage exercises expanded and drag-resized Focus Preview sizing, button zoom/reset, trackpad-style zoom and native scrolling, pointer-centered Notebook zoom, full PDF zoom, and the standalone image viewer. Live in-app browser verification opened a pinned model-rendered preview and confirmed `overflow-y: auto` with real page-height scroll ranges: the compact preview scrolled end to end from 0 to 240px, and the expanded preview reached its 742px maximum. The page render and its invisible extent share the same top-left origin, avoiding blank or doubled scroll travel. The earlier pass also expanded the compact card to a 920px-wide surface, confirmed live model reframing, exercised the 120% zoom control and two-axis gesture panning, and drag-resized a fresh compact preview from 360×370.5 to 520×450.5 while its anchored right/bottom edges remained fixed. Exact pinch-modifier delivery remains covered by the automated wheel regressions because the browser automation scroll primitive does not expose the modifier as a DOM `ctrlKey` event.

### Character-precise text and whole-object non-text lasso links, visual previews, and file connections

- [x] Resolve lassoed text to inline character spans and promote whole shapes, imported objects, or drawing strokes when their rendered pixels intersect a link lasso
- [x] Keep legacy clipped-stroke links readable while making every newly lassoed drawing a whole-stroke blue link
- [x] Reveal the hidden Workspace Sheet only after a deliberate pause in a narrow edge strip, while preserving its enabled state across navigation
- [x] Remove the oversized Workspace Sheet tree spacer and let the sheet use the available vertical space
- [x] Open Workspace Sheet files at their selected location in the dedicated file explorer
- [x] Replace prose-only Focus Preview fallbacks with visual page, object, folder, or file previews
- [x] Remove link actions from folders in both explorer presentations
- [x] Show each file's outgoing linkages directly in that file's overflow-menu Connections section
- [x] Add proximity, visual-preview, explorer-selection, folder-action, and file-connection regressions
- [x] Complete full tests, type checking, lint, production build, and live browser verification

This increment superseded the earlier pixel-clipped drawing-link direction. A lasso remains a pixel-intersection gesture. Shapes, drawings, images, and PDFs use complete-object links, while the later character-precise correction makes text the deliberate exception: only the rendered character spans inside the polygon become inline links. Existing saved links that contain a stroke polygon remain backward compatible and continue to render as clipped legacy links.

The notebook Workspace Sheet now behaves like the other proximity-sensitive chrome without reacting to ordinary movement through the left side of the notebook. Once enabled, it reveals only after the cursor remains for 280ms inside the outermost 24px edge strip, stays available while the cursor moves into or immediately beside it, and recedes again on departure. Its enabled preference survives a trip into the file system and back to a note, while transient proximity visibility is reset so the sheet does not appear unexpectedly. Keyboard focus and coarse-pointer access remain available. Its former 150px tree spacer and large bottom exclusion were removed. Selecting a standalone file in the sheet opens its containing explorer location with that file selected.

Focus Preview now always includes a visual surface. PDFs and bitmap images retain their native previews; notes, pages, text, shapes, drawings, and attachments use a model-rendered page/object view; folders and otherwise unsupported files receive visual collection/file previews instead of a prose excerpt. Whole-page previews now fill the preview width at a readable cover scale and show the top of the page instead of shrinking the complete portrait page into the middle of the panel. Object-focused previews retain their subject framing.

File-origin connections remain created through the existing link button. The chosen destination is saved with that file as its source and appears directly in the file's own overflow menu under Connections, with open/repair and remove controls; the separate file-connections dialog has been removed. Opening the file now preserves an explicit file context instead of silently falling back to the surrounding page: standalone PDFs expose the same Connections menu in the viewer header, while imported images that open on a notebook page switch the inspector to that file's incoming and outgoing links. Notebook files use a separate direct-note scope: links created from a notebook card appear in its explorer and Workspace Sheet menus and under **Links from this note** when opened, while **Links on this page** remains limited to the current page and its objects. Folder link buttons remain absent from the Workspace Sheet and dedicated file explorer because folders are navigation containers rather than link sources in this workflow.

Verification completed on 2026-07-13. ESLint and TypeScript completed cleanly. The production build, both server-render checks, and all 74 Vitest tests across 7 files passed. The regressions cover the delayed 24px reveal zone, preference preservation across file-system navigation, readable whole-page Focus Preview scale, file-source connections appearing in the correct explorer menu, those connections remaining visible from an opened PDF's menu, imported-image file context replacing page context in the notebook Connections inspector, and direct notebook-file links remaining distinct from links authored on individual pages. Live in-app browser verification confirmed that movement at 40px does not reveal the sheet, a deliberate pause at 16px does, and the sheet hides again after departure. The sheet still spans from 20px below the top to 20px above the bottom without the previous tree gap. The folder action menu contains create, rename, move, and delete controls without a link action.

### Full PDF viewer margin correction

- [x] Inspect the live full-document viewer and identify the source of the oversized gray margins
- [x] Change only the full viewer to fit pages to its available width, align them to the top, and scroll vertically
- [x] Preserve placed-object, notebook-template, and Focus Preview PDF presentation behavior
- [x] Complete targeted tests, production build, and live browser verification

The full PDF viewer previously centered each PDF canvas without allowing it to grow beyond the fixed raster size produced by the renderer. Pages could therefore occupy only a small area of the modal, surrounded by large gray bands. Full-view pages now use the viewer width, start at the top of the reading area, and remain vertically scrollable. Other PDF presentation modes retain their existing sizing rules.

Verification completed on 2026-07-13. The production build, both server-render checks, all 69 Vitest tests across 7 files, TypeScript, and ESLint passed. Live Computer Use verification reopened the same saved three-page PDF in Safari and confirmed that page 3 now begins at the top of the reading area, fills the viewer width with only the intended 12px inset, scrolls vertically, and leaves the fixed page controls visible. No further work remains for this correction.

### Stable links to an imported PDF page

- [x] Confirm whether notebook notes already support stable page-specific link destinations
- [x] Trace standalone and placed-PDF links through the destination picker, persisted link model, Focus Preview, and full PDF viewer
- [x] Choose a backward-compatible representation for an exact 1-based PDF page
- [x] Add an optional PDF page locator to persisted link targets and inline-link metadata
- [x] Add a page chooser after selecting a PDF destination, while preserving whole-document links
- [x] Open and preview PDF links at their saved page instead of page 1 or the PDF object's mutable current page
- [x] Show the saved page in connection labels and retain file/object-level backlink grouping
- [x] Add standalone-file, placed-object, legacy-link, Focus Preview, persistence, and note-page regression coverage
- [x] Complete focused tests, full tests, type checking, lint, production build, and live browser verification

Notebook notes already support exact page destinations. The destination picker enumerates every note page using stable note and page IDs, and link activation restores that page through the existing navigation history. An imported PDF used as a notebook template also gains this behavior indirectly because each source PDF page is mapped to its own Lattice notebook page.

The remaining gap is an imported PDF kept as a standalone file or placed as a movable PDF object. Those targets currently identify only the file or object: standalone files open on page 1, while placed objects open on whichever page their shared preview most recently displayed. A link therefore cannot preserve a citation such as page 37 independently of later browsing.

The selected design is to add an optional 1-based `pdfPage` locator to the existing stable target reference. Choosing a PDF in the link dialog should open a compact second step with a page number/pager and two explicit outcomes: link to the whole document or link to the displayed page. Page-specific links should be labeled with the filename and page, open the full viewer at that saved page, and render that same page in Focus Preview. Existing links without the locator retain their current fallback behavior, so this additive field does not require rewriting old workspaces. First-class file identity remains the preferred PDF destination because it survives folder moves and renames; placed-object destinations remain supported when the intended target is that particular notebook object.

Implementation and verification completed on 2026-07-13. PDF files and placed PDF objects now enter a dedicated destination step with a preview pager, direct page-number input, Back control, and explicit whole-document or exact-page actions. Exact citations persist an additive `pdfPage` locator, survive portable/local storage and destination renames, retain file/object-level backlink identity, open the full viewer at the saved page, and render that page in Focus Preview. Whole-document and legacy links retain their prior page-one or placed-object fallback behavior. Inline rich-text anchors also preserve the locator for fallback resolution.

The focused PDF/model/storage suites passed 30/30 tests. TypeScript and ESLint completed cleanly. The final `npm test` run passed its production build, both server-render checks, and all 69 Vitest tests across 7 files. Live in-app browser verification confirmed the destination dialog renders at 440×487.5 within a 1280×720 viewport, remains keyboard-addressable, closes cleanly, and reports no browser warnings or errors. The live workspace had no imported PDF, so exact-page interaction is covered by the functional three-page PDF regression rather than claimed as a live file mutation. No further work remains for this increment.

A later extension may generalize the scalar page locator into PDF text or rectangular citations, but that extra annotation model remains outside the present request.

### Per-text-box typography and rich-text persistence

- [x] Store optional font-family, font-size, and line-height overrides on each text box
- [x] Keep existing note typography as a backward-compatible default for untouched and legacy boxes
- [x] Make every typography control operate only when a text box is selected
- [x] Keep inline emphasis, underline, highlight, and color saved inside the owning text box's rich-text HTML
- [x] Preserve box-specific typography through page copying, legacy migration, and IndexedDB saves
- [x] Add cross-page independence, custom-layout-copy, migration, and storage regressions
- [x] Complete focused tests, type checking, lint, and production-build verification

Typography is now explicitly scoped to the selected text box rather than silently changing note-wide defaults. Font family, font size, and line spacing are stored on the box; bold, italic, underline, highlight, and color remain saved as rich-text markup inside that same box. Selecting a box shows its own settings, and changing them leaves boxes on the same or different pages untouched. Existing workspaces retain their current appearance because boxes without overrides continue to inherit the note's legacy font and line-height values. Text controls are disabled until a box is selected, avoiding ambiguous global changes. Layout-only page copies retain the source boxes' typography metadata alongside their geometry.

Verification completed on 2026-07-13 and was refreshed after broadening the correction to every text setting. The focused workspace model, interaction, and storage suites passed 51/51 tests, including distinct cross-page font, size, spacing, highlight, and color values; disabled controls without an active box; layout-copy metadata; migration; and IndexedDB rich-text round-tripping. `npx tsc --noEmit` and `npm run lint` completed successfully. The final `npm test` run passed the production build, both server-render checks, and all 65 Vitest tests across 7 files. Existing unrelated working-tree changes were preserved; no commit or publication was performed. No further work remains for this correction.

### Connections-list reliability and non-destructive unlinking

- [x] Keep “Links on this page” scoped to the active page instead of the currently selected object or stale explorer selection
- [x] Keep broken outgoing links visible so their existing repair path is reachable
- [x] Add explicit unlink controls to outgoing links and incoming backlinks
- [x] Preserve inline text and formatting, freehand strokes, shapes, images, PDFs, and text boxes when removing their links
- [x] Remove legacy link-only region overlays with their link records
- [x] Keep unlink operations in ordinary history so Undo restores the complete link manifestation
- [x] Add page-scope, broken-link, inline-unwrapping, region-removal, interaction, and Undo regressions
- [x] Complete focused tests, full tests, type checking, lint, production build, and live browser verification

The Connections inspector previously derived its page list from a shared `selectedTarget`. Selecting or focusing any page object therefore narrowed “Links on this page” to that object's exact ID; inline and lasso-text links use synthetic span IDs, so the list could appear empty even while the visible content remained linked. A stale folder or file selection could cause the same mismatch after note navigation. The outgoing list now always uses the active page reference, while selection-specific targeting remains limited to the “Linked from” section.

Broken outgoing records were also filtered out before rendering, making the inspector's existing repair branch unreachable. Page-scoped outgoing lookup now includes broken records, which remain visibly labeled as missing destinations and may either be repaired or removed.

Every incoming and outgoing connection row now has a sibling “Remove link” control rather than nesting actions. Unlinking removes only the authoritative link record. Inline anchors are unwrapped while retaining their text and nested formatting; clipped stroke overlays disappear while the authored stroke remains; shapes, attachments, PDFs, and text boxes remain untouched; and legacy regions, which are themselves link-only overlays, are removed. The operation is committed through normal workspace history, so Undo restores both the record and its inline anchor or region.

Verification completed on 2026-07-13. The focused model and interaction suites passed 48/48 tests. The final full run passed the production build, both server-render checks, and all 65 Vitest tests across 7 files; TypeScript and ESLint completed cleanly. Live in-app browser verification showed two page links before and after selecting a text box, removed one inline link while retaining “References preserve the surrounding network.” as ordinary text, reduced the page list from two rows to one, and restored the anchor and both rows with Undo. No further work remains for this correction.

### Pixel-precise drawing links, notebook chrome, and text wrapping

- [x] Preserve the exact freeform lasso polygon for linked portions of drawn strokes
- [x] Render only encased stroke pixels in the shared blue link language while keeping legacy whole-stroke links readable
- [x] Detect stroke segments that cross a lasso even when neither sampled endpoint falls inside it
- [x] Autohide the notebook tool rail and multipage filmstrip until the cursor enters their proximity zones
- [x] Keep hidden notebook controls available to keyboard focus and permanently visible on touch/coarse-pointer devices
- [x] Gate overlap wrapping on browser-rendered non-whitespace text pixels instead of the enclosing text-box rectangle
- [x] Add geometry, wrapping, and proximity interaction regressions
- [x] Complete focused tests, full tests, type checking, lint, production build, and live browser verification

Freehand drawing links now retain their originating lasso polygon. The drawing layer keeps the authored stroke intact and adds one clipped blue overlay and hit target per live link, so only pixels encased by that lasso communicate and activate the link. Multiple disjoint portions of one stroke can point to different destinations, legacy geometry-less stroke links remain whole-stroke links, and segment-edge intersection prevents a sparse line from slipping through a lasso undetected.

Notebook chrome now stays quiet while writing. The bottom tool rail and multipage filmstrip measure independent 80px cursor-proximity zones and fade back in as the pointer approaches. Active drawing/deletion tools keep the rail available, keyboard focus reveals either control, and touch or coarse-pointer environments retain the always-visible layout. Canvas controls remain unchanged.

Overlap wrapping still uses stable object geometry for candidate obstacles, but it now removes synthetic floats, measures the browser's rendered non-whitespace word rectangles, and applies an exclusion only where that visible text ink intersects the obstacle. Empty portions of a text box therefore no longer trigger wrapping. Synthetic exclusions remain absent from saved authored HTML.

Verification completed on 2026-07-13. The focused model, rich-text, and interaction suites passed 47/47 tests. The final full run passed the production build, both server-render checks, and all 61 Vitest tests across 7 files; TypeScript and ESLint also completed cleanly. Live in-app browser verification confirmed that notebook chrome resolves to zero opacity in a neutral writing area and reappears near the lower controls. A newly drawn line was lassoed only through its middle: the page retained the original `#2d4058` stroke, persisted the freeform clip polygon, and rendered exactly one linked overlay in blue with one keyboard-accessible link target. No further work remains for this request.

### PNG notebook-template page-bound mapping

- [x] Trace imported PNG rendering against the fixed notebook page geometry
- [x] Replace cropping `cover` behavior with exact full-page bitmap mapping
- [x] Keep the correction scoped to imported bitmap templates so built-in repeating templates retain their own tiling
- [x] Complete targeted tests, type checking, lint, production-build, and rendered-browser verification

Imported PNG notebook templates must preserve the complete source image inside the page boundary. The prior shared `background-size: cover` rule enlarged aspect-ratio-mismatched PNGs and cropped their left/right or top/bottom edges. Bitmap-backed pages now receive a dedicated rendering class that maps the source once from the page's top-left corner across the full 820×1060 page surface; built-in ruled, grid, and dotted backgrounds remain unaffected.

Verification completed on 2026-07-13. The focused notebook-template suite passed 5/5 tests; TypeScript and ESLint completed successfully. Rendered in-app browser inspection confirmed an 820×1060 page with hidden overflow and the PNG-template rule resolving to `background-size: 100% 100%`, `background-position: left top`, and `background-repeat: no-repeat`. The final `npm test` run passed the production build, both server-render checks, and all 58 Vitest tests across 7 files. No further work remains for this correction.

### Page-copy template inheritance correction

- [x] Trace both page-card copy controls through the shared duplication model
- [x] Give each copied page its normal sequential `Page N` title from its insertion position
- [x] Renumber later auto-titled pages after insertion while preserving custom page names
- [x] Make preservation of built-in and imported PNG/PDF template metadata explicit
- [x] Add regression coverage for the copied template asset, MIME type, PDF page number, catalog identity, and reset state
- [x] Complete targeted tests, type checking, lint, and production-build verification

The copy button beside each page's delete control creates a layout-only page immediately after its source and gives the inserted page the normal sequential title for that resulting position, such as `Page 2` when the first page is copied. Later pages that still use automatic `Page N` names are renumbered to match their shifted positions; deliberately custom page names remain unchanged. The copied page must also retain the complete surface that spawned it: the built-in page style or all metadata required to render the same imported PNG/PDF template. Authored drawings, attachments, regions, and non-title text remain intentionally excluded.

Verification completed on 2026-07-13 and was refreshed after the sequential-title follow-ups. The focused workspace model and interaction suites passed 48/48 tests, including `Page 2` insertion, downstream automatic-title renumbering, custom-title preservation, and imported-template inheritance checks. `npx tsc --noEmit` and `npm run lint` completed successfully. The final `npm test` run passed the production build, both server-render checks, and all 65 Vitest tests across 7 files. The repository contains substantial pre-existing uncommitted work, so no source commit or publication was performed. No further work remains for this correction.

### Long navigation-trace concept exploration

- [x] Identify the fixed-width breadcrumb capsule as the cause of long linked traces being clipped
- [x] Generate distinct concepts for collapsed, expandable, responsive, and directly scrollable traces
- [x] Compare the concepts against the current Lattice visual language and recommend an implementation direction
- [x] Implement and verify the selected long-trace behavior

This exploration should preserve the compact centered navigation cluster during ordinary writing while making an arbitrarily long linked-note trace discoverable on demand. The default state must keep the current note and immediate origin legible; the complete trace must remain accessible without depending on the viewport width.

The concept comparison is saved in `design-concepts/navigation-trace/`. The selected implementation combines the collapsed default from concept A with the complete vertical trace popover from concept B: immediate context remains visible in the capsule, older steps collapse into a count-bearing trace control, and the popover provides a scrollable, keyboard-accessible list of every step regardless of chain length.

Implementation and verification completed on 2026-07-13. Link navigation now appends note-and-page trace steps oldest to newest, stores the full trace with each Back/Forward entry, preserves it through same-note page changes, and resets it for ordinary cross-note navigation. The compact capsule keeps the immediate origin visible and pins a count-bearing trace control at its right edge. The popover caps its vertical list at 320px, opens scrolled to the current bottom step, permits upward scrolling through the complete history, retains legitimate cycles and repeated visits, marks the current location, exposes earlier steps as direct keyboard-reachable destinations, closes on outside click or Escape, and restores focus to its trigger. Live browser verification built a seven-step cyclic journey: the list measured 366px of content in a 320px scroll viewport, opened at `scrollTop: 46` with the current row visible, and scrolled back to `scrollTop: 0` with the earliest row visible. The open trace layer also sits above the movable formatting toolbar. The targeted interaction suite passed 25/25 tests, including a nine-step trace regression. The final full verification passed the production build, both server-render checks, all 57 Vitest tests across 7 files, TypeScript, and ESLint. No further work remains for this behavior.

### Link-origin breadcrumb correction

- [x] Reproduce the Characters → Artificer - Artillerist link journey in the persisted Safari workspace
- [x] Distinguish link-origin navigation from ordinary sidebar, search, folder, and page navigation
- [x] Show the immediately preceding linked note in the current-location breadcrumb and make it directly navigable
- [x] Preserve the link-origin crumb across Back/Forward and same-note page navigation
- [x] Complete targeted interaction, type, lint, build, and live Safari verification

The physical folder path remains intact. A linked-note visit now carries explicit origin metadata in navigation history, so the breadcrumb can display the note that led to the destination without incorrectly treating every prior history entry as a link relationship.

Verification on 2026-07-13 passed. Live Safari inspection of the persisted `Characters` → `Artificer - Artillerist` link showed `Characters` as a blue linked-origin crumb between `New Notes` and the destination note; Back removed it on the source note and Forward restored it on the destination. The crumb remained readable in the centered capsule and links directly back to its source note. `npm test` completed the production build, both server-render checks passed (2/2), and all 56 Vitest tests across 7 files passed. The targeted workspace interaction suite passed 24/24 tests, and `npx tsc --noEmit` plus `npm run lint` completed successfully. No further work remains for this correction.

### Dashboard redesign concept selection

- [x] Audit the faithful Focus Stage notebook redesign and the current dashboard implementation
- [x] Separate visual-system consistency from layout reuse: retain the warm-neutral editorial typography, fine borders, restrained elevation, semantic blue, and sparse authored orange without copying the notebook editor composition
- [x] Generate four high-fidelity dashboard directions in `design-concepts/dashboard-round-1/`: Constellation Desk, Daily Folio, Knowledge Overview, and Threadline
- [x] Correct the concept brief after review so the later directions remain unmistakably dashboard-native, with fast orientation, continue/recent work, activity, sources, templates, folders, network follow-ups, and clear creation/import actions
- [x] Review round 1 and identify Knowledge Overview and Threadline as the strongest dashboard-native foundations
- [x] Generate a more varied second round in `design-concepts/dashboard-round-2/`: Graphite Rail, Horizon, Triage Bay, and Territory
- [x] Select Knowledge Overview as the dashboard redesign base
- [x] Reject concept-only semantic recommendations and replace “Connections to revisit” with the deterministic “Linked notes awaiting content” section
- [x] Remove redundant Notes/Canvas dashboard navigation; surface selection remains part of note creation
- [x] Translate Knowledge Overview into an implementation map that preserves every current dashboard and shared-shell function, using the concept for visual hierarchy rather than as a literal feature specification
- [x] Define populated, empty, loading, and narrow-desktop behavior for the selected dashboard during implementation rather than requesting another speculative concept round
- [x] Implement the selected dashboard redesign without changing notebook behavior
- [x] Add/update dashboard layout and interaction regressions, then complete live visual, test, type, lint, and production-build verification

Concept round 1 was generated on 2026-07-13 from the selected Focus Stage visual language. The existing dashboard served only as a feature inventory, not a layout reference. Constellation Desk explores a network-led overview; Daily Folio explores an editorial daily starting point; Knowledge Overview is an asymmetric one-viewport operational dashboard; Threadline emphasizes ranked next work, chronological activity, network follow-ups, and a compact library band.

Round 1 review preferred Knowledge Overview and Threadline because they read most clearly as operational dashboards. Round 2 therefore keeps their usability bar while varying the organizing model: Graphite Rail adds a high-contrast navigation frame and live activity ticker; Horizon organizes work by time with no sidebar; Triage Bay organizes knowledge by workflow state; Territory uses a semantic treemap with a conventional action column. No application source code was changed during either concept round.

Knowledge Overview was selected as the implementation base on 2026-07-13. It is a visual and hierarchy reference, not a replacement product specification: the implemented dashboard must retain the current program's search, history/navigation, workspace actions, save/help/settings access, note and import creation, last-edited and Continue destinations, New Notes and Imported Material folders, references access, recent notes and sources, custom and built-in templates, folder shortcuts/counts, and full file-system entry point.

The concept's “Connections to revisit” idea will not make semantic recommendations. The selected replacement is **Linked notes awaiting content**: existing non-broken link targets whose non-title authored text is empty or still only the known new-note scaffold. This is an objective record-completeness check, not inferred relevance or ranking. Ordinary link creation already requires a destination, while broken destinations are a separate integrity/repair concern and are not combined into this dashboard section. The concept's Notes and Canvas top-level tabs are also removed because Notebook versus Canvas is already a permanent choice in the note-creation flow.

Implementation on 2026-07-13 translates the selected concept into three factual dashboard bands: Continue plus direct workspace destinations, recent notes plus the deterministic linked-target completeness check, and sources/templates/folders. Unsupported activity analytics and semantic recommendations are omitted. Search, history, workspace actions, save/help/settings, creation/import, Last edited and Continue, durable system folders, References, recent notes and source filenames, custom and built-in templates, folder counts, and the full file-system entry remain reachable through their existing actions.

The dashboard now has explicit loading and section-level empty states, uses a warm-neutral editorial surface without changing notebook/canvas geometry, and reflows the lower library band at 1100px before stacking major bands at narrower widths. `linkedNotesAwaitingContent` is a pure model selector: it excludes broken or missing destinations, deduplicates targets, preserves deterministic workspace order, and treats substantive non-title text, drawings, regions, or attachments as authored content.

Dashboard-transition verification on 2026-07-13 passed. Live browser inspection at 1568×1003 and 1100×850 confirmed the selected asymmetric hierarchy, readable editorial/sans typography, visible search and primary actions, compact factual panels, warm-neutral surfaces, zero horizontal overflow, and a two-column lower library reflow at the narrow desktop size. The creation modal opened from the dashboard with Notebook/Canvas still chosen permanently there. Live interaction also caught and corrected the dashboard search field being treated as an outside click; the field now keeps the Workspace search sheet open. The inspected browser session reported no warnings or errors.

Final verification passed: `npm test` completed its production build, both server-render checks passed (2/2), and all 56 Vitest tests across 7 files passed. `npx tsc --noEmit`, `npm run lint`, and the final standalone `npm run build` also exited successfully. Existing unrelated work was preserved; no commit or publication was performed. The Knowledge Overview dashboard transition has reached its intended state with no genuine dashboard next steps remaining.

### Dashboard monochrome and explorer-control correction

- [x] Replace the dashboard-only warm beige and blue chrome with the shared monochrome surface, ink, border, hover, focus, and action tokens
- [x] Keep one Folders gateway by retaining the panel-header View all action and removing the duplicate full-file-system button
- [x] Remove the shared floating breadcrumb/history cluster while the dedicated file explorer is open, since the explorer already provides its own history and path controls
- [x] Harden the explorer toolbar against long directory names and inherited percentage-width action buttons
- [x] Update dashboard, folder-navigation, and rendered-style regressions for the corrected contracts
- [x] Complete unit, type, lint, build, and live narrow-desktop visual verification

The correction preserves the selected dashboard information hierarchy while bringing its presentation back into the program-wide grayscale system. The explorer now owns navigation exclusively while open, preventing the shared floating location controls from covering its directory title, view toggle, sort control, or actions.

Verification on 2026-07-13 passed at 1100×850, 760×850, and the 680px responsive boundary. The dashboard reported the shared `#fbfbfb` paper surface, a graphite primary action, no blue chrome, one Folders gateway, and no horizontal overflow. The explorer reported no shared floating-navigation overlay, no horizontal overflow, and no intersections between its history, directory title, actions, or path controls. `npm test` completed the production build, both server-render checks passed (2/2), and all 56 Vitest tests across 7 files passed. `npx tsc --noEmit` and `npm run lint` also exited successfully. No further work remains for this correction.

### Long-notebook filmstrip and Quick Delete correction

- [x] Keep the bottom-left filmstrip synchronized with the active notebook page and center the active thumbnail whenever space permits
- [x] Add an explicit `Page N of M` position indicator and mark the active thumbnail with `aria-current="page"`
- [x] Keep long filmstrips horizontally scrollable with fixed navigation controls and move the strip above the editing toolbar so its controls remain clickable
- [x] Stop the full-page drawing SVG from intercepting Quick Delete clicks intended for text and shape objects while preserving stroke hit targets
- [x] Add a persistent Quick Delete instruction, stronger active styling, and regression coverage for the pointer-event and filmstrip contracts
- [x] Complete production build, server-render, interaction, type, lint, and live browser verification

Correction verification on 2026-07-13 passed. At a 1000px browser viewport, a temporary 15-page notebook reported the correct page position while Previous navigation advanced the active marker and horizontally scrolled the clipped thumbnail strip. A real browser click on an unselected text object in Quick Delete mode removed it, kept the tool active, and confirmed the drawing layer no longer intercepted the hit; Undo restored the object. Temporary pages and their recycle-bin entries were removed after inspection, and the viewport was reset.

`npm test` completed its production build, both server-render smoke tests passed (2/2), and all 54 Vitest tests across 7 files passed. `npx tsc --noEmit` and `npm run lint` also exited successfully. Existing workspace changes were preserved; no commit or publication was performed.

### Characters-to-Artillerist notebook workflow acceptance

- [x] Delete the empty text block from `Characters` Page 1 with the persistent Quick Delete tool and return the tool to Select mode
- [x] Add an `Artificer - Artillerist` text block beneath the existing character links
- [x] Create a durable deep link from that block to a new notebook note with the same derived title in New Notes
- [x] Enter the supplied 22,016-character / 3,928-word modern Artificer reference across 15 compact notebook pages
- [x] Confirm the notebook reports `Saved locally`, contains Pages 1–15, retains the final source sentence, and keeps the final page content visible within the paper boundary
- [ ] Recheck rapid consecutive page creation while the save indicator is active and add a regression if normal user input can reproduce a missed Add Page action
- [ ] Recheck Safari replacement editing in the font-size number field with ordinary keyboard/mouse input and add a regression if the intermediate clamped values are user-visible outside automation

Manual Safari acceptance on 2026-07-13 completed the full persisted workflow in the seeded `Characters` note. The empty test object was removed, the replacement block became a link to a newly created `Artificer - Artillerist` notebook, and the authoritative reference was divided by topic across 15 pages at a compact 12px body size. Final inspection confirmed Pages 1–15, the `Saved locally` state, the closing source sentence, and an unclipped final page.

The run exposed two timing/input behaviors worth a focused follow-up before treating them as product defects: an Add Page action issued while the prior page was still saving did not always advance during automation, and Safari accessibility replacement in the numeric font-size field passed through clamped intermediate values. Waiting for `Saved locally` before each page addition produced a reliable 15-page result. No source-code change or automated test-suite run was part of this content-entry acceptance.

### Paste visibility and workspace-menu rhythm follow-up

- [x] Reproduce Safari's retained contenteditable scroll offset after pasted text auto-expands
- [x] Reset fitted rich-text editors to their natural top edge and prevent hidden overflow from acting as an internal scroll container
- [x] Make the two-line wrapping-preference menu item use the same row height as every other workspace-menu action
- [x] Run targeted and full verification, then repeat live Safari inspection with Computer Use

Follow-up verification on 2026-07-13 passed. Live Safari inspection through Computer Use reproduced the retained paste-caret scroll offset, then confirmed that a ten-line paste remains visible from its natural first line after the text box expands. The temporary text was removed after inspection and the note body was restored to its prior empty state. The workspace menu opened as one contiguous eight-row menu; rendered-style coverage now requires the wrapping-preference row and every action row to share the same 31px height.

`npm test` completed its production build, both server-render smoke tests passed (2/2), and all 53 Vitest tests across 7 files passed. `npx tsc --noEmit` and `npm run lint` also exited successfully. Existing workspace changes were preserved; no commit or publication was performed.

### Quick-delete, sheet-dismissal, and PDF object fill follow-up

- [x] Convert the bottom Delete action into a persistent quick-delete tool that removes multiple clicked text, shape, imported, region, or drawing objects until toggled off or another tool is chosen
- [x] Start with the workspace sidebar closed and dismiss it when a click lands outside its sheet, while retaining explicit reopen/close controls
- [x] Preserve and verify outside-click dismissal for the workspace burger menu
- [x] Remove the stale attachment-footer CSS rule that collapsed embedded PDF objects to 32px instead of allowing the preview and pager to occupy the available attachment frame
- [x] Complete targeted interaction/style regressions, full verification, and live browser inspection

Follow-up verification on 2026-07-13 passed. `npm test` completed its embedded production build, both server-render smoke tests passed (2/2), and all 52 Vitest tests across 7 files passed. `npx tsc --noEmit`, `npm run lint`, and the standalone `npm run build` all exited successfully.

Live in-app browser verification confirmed that the sidebar is absent at startup, can be reopened, dismisses after interaction outside the sheet, and that Quick Delete remains pressed after deleting an object. Undo restored the inspected object and the Delete toggle was returned to its off state; the browser console reported no warnings or errors. The persisted workspace still contains no PDF attachment, so the PDF correction is not claimed as live visual acceptance: inspection found and removed the exact legacy selector that reduced the last attachment child—including `.pdf-object`—to 32px, and rendered-style coverage now requires the PDF component's full `calc(100% - 28px)` height and forbids that selector from returning.

Existing uncommitted workspace work was preserved; no commit or publication was performed.

### Page-layout and editor follow-up correction

- [x] Move the selected-object delete action into the bottom editing toolbar without removing page-level recycle controls
- [x] Change the page-preview copy action to insert a layout-only page immediately after its source, preserving the title/name text and text-box geometry while clearing other authored text/content
- [x] Stabilize whole-selection typography changes and make the font-size indicator reflect the active selection accurately, including after Undo
- [x] Remove the unintended workspace-menu gap
- [x] Make create-and-link note insertion atomic so the link-derived title appears in the directory immediately
- [x] Add targeted regressions and complete test, type, lint, build, and honest visual verification

Follow-up verification on 2026-07-13 passed. `npm test` completed its embedded production build, both server-render smoke tests passed (2/2), and all 51 Vitest tests across 7 files passed. `npx tsc --noEmit`, `npm run lint`, and the final standalone `npm run build` all exited successfully. A parallel standalone build initially collided with the build inside `npm test` while both wrote `dist`; the required build was rerun alone and passed.

Live in-app browser verification covered the bottom delete control, layout-only page copying and immediate insertion, title preservation/body clearing, workspace-menu rows with zero measured gaps, and whole-selection font resizing without DOM or box-geometry changes. Undo restored both the text size and its numeric indicator. The temporary duplicated page and typography change were undone after inspection, and the browser console reported no warnings or errors. Link-derived directory naming is covered by the interaction regression rather than a live mutation of the persisted user workspace.

Intentional scope: layout copying carries the page surface/template metadata and text-box geometry, preserves only title/name-box text, gives copied blocks fresh IDs, and omits drawings, shapes, attachments, regions, inline links, and other authored content. Existing uncommitted workspace work was preserved; no commit or publication was performed.

### Lattice UI/editor correction pass

- [x] Replace warm beige/tan/brown application chrome with a black, white, and neutral-gray visual system while preserving authored colors and semantic link blue
- [x] Make held-link PDF first-page previews fill their square frame without regressing image previews or the full PDF viewer
- [x] Repair font-family and line-spacing application and add a reliable font-size control for existing/new text in Notebook and Canvas modes
- [x] Allow text-box creation over empty areas inside larger text-box bounds without regressing transforms, editing, links, or stacking
- [x] Derive create-and-link note titles from useful linked source text with a safe `Untitled note` fallback
- [x] Prevent silent text clipping by auto-expanding height while preserving chosen typography and avoiding nested scrollbars
- [x] Repair the workspace menu and add a locally persisted rectangular-geometry text-wrapping preference for Notebook and Canvas modes
- [x] Complete the full test, type, lint, build, and honest live visual verification pass

Correction-pass verification on 2026-07-13 passed. `npm test` completed its production build, both server-render smoke tests passed (2/2), and all 48 Vitest tests across 7 files passed. `npx tsc --noEmit`, `npm run lint`, and the final standalone `npm run build` all exited successfully.

Live in-app browser inspection covered the monochrome dashboard, the repaired fully visible workspace menu, the persisted setting in Notebook and Canvas, inherited font/line-height values, and text-box overflow measurements in both surface modes. The inspected editors reported matching client and scroll heights, and the browser console had no warnings or errors. The live workspace did not contain a PDF asset, so PDF Focus Preview fill was verified by the scoped CSS/source regression rather than claimed as live visual acceptance.

Honest limitations: overlap wrapping is intentionally labeled rectangular geometry. It uses each element's actual page-space rectangle and the axis-aligned bounding box of rotated objects, then creates nonserialized CSS float exclusions; it does not trace arbitrary contours or image alpha. Multiple exclusions on the same side are conservatively combined into a vertical envelope, so text may leave slightly more space than the exact obstacle union. Text fitting preserves the chosen font and spacing by expanding height only when required; it does not automatically shrink a box after text is deleted, leaving manual resize as the reversible control.

### Notebook surface and editing regression correction

- [x] Restore a distinct centered notebook paper boundary, border, shadow, and contrasting desk background
- [x] Remove the redundant note title/page/word-count heading from note surfaces
- [x] Remove the bottom-dock Focus button and distraction-free Focus mode while retaining held-link Focus Preview
- [x] Restore persisted text-block width and height resizing by removing fixed CSS overrides and internal editor scrolling
- [x] Center the compact top-right utility icon without invisible siblings affecting layout
- [x] Keep new template application destructive and add one-time cleanup for template pages saved before authored objects were reliably wiped
- [x] Complete targeted regression, type, lint, and production-build verification

Notebook-regression verification on 2026-07-13 passed: the production build, both server-render smoke tests, all 40 Vitest tests across 6 files, TypeScript, and ESLint completed successfully. Coverage now exercises destructive PNG-template replacement through the live import UI, removal of Focus mode and heading clutter, retained note navigation, and PDF-template page traversal without the removed metadata heading.

### Interface collision and Focus Preview correction pass

- [x] Join Back/Forward into a dedicated pill immediately left of the top directory path
- [x] Remove the duplicate note-heading Connections and overflow controls
- [x] Move held-link Focus Preview to the bottom-right and render square PNG/image previews plus the first page of PDFs
- [x] Add drag and compact controls to the formatting toolbar
- [x] Convert the top-right utility controls to a compact hover/focus-expanding pill and reserve space above the note inspector
- [x] Add targeted regression coverage for the grouped navigation, Focus Preview label, duplicate-action removal, and formatting-toolbar controls
- [x] Run the full test, type, lint, and production-build verification suite

Correction-pass verification on 2026-07-13 passed: the production build, two server-render smoke tests, all 39 Vitest tests across 6 files, TypeScript, and ESLint completed successfully. The final arrow/icon alignment follow-up removes the hidden history-label layout cells and explicitly centers the compact utility and formatting-toolbar icons.

### Focus Stage UI redesign (faithful reconstruction and verification)

- [x] Inventory the dashboard, notebook, canvas, file-system, inspector, navigation, modal, and editing-toolbar surfaces
- [x] Capture the current dashboard, notebook, canvas, and file-system states for visual reference
- [x] Generate three black-and-white UI concept directions that preserve notebook content colors and blue link highlights: Editorial Precision, Dark Frame / Light Paper, and Swiss Grid
- [x] Review the first concept round; retain the monochrome/content-color boundary but reject the shared base layout as too conservative
- [x] Generate a second, intentionally divergent concept round: Command Deck, Focus Stage, Modular Studio, and Visual Library
- [x] Select Focus Stage as the base direction
- [x] Adapt the selected Focus Stage direction for feature parity; omit the speculative graph and proposed command palette
- [x] Replace the rejected app-shell composition with one dominant warm-white stage; remove full-width top and command bars
- [x] Match the 1568×1003 reference geometry: upper-left history island, centered breadcrumb capsule, detached ~300px edge sheets, bottom-left filmstrip, bottom-centered tool dock, and bottom-right zoom island
- [x] Rebuild the Workspace sheet with title/close, search, Locations, Notebook/Canvas discovery, hierarchical folders/files/Trash, and a fixed Open File System affordance
- [x] Rebuild the right sheet as Connections/Properties with backlinks and outgoing links, no graph, and retained Trash/properties access
- [x] Move notebook page navigation into a horizontal filmstrip while preserving selection, ordering, drag reorder, duplicate, delete, add, restore, and PDF-template behavior
- [x] Put Select, Text, Draw, Shape, Lasso Link, Import, and Focus in the detached dock; retain every existing tool action and expose formatting contextually
- [x] Use large editorial serif note typography, restrained warm-neutral chrome, semantic blue only for links, and preserve authored content colors
- [x] Refine Link Peek into an anchored destination preview with context, Open/Pin/Close, transient hold, keyboard preview, and no navigation before Open/click
- [x] Integrate Focus mode with the new composition, persistent Back/Forward, visible exit, Escape, and focus return
- [x] Restyle dashboard, Canvas, dedicated Finder surface, dialogs, and responsive desktop widths into the same visual system
- [x] Verify opening/closing either sheet does not change note-stage geometry
- [x] Verify multi-hop history restoration; Focus keyboard behavior; normal-click vs hold Peek; and access to Dashboard, Recent Notes, New Notes, Imported Material, External Templates, All Notes/Files, nested folders, miscellaneous files, Notebook/Canvas, and Trash
- [x] Capture and inspect live dashboard, notebook with sheets open/closed, Canvas, Focus, Link Peek, and Finder at ~1568×1003 plus a narrower desktop width
- [x] Add/update targeted layout and interaction regression coverage
- [x] Run `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`; complete a final prompt/reference audit

The prior conservative Focus Stage pass preserved useful behavior but failed visual acceptance: it retained a familiar stacked app shell and a framed note page rather than reconstructing the selected reference. The faithful structural rebuild is now complete. Live acceptance covered the dashboard, notebook with both sheets open and closed, Canvas, distraction-free Focus mode, pinned Link Peek, and the Finder-style file system at 1568×1003 and 1100×850. The note-stage geometry remained invariant as either edge sheet closed, Escape exited Focus and restored focus to its trigger, and the checked browser session reported no console warnings or errors.

Final verification on 2026-07-13 passed: `npm test` completed its production build, both server-render smoke tests passed (2/2), and all 38 Vitest tests across 6 files passed; `npx tsc --noEmit`, `npm run lint`, and the final standalone `npm run build` all exited successfully. The regression suite now explicitly covers removing nonessential Focus chrome and keeping the same note-stage element mounted while detached sheets close.

Honest limitations: visual fidelity is acceptance-tested by live reference comparison rather than an automated pixel-diff suite. The in-app browser could not reliably send Shift+Enter to a contentEditable anchor because its automation focus changed during the locator action, so that exact path remains covered by interaction tests; the same keyboard-pinned Peek behavior was exercised live from the inspector's outgoing-link control. At narrow desktop widths the sheets intentionally overlay the unchanged stage and the right sheet hides below its breakpoint. Keyboard-pinned Peek uses a stable screen-edge position, while pointer-triggered Peek anchors to its source.

The redesign is intentionally limited to application chrome and controls. Authored notebook and canvas material—including drawings, page templates, imported content, text colors, highlights, and linked-content blue—will retain its semantic color.

The underlying V1 behavior and faithful Focus Stage reconstruction are complete. The correction pass for navigation, previews, formatting-toolbar mobility, and top-right collisions found during hands-on use is implemented and verified.

### Top-right utility spacing correction

- [x] Remove the redundant reserved space between the local-profile avatar and workspace-menu control
- [x] Verify the focused layout regression and inspect the expanded utility pill live

Verification completed on 2026-07-13. The server-render regression and TypeScript checks passed. Live in-app browser inspection measured the expanded pill at its content-driven 218.3px width and confirmed exactly 2px—the standard topbar flex gap—between the GG avatar and workspace-menu button, with no browser warnings or errors.

The next iteration can concentrate on deliberately deferred concepts: collaboration, graph analysis, spaced repetition, presentation pathways, touch input, and optional advanced link visualizations. These remain outside the V1 boundary. Further explorer parity can add multi-selection, copy/paste and duplication, sortable detail views, and an optional user-chosen on-disk directory adapter where the browser supports the File System Access API. The current explorer remains local-first and portable across supported browsers.

AI assistance remains explicitly out of scope.

### Persisted notebook page-title alignment audit

- [x] Inspect the live Safari notebook filmstrip and breadcrumb
- [x] Compare the displayed page labels with the page model, duplication logic, and load path
- [x] Identify the persisted-data boundary responsible for the mismatch
- [ ] Normalize legacy auto-generated page titles without overwriting deliberately customized titles
- [ ] Add regression coverage for loading a saved note containing `Page 1 copy` and repeated positional `Page N` labels
- [ ] Verify the corrected saved workspace in the live browser

The live `Artificer - Artillerist` note currently exposes ten stored page labels in this order: `Page 1`, `Page 1 copy`, `Page 3`, `Page 4`, `Page 5`, `Page 6`, `Page 7`, `Page 8`, `Page 3`, and `Page 4`. The filmstrip controls and breadcrumb render `page.title` verbatim, while the large heading and thumbnail preview come from the separate title text block. Current page duplication creates a sequential insertion title and renumbers compatible downstream automatic titles, but workspace loading only applies structural defaults and does not repair titles already persisted by the older copy behavior. Consequently, the corrected duplication code prevents new instances but cannot align this existing local IndexedDB workspace. The next correction should perform a narrow legacy-title normalization that preserves genuine custom page names.
