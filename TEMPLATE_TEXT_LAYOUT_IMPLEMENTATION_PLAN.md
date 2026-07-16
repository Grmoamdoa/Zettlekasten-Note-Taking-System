# Template-aware text layout implementation plan

## Objective

Make text placement over built-in and imported notebook templates fast, precise, reusable, and optionally assisted by local template analysis. A user must be able to:

1. Place one or many text boxes quickly and align their actual text baselines with visible template lines or fields.
2. Turn those placements into a reusable writing layout associated with a built-in template or a specific PNG/PDF template page.
3. Apply the layout to the current page, selected pages, or every matching page without duplicating boxes or overwriting authored text.
4. Ask the application to suggest likely writing fields from fillable/vector PDFs and raster/scanned templates, review those suggestions, and save the confirmed result.
5. Keep annotation-only templates as backgrounds with no generated text boxes.

The implementation must remain local-first, offline-capable after installation, and free of paid APIs or services. Automatic analysis is assistive: it proposes fields and always allows review because arbitrary visual templates do not contain enough semantic information for universally correct automatic placement.

## Product principles

- **Explicit intent:** importing or applying a template must offer background-only use separately from writing-layout use. Background-only is the safe default for unknown templates.
- **One review, deterministic reuse:** detection may be probabilistic, but a saved layout is ordinary deterministic workspace data and must reproduce exactly.
- **Text baseline precision:** snapping the outer box is insufficient. Guides and saved placement must account for editor padding, font metrics, font size, and line height so typed text visually sits on the template line.
- **Non-destructive evolution:** reapplying or revising a layout must not overwrite authored text. Generated, still-empty boxes may be synchronized; edited boxes are preserved and conflicts are surfaced.
- **Zoom-independent behavior:** snapping thresholds are defined in screen pixels and converted into canonical page-space units so the interaction feels consistent at every notebook zoom.
- **No hidden network dependency:** analysis libraries, workers, and any OCR models required by the shipped feature are bundled or cached locally. Core manual layout functionality never depends on OCR.
- **Portable data:** layouts and their generated-box provenance survive reload, undo/redo, page duplication, and `.lattice` export/import.

## Current foundation

- Notebook pages use a canonical 820×1060 page space, and pointer input is converted back into that space independently of zoom.
- Text boxes already persist `x`, `y`, `width`, `height`, `rotation`, rich text, and optional per-box typography.
- Built-in templates render as CSS backgrounds; imported PNGs and individual PDF template pages render behind authored objects.
- PDF.js is already installed and used for local PDF rendering.
- Workspace state and attachment blobs persist locally in IndexedDB.

The feature should extend these primitives instead of creating a second text or page-rendering system.

## User experience

### 1. Precision placement mode

Enhance the existing Text tool:

- Clicking creates the current default text box, preserving the existing fast path.
- Dragging creates a box with the dragged width and height. A small drag falls back to a click-sized box.
- Creation, movement, and resizing show live measurements and magnetic guides.
- Snapping candidates include page edges and center, safe margins, built-in ruled/grid lines, confirmed template guides/fields, detected template lines, and edges/centers/baselines of other text boxes.
- Baseline snapping aligns the first rendered line of text, not merely the block's top edge.
- Hold Option/Alt to temporarily disable snapping. Shift constrains an active move or resize to the applicable axis/aspect behavior.
- Arrow keys nudge by one canonical unit; Shift+Arrow retains the larger nudge. The inspector continues to support exact numeric geometry.
- Command/Ctrl-click and a selection marquee support multiple text boxes.
- Multi-selection exposes align-left/center/right, align-top/middle/bottom, distribute horizontally/vertically, equal width/height, duplicate, and delete.
- A Repeat command creates a specified number of rows or columns with an exact gap, making tables, calendars, trackers, and form rows fast to construct.
- Newly created boxes receive focus immediately and can be tabbed through in layout order.

Guide overlays must be visible but lightweight, disappear after the gesture, and never become persisted page content unless the user explicitly saves them as template guides.

### 2. Writing-layout designer

Add an explicit **Design writing layout** action for the active template. The designer overlays the real page surface and provides:

- Draw, move, resize, duplicate, multi-select, align, distribute, and repeat-field operations using the same precision engine as normal page editing.
- Per-field name, optional placeholder, tab order, multiline/single-line choice, horizontal alignment, font family, font size, line height, text color, internal padding, and overflow behavior.
- Baseline preview text so alignment can be judged before saving.
- Field origin labels: manual, PDF form field, vector suggestion, or raster/OCR suggestion.
- Confidence indicators for suggestions, with accept/reject/edit controls. Confidence never changes saved deterministic geometry after acceptance.
- Page navigation for multi-page PDFs and a clear distinction between a layout for one source PDF page and a rule repeated across all source pages.
- Save as new layout, update existing layout, rename, duplicate, and delete.
- A preview mode that temporarily hides handles and shows realistic sample text.

Built-in templates may have first-party layouts/guides, but user-created layouts are workspace data and can override or coexist with those presets.

### 3. Applying a layout

Template import/application must clearly offer:

- **Background only:** no text boxes are created.
- **Use saved writing layout:** apply a selected existing layout.
- **Suggest writing fields:** run local analysis, open the review designer, and save/apply the confirmed layout.

Application scope must support:

- Current notebook page.
- Selected notebook pages.
- Every notebook page using the matching built-in or imported template.
- When applying a multi-page PDF template, each layout page maps to the corresponding `backgroundPageNumber`. A repeated rule may apply to every PDF page only when explicitly configured.
- Optional automatic instantiation when new pages using that template are later created.

Application must be idempotent. Repeating the same operation cannot create duplicate field instances.

## Data model

Raise the workspace schema version and add normalized/migrated definitions equivalent to:

```ts
type TemplateLayoutTarget =
  | { kind: "built-in"; template: PageTemplate }
  | { kind: "notebook-template"; templateId: string };

type TemplateFieldDefinition = {
  id: string;
  name: string;
  placeholder?: string;
  rect: { x: number; y: number; width: number; height: number };
  rotation: number;
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  textAlign: "left" | "center" | "right";
  verticalAlign: "top" | "middle" | "bottom" | "baseline";
  padding: { top: number; right: number; bottom: number; left: number };
  multiline: boolean;
  overflow: "grow" | "clip" | "shrink";
  tabOrder: number;
  origin: "manual" | "pdf-form" | "pdf-vector" | "raster" | "ocr";
  confidence?: number;
};

type TemplatePageLayout = {
  sourcePage: number | "all";
  fields: TemplateFieldDefinition[];
  guides: TemplateGuide[];
};

type TemplateLayout = {
  id: string;
  name: string;
  target: TemplateLayoutTarget;
  version: number;
  pages: TemplatePageLayout[];
  instantiateOnNewPage: boolean;
  createdAt: string;
  updatedAt: string;
};
```

Store layout geometry in canonical page coordinates, with helper conversion to and from normalized source coordinates for detector output. The displayed template mapping is authoritative: the same source-to-820×1060 transform used for rendering must be used for analysis geometry.

Add optional provenance to generated `TextBlock`s:

```ts
templateField?: {
  layoutId: string;
  layoutVersion: number;
  fieldId: string;
  sourcePage: number | "all";
};
```

The tuple of page ID, layout ID, and field ID is the idempotency key. Migration must leave every existing workspace visually unchanged.

### Layout synchronization rules

- A generated box that remains empty and has not diverged from its originating field may receive updated geometry/typography when a layout is updated or reapplied.
- A box containing authored text is never silently changed or deleted.
- A geometrically modified generated box is considered locally customized and is preserved unless the user explicitly accepts synchronization.
- Removing a field from a layout removes only empty, unmodified instances after confirmation; authored or customized instances become ordinary detached text boxes.
- Undo/redo treats layout creation, application, synchronization, and detachment as normal atomic history operations.
- Page duplication keeps the template surface and layout relationship but creates fresh text-block IDs and provenance instances. Existing layout-only duplication semantics must not copy authored body text.

## Architecture

Avoid expanding the already-large workspace controller with all feature logic. Introduce focused modules/components:

- `app/template-layout-model.ts`: layout types, validation, migration helpers, application/idempotency/synchronization logic.
- `app/snap-engine.ts`: pure guide/candidate generation and nearest-snap resolution.
- `app/template-analysis.ts`: shared analysis contracts, coordinate transforms, result normalization, confidence rules, and caching keys.
- `app/template-analysis.worker.ts`: CPU-heavy raster/OCR analysis off the main thread.
- `app/template-layout-designer.tsx`: designer UI and review workflow.
- `app/multi-selection.ts` or an equivalent geometry module for group transforms/alignment/distribution/repeat.
- Small integration points in `workspace.tsx`, `workspace-model.ts`, storage normalization, and template import/application UI.

Keep snapping and model operations pure where possible so they can be exhaustively unit tested without the DOM.

## Precision and baseline implementation

The existing rich-text editor has internal padding, so saved field geometry and visible baselines must be explicit:

1. Give layout-backed text boxes field-specific CSS variables for all four padding values, alignment, and overflow.
2. Measure the actual first-line baseline using a hidden DOM probe with the selected font, font size, and line height. Canvas `measureText()` metrics may seed the calculation, but browser-rendered measurement is the final authority.
3. Express a text field's baseline anchor as `block.y + border/padding offset + measured ascent/baseline offset`.
4. Snap that anchor to template baseline guides and solve backward for `block.y`.
5. Cache metrics by font-family/font-size/line-height/padding signature and invalidate when fonts finish loading.
6. Keep thresholds screen-space constant, converting them through the current notebook zoom.

At minimum, test 50%, 78%, 100%, 150%, and 200% zoom and both built-in and imported template rendering.

## Local template-analysis pipeline

Analysis runs only when requested or during an explicitly chosen import workflow. It reports progress, can be cancelled, runs outside the interaction thread where practical, and caches results by asset identity/content hash, page number, analysis version, and render transform.

### Tier 1: deterministic sources

- Built-in ruled/grid/dotted geometry is known exactly and should produce exact guides without image analysis.
- PDF form/widget annotations are high-confidence fields. Use PDF.js page annotations and their source rectangles, transformed into canonical page space.

### Tier 2: vector/text PDFs

- Use PDF.js text content to locate labels, lines of text, and their baselines.
- Inspect available operator/annotation geometry for horizontal rules and rectangles where stable; isolate PDF.js-version-specific parsing behind the analysis module.
- Pair likely labels with adjacent blank rules/boxes using distance, direction, and size heuristics.
- Never convert ordinary document paragraphs into writing fields merely because text exists.

### Tier 3: raster/scanned pages

- Render/analyze the exact displayed page at a controlled high resolution.
- Use grayscale normalization, adaptive thresholding, morphology, connected components, and horizontal/vertical line detection to find writing rules and rectangular cells.
- Group fragments into stable rules/boxes, remove decorative/page-border candidates, and merge near-duplicates.
- Use a bundled open-source browser implementation; OpenCV.js may be dynamically loaded locally if its bundle cost is justified. Do not call a hosted analysis API.
- Optional local Tesseract.js OCR may identify labels and improve field naming/pairing. OCR must not be required for line/box detection and its model/data must be bundled or explicitly cached for offline reuse.

### Suggestion construction

- Convert strong rectangles into single- or multiline fields according to height.
- Convert repeated horizontal rules into baseline-aligned text fields with widths bounded by neighboring labels, rules, boxes, and page margins.
- Detect repeated rows/columns and propose a grouped repeat pattern, while materializing ordinary editable field definitions after confirmation.
- Score every suggestion and default-select only high-confidence candidates. Medium/low-confidence candidates remain visible for optional acceptance.
- The review screen must make adding a missed field or rejecting a false positive faster than rerunning analysis.

## Performance and accessibility

- Normal page editing must not load OCR/OpenCV code. Dynamically import analysis code only when requested.
- Keep pointer-move snapping within a 16 ms frame budget on representative pages; pre-index candidates at gesture start instead of rescanning the DOM on every move.
- Analyze pages in a worker, limit concurrent pages, and allow the user to continue using the application.
- All designer actions require keyboard equivalents and accessible labels. Handles and guides need sufficient contrast and must not rely on color alone.
- Respect reduced-motion preferences.
- Tab order follows the saved field order and can be reordered in the designer.

## Delivery sequence

### Milestone 1 — Model and deterministic application

- Add schema/types, normalization/migration, validation, provenance, layout CRUD, application scope, idempotency, synchronization safety, undo/redo, duplication behavior, and `.lattice` portability.
- Add model/storage tests before UI integration.

### Milestone 2 — Precision editor

- Implement drag-to-create, snap engine, baseline guides/measurement, screen-space thresholds, keyboard modifiers, multi-selection, align/distribute/equal-size, and repeat.
- Preserve all current creation, transform, formatting, linking, lasso, wrapping, and auto-height behavior.

### Milestone 3 — Layout designer and application UX

- Build designer/review UI, per-field configuration, multi-page mapping, saved-layout management, import choices, application scopes, conflict handling, and instantiate-on-new-page behavior.
- Supply deterministic built-in template guides/layout examples.

### Milestone 4 — Automatic suggestions

- Implement PDF annotation/text/vector analysis, raster line/box analysis, optional local OCR label assistance, worker/progress/cancellation, caching, confidence UI, and multi-page review.
- Use committed synthetic and representative local fixtures; do not make automated tests depend on network access.

### Milestone 5 — Hardening and release verification

- Exercise large/multi-page templates, distorted source aspect ratios, zoom changes, font changes, undo/redo, page duplicate/reorder/delete/restore, workspace reload, `.lattice` round-trip, and legacy workspace migration.
- Complete accessibility, type, lint, unit/integration, production-build, and live rendered-browser verification.
- Update `PROJECT_PLAN.md` continuously with completed work, exact verification results, and remaining steps.

## Required tests

### Pure/model tests

- Schema migration preserves existing documents byte-equivalently where fields are absent.
- Layout validation rejects invalid geometry, IDs, target references, and page mappings safely.
- Application handles current/selected/all-matching pages and maps multi-page PDF source pages correctly.
- Reapplication is idempotent.
- Authored/customized instances survive update/removal; empty unchanged instances synchronize correctly.
- Page duplication and `.lattice` import/export preserve relationships without ID collisions.
- Snap resolution covers threshold scaling, priorities, axes, baselines, Option/Alt bypass, and ties deterministically.
- Align/distribute/repeat operations produce exact geometry and stable ordering.
- Detector coordinate transforms match PNG and PDF rendering mappings.
- Fixture analysis returns expected fields within documented tolerances and does not promote known decorative lines.

### Interaction tests

- Click and drag creation both work and focus the new editor.
- Guides appear/disappear correctly and snapping remains consistent across zoom levels.
- Multi-select operations and keyboard access work.
- Background-only import never creates fields.
- Save/apply/reapply/update/detach layout flows preserve authored content.
- Multi-page designer navigation and source-page mapping work.
- Detection review accepts, rejects, edits, adds, and applies candidates.
- Progress cancellation leaves workspace state unchanged.
- Existing text formatting, lasso linking, object transforms, wrapping, templates, PDF preview, history, and storage regressions remain green.

### Acceptance verification scenarios

Run these in the live in-app browser where the automation environment can drive the required inputs. When native OS file-picker automation is unavailable or has been explicitly stopped, rendered user-upload integration tests may supply the imported-file evidence provided they exercise the same post-selection product paths; record that limitation and the exact automated coverage in `PROJECT_PLAN.md`.

1. Built-in ruled page: create one field, baseline-snap it, repeat it down the page, type, zoom, and confirm every first line remains visually aligned.
2. Dense PNG form: detect/review fields, correct at least one candidate, save, apply to several pages, reload, and verify exact persistence.
3. Fillable/vector multi-page PDF: import as writing template, map different layouts to different source pages, navigate all pages, and verify correct empty fields only.
4. Annotation-only PDF: choose background only, annotate/draw, and verify no text fields appear.
5. Reapply/update conflict: author text and move one generated field, update the layout, and verify the customized/authored box is preserved while untouched empty instances synchronize.
6. Export/import the workspace and repeat the page/application checks offline.

## Completion criteria

The feature is complete only when all of the following are evidenced in the current worktree:

- Manual creation and multi-box arrangement are fast and baseline-precise, including at non-default zoom.
- Built-in, PNG, raster PDF, vector PDF, fillable PDF, multi-page, and annotation-only workflows behave as specified.
- A confirmed layout automatically and idempotently populates every selected/matching page with correct page mapping.
- Reapplication and layout updates never silently overwrite authored or customized content.
- Automatic analysis is local, reviewable, cancellable, cached, and makes no paid or hosted API call.
- Layouts and provenance persist through reload, undo/redo, page operations, and `.lattice` export/import.
- Existing functionality has no unresolved regression.
- Focused and complete automated checks pass: production build, rendered smoke checks, all Vitest tests, TypeScript, and ESLint.
- Every acceptance scenario above has direct in-app or rendered user-upload integration evidence recorded in `PROJECT_PLAN.md`; any native automation limitation is stated explicitly.

## Completion audit — 2026-07-14

- Manual creation, baseline snapping, multi-selection, arrangement, anchored resizing, guides, measurements, and exact canonical geometry are verified at 50%, 78%, 100%, 150%, and 200% zoom.
- Built-in ruled, PNG, raster/vector/fillable PDF, multi-page PDF, and background-only annotation workflows are covered through model and rendered interaction tests.
- Current, selected, and all-matching application scopes are page-aware, idempotent, and preserve authored/customized instances; explicit current/all saved-layout PDF import scopes are also covered.
- Local analysis supports review, progress, cancellation, caching, worker termination, and source-page separation without paid or hosted services.
- Layouts and provenance survive reload, undo/redo, page duplication, schema migration, and `.lattice` export/import.
- The final working tree passes the production build, 2/2 rendered smoke checks, 126/126 Vitest tests across 13 files, `npx tsc --noEmit`, and warning-free ESLint.
- Direct in-app evidence covers save/apply, new-page instantiation, editing, and reload on a ruled template. Rendered upload integration covers PNG/PDF background-only, saved-layout current/all scopes across discovered PDF pages, and suggestion cancellation/review. Native picker automation was not rerun after the OS-level Computer Use session was explicitly stopped.

## Explicit non-goals

- Universal semantic understanding of arbitrary decorative templates without user review.
- Cloud OCR, paid form-recognition APIs, or an account requirement.
- Flattening/exporting the completed notebook as a new PDF unless separately scoped.
- Replacing the current rich-text engine, PDF renderer, workspace storage, or canonical page system.
