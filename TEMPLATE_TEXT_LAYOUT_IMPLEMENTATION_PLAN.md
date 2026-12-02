## Follow-up: general detection and measured line spacing (2026-09-07)

User review found residual upward baseline drift, missing isolated label/sign-off
rules, and adjacent writing rows left separate. Prior passing checks did not
cover all these behaviors; the five fixtures are regression examples, not the
limits of the implementation.

- [x] Measure actual browser line advance and implement Fit Lines compensation.
- [x] Detect isolated label and sign-off writing lines across size/layout variations.
- [x] Group adjacent writing rows using section topology while preserving dense grids.
- [x] Verify production auto-suggestion output and obtain Luna visual evidence.

Safari was measured advancing 44px for requested 44.9176px leading, losing
8.2584px over nine intervals. Fit Lines now measures used advance and corrects
the editor scale, first baseline, and clip height. Numeric tests cover 100 lines,
five page scales, and whole-pixel/fractional/exact browser advances.
Detector version 8 selects paired rules and compact labels before isolated
rules, including metadata near the page top. Wide split-column cells export
internal writing-rule baselines; terminal panel borders remain excluded.

Completed 2026-09-08: indexed baseline fitting preserves measured pitch when
intermediate measurements are absent. Short terminal spaces are absorbed only
when they do not contain their own measured line, without inventing text rows.
Grid classification distinguishes measured writing lanes from compact cells;
panel inset tolerances scale with image size. Native and resized regressions
cover the reported Date/Location, sign-off, notes, and decision/owner sections,
plus column-count, aspect, irregular-step, and shaded-panel variations.
The final full run passed 476 tests in 44 files, build and two server checks.
Luna's fresh Safari journal replay produced five auto-suggested fields and
confirmed all ten entered lines aligned and visible. Separate post-fix browser
checks covered zoom, explicit breaks, and wrapping. Updated geometry evidence:
`outputs/template-universality/future-fixed/accuracy.md`.

## Five-template repairs (2026-09-07)

- [x] Let measured writing rules group independently of canonical height; keep tall grid cells separate.
- [x] Repair overlapping inset-panel spans, outer boundary cells, and header handling.
- [x] Choose readable automatic text color from the local background.
- [x] Fix the inverse page-transform height calculation so the final Fit Lines row remains visible.
- [x] Verify independent geometry expectations, typed visual results, and regression checks.

Detector version 7 invalidates cached suggestions. The repaired corpus passes
26 geometry/contrast/resampling checks and all eight permanent React workflow
cases (including the five new PNGs), preserving saved colors and Fit Lines.
Full validation passed 445 tests, build, server smoke checks, TypeScript and
lint (zero errors; six existing prototype warnings). The subsequent five added
workflow cases also passed. A post-fix native planner check kept the final
written row visible. Public benchmark coverage remains 11/11, 9/9, 5/5.
Evidence: `outputs/template-universality/future-fixed/accuracy.md`.

## Five-template independent audit (2026-09-07)

Three Luna Max subagents completed numeric geometry, source-resolution visual
overlay, and React save/apply persistence checks. All five workflow cases passed,
but none is an overall placement-accuracy pass. The previous six corpus checks
were smoke tests, not proof of accurate field mapping.

Evidence and root analysis: `outputs/template-universality/future-random-audit.md`.
Remaining work: correct overlapping panel spans and missing boundary cells,
exclude printed headings, choose readable text on dark backgrounds, and verify
aspect-aware grouping with normalized/resampled inputs and live typed samples.
Detector and template files were unchanged during this audit.

## Active: Fit Lines for automatic ruled text boxes (2026-09-06)

- [x] Diagnose cumulative lower-line drift with a full 26-line sample on the supplied planner.
- [x] Persist a measured line grid and default grouped automatic writing boxes to Fit Lines.
- [x] Add Fit Lines to line-spacing controls with a reversible numeric override.
- [x] Preserve alignment across font-size changes, page proportions, reload, and layout application.
- [x] Verify first, middle, and last lines through regression tests and direct browser inspection of the supplied planner (Luna Max was unavailable at the account usage cap).

The previous two-line live samples did not establish full-box alignment. This
follow-up explicitly checks lower rows and uses detected rule positions across
the entire writing region instead of relying on a short sample.

## Unified automatic field and text-block suggestions (2026-09-06)

- [x] Replace the mandatory Individual fields / Text blocks choice with one Suggest fields flow, including template import.
- [x] Automatically group compatible nearby rows while retaining isolated fields, explicit PDF widgets, and multiline panels.
- [x] Prevent groups from crossing columns, distant gaps, or intervening fields and wider panels.
- [x] Verify the supplied planner produces six mixed regions from 37 raw detections: two merged writing blocks, two heading-aware panels, and two Month/Date review fields.
- [x] Complete fresh browser save/apply, typing, and reload acceptance for the combined flow.

Luna Max generated and visually inspected the unified detection overlay at
`outputs/template-universality/review/supplied-planner-unified-fields.png`.
The four selected regions cover 26 To Do rows, seven Priorities rows, Notes,
and Reminder; Month and Date remain separate review candidates. No manual
field creation, positioning, or grouping is used to obtain this result.

Fresh browser acceptance completed on 2026-09-06 in an isolated `localhost:3002`
Page 3. The imported source page is 612 × 792 points (Letter dimensions despite
the filename's A4 label). Importing the supplied planner through the unified `Suggest writing
fields` flow produced six automatic mixed candidates: a 26-row To Do text block,
a seven-row Priorities text block, heading-aware Notes and Reminder panel fields,
and two 73% Month/Date review fields. The untouched default selected the four
usable regions. Save/apply reported `4 fields added; 0 synchronized; 0
protected.` Multiline samples were entered into both row blocks and both panels;
all samples tracked the printed rows, the NOTES and REMINDER headings stayed
clear above the first panel line, and no clipping was visible. A browser reload
preserved the background, four fields, and every sample. No fields were added,
resized, moved, or grouped manually.

Combined verification passed the production build, 2/2 server-render smoke
checks, 397/397 tests across 38 files, TypeScript, and ESLint (zero errors,
six pre-existing navigation-trace prototype warnings).

## Future template-analysis fixture corpus (2026-09-06)

- [x] Generate five deterministic, varied background templates for future testing.
- [x] Cover portrait, landscape, square, light, dark, ruled, boxed, columnar, and mixed-row layouts.
- [x] Record source dimensions and aspect ratios in a manifest.
- [x] Add a regression smoke suite proving every fixture analyzes and supports unified text-block suggestions.
- [x] Correct day and weekday label centering against the actual grid cells after visual review.

The fixtures live under `tests/fixtures/template-analysis/future-random/` and can
be regenerated with `npm run generate:future-template-fixtures`. The focused
corpus test passes all six cases. The post-fixture full gate passed the
production build, 2/2 rendered smoke checks, and 409/409 tests across 40 files;
TypeScript and `git diff --check` also passed. ESLint remains at zero errors with
the same six pre-existing navigation-trace prototype warnings.

## Active: broader automatic template field detection (2026-09-04)

- [x] Evaluate independent authored variants and public online templates as page backgrounds.
- [x] Correct general detection failures without template-specific branches.
- [x] Verify Suggest fields, review/apply, geometry, and regression coverage.
- [x] Record measured outcomes and remaining limits.
- [x] Complete live in-app acceptance for a fresh landscape PNG background and verify proportional review/page geometry plus typed field rendering.
- [x] Complete live in-app acceptance for portrait and nonstandard-ratio imported backgrounds.
- [x] Make PDF text extraction work when `ReadableStream` has `getReader()` but no async iterator.
- [x] Recover compound dashed rules and rounded writing panels without selecting capsule headers.

The reusable detector pass completed on 2026-09-05. It adds dashed/short-gap
line tolerance, preserves partial rule remainders beside index lanes, excludes
non-text PDF widgets, and offers large flat shaded cards as explicit review
suggestions without silently selecting them. The independent authored suite
and the public evaluator cover low-contrast cards, merged and uneven grids,
dashed/dotted borders, dense ruled rows, narrow index lanes, and separated
shaded headings. The latest public run found 176 Vertex42 candidates (175
selected; 11/11 broad regions covered), 34 Adobe candidates (30 selected;
9/9 broad regions covered), and 7 Cornell candidates (2 selected; 5/5 broad
regions covered).

The post-detector public evaluator rerun on 2026-09-06 preserved those coverage
figures: Vertex42 176 candidates with 11/11 broad regions, Adobe 34 with 9/9,
and Cornell 7 with 5/5. This confirms the dashed-rule and rounded-panel changes
did not regress the independent public layouts.

The coverage metric is geometric and uses exact union area plus a contained
candidate or repeated-row evidence. It is not a universal semantic guarantee:
OCR is not required, and borderless blank areas or isolated decorative marks
can be ambiguous. Such candidates remain review-only so the user can accept,
reject, or adjust them before applying a layout. The public source list and
generated JSON report are maintained at
`tests/fixtures/template-analysis/PUBLIC_SOURCES.md` and
`outputs/template-universality/public-template-analysis.json` respectively.

The live landscape pass imported a 1584 × 1224 PNG, rendered the page at 820 ×
633.64, and rendered the designer surface at 410 × 316.82. Thirty suggested
fields were saved/applied, four samples were typed and visibly aligned, and
reload preserved the ratio, fields, and text. The portrait/nonstandard follow-up
completed on 2026-09-06 in the local browser: Cornell PNG 1190 × 1685 rendered
as 639.6 × 905.65 at runtime and 410 × 580.54 in the designer; the 1000 × 1000
authored PNG rendered as 639.6 × 639.6 at runtime and 410 × 410 in the designer;
the Cornell PDF rendered from a 1606 × 2273 PDF.js canvas as 639.6 × 905.21.
The checks saved/applied 2, 5, and 2 fields respectively, typed multiline
samples without visible clipping, and preserved backgrounds, geometry, fields,
and text after reload.

The final gate after the designer transform passed the production build, 2/2
rendered smoke checks, and 384/384 Vitest tests across 36 files. TypeScript and
`git diff --check` passed; ESLint reported zero errors and the same six
pre-existing navigation-trace warnings.

On 2026-09-06, the PDF analysis path gained a reader-based text-content helper.
It consumes every PDF.js text chunk through `getReader().read()`, releases the
reader lock in all outcomes, and cancels the reader when analysis is aborted.
Pure XFA pages and minimal legacy page doubles retain the `getTextContent()`
fallback. Regression coverage includes multi-chunk reader-only streams, read
failures, cancellation, and the full `analyzePdfTemplate` integration path. Verification passed the production build,
2/2 rendered smoke checks, 389/389 tests across 37 files, TypeScript, and
ESLint (zero errors; six existing prototype warnings).

The supplied `White Grey Minimalist Simple To Do List Planner - A4.pdf` was
then imported in a fresh `localhost:3002` notebook on 2026-09-06. PDF analysis
completed against its actual 612 × 792-point first page (Letter dimensions;
the filename says A4), and Suggest fields returned 33 raster candidates. The
untouched default kept 31 fields (29 at 90% and two at 78%) and left two 73%
header candidates unaccepted. The accepted fields avoided the large NOTES and
REMINDER cards; save/apply added 31 fields, and reload preserved the background,
layout, `Call dentist`, and `Ship draft`. Visual review still found capsule or
header border detections and uncovered top left dashed rows, so the result is a
useful live regression and a documented accuracy gap, not a universal pass.

The post-fix raster harness on the same rendered planner image now returns 37
geometric candidates: 26 To Do rows, 7 Priorities rows, 2 Month/Date fields,
and 2 rounded writing panels. Thirty-five are selected by default; the two
Month/Date rules remain review candidates. Compound dash periods are recovered
through periodic gap evidence, rounded panels are recognized from paired edges
and long side runs, and labeled capsule edges are suppressed only when curved
end evidence and interior printed marks agree. Multi-scale authored regressions
cover these signals. The raw 37-candidate browser view was followed by the
unified mixed-flow acceptance recorded at the top of this plan; that pass used
the automatic four-region selection and confirmed panel heading clearance after
reload.

The detector cache version advanced to 5 on 2026-09-06. Newly recovered rounded
panels retain their outer border geometry while measuring a printed heading band
near the top and increasing only the field's top padding, so typed text begins
below labels such as panel headings. Existing rectangular cells keep their
pixel-exact geometry and typography behavior. An independent side-by-side
rounded-panel fixture with different dimensions and corner radii verifies the
same clearance rule.

# Template-aware text layout implementation plan

## Active extension: selectable repeated-row text blocks

- [x] Define repeated-row compatibility using shared column edges, stable vertical pitch, and a minimum three-row run
- [x] Expose Individual fields and Text blocks before local analysis review
- [x] Convert compatible suggestion runs into fixed multiline blocks with measured line spacing
- [x] Preserve raw individual suggestions as the default and leave isolated/irregular fields unchanged
- [x] Verify exact three-block grouping for the supplied planner: 16 Hourly, 16 To Do, and 14 Daily rows
- [x] Verify realistic multiline typing, baseline alignment, overflow behavior, save/apply/reload, and browser zoom

This mode is an alternate interpretation of the same local detector output,
not a second detector. Individual fields suit forms, checklists, and tabbed
entry. Text blocks suit ruled journals and planners where Enter should advance
to the next printed row. Grouping remains deterministic and reviewable; saved
layouts retain ordinary canonical field geometry.

Completed on 2026-08-10. The selector is present in both import-time and active
page suggestion flows. The real planner groups to exactly three reviewed
fields, the simple ruled template groups to one field, and deliberately
ambiguous dense/irregular fixtures stay unmerged. Grouped layouts survive
save, apply, reapply, and reload without changing their canonical geometry.

The in-app acceptance pass entered 16 real hourly lines, 16 real to-do lines,
and 14 journal entries. Every text row tracked its printed line at 50%, 78%,
100%, 150%, and 200% zoom, with no clipping state or persistence loss. The
saved browser layout was updated to v2 with the final-row descender allowance.
The final build, 325-test suite, TypeScript, lint, and real-fixture overlay
rendering all passed.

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

### Rendered text-fit follow-up (completed 2026-08-10)

The exact geometry detector can place a field correctly while the rich-text
content inside that fixed rectangle still clips. Live planner typing exposed
that the generic text-block border/padding plus the earlier 17px, 1.6-leading,
8px-vertical-padding defaults exceed the usable height of the planner's short
rows. The follow-up must centralize the usable-height calculation, make
single-line fields non-wrapping, fit automatic typography without changing the
field rectangle, surface physically impossible content instead of silently
losing it, and render designer previews through the same contract as notebook
instances. Authored HTML and customized geometry remain protected.

The completed implementation derives new field typography from the nested
editor's usable height, makes automatic fixed fields shrink rather than clip,
uniformly scales their padding, prevents single-line descendants from creating
anonymous wrapped rows, and remeasures after font/viewport/content changes.
The designer uses the same static first-line fit guard and visibly flags an
impossible custom style. Exact legacy automatic defaults upgrade on load only
when the instance still matches its stored snapshot; authored HTML remains
unchanged and customized instances are skipped.

The real planner retained 46 exact rectangles and seven authored values with
zero horizontal or vertical overflow at 50/78/100/150/200% zoom and after
reload. Focused text/layout/planner coverage passed 127/127 before the final
gate; final verification passed the production build, 2/2 rendered smoke
checks, 322/322 Vitest tests across 28 files, TypeScript, and the real-template
overlay generator. ESLint has zero errors and six pre-existing warnings in the
isolated navigation-trace prototype.

### Exact visual-geometry hardening (completed 2026-08-10)

The earlier synthetic raster tests are necessary but not sufficient for an
exact imported-template match. The detector and acceptance suite must also:

- preserve every meaningful horizontal and vertical run on a scanline instead
  of keeping only the longest segment;
- support page-edge/full-span rules, adjacent writing regions, partial-height
  dividers, merged rows, line thickness, antialiasing, color, and small gaps;
- infer bounded cells from the local line topology of each row band rather than
  assuming one global left/right rectangle;
- compare detected and annotated rectangles in source-pixel space, requiring
  zero missing fields, zero extras, and no more than one pixel of error on any
  edge for the controlled fixtures;
- cover simple underline/box/ruled/table fixtures and the supplied mixed planner
  topology (hourly, to-do, and daily writing regions) at multiple raster scales;
- render a diagnostic overlay so geometry failures are visually inspectable in
  addition to being numerically asserted.

Implementation and focused acceptance evidence now satisfy those detector
requirements. The exact supplied 1920 × 2160 PNG is a committed fixture and
returns 46/46 annotated fields with no extras. Simple ruled, merged-cell,
dense 16-column, colored/antialiased, and real fillable/vector PDF fixtures use
the same strict comparison. Original and 1440 × 1620, 1244 × 1400, and
960 × 1080 resamples retain equivalent canonical geometry.

The end-to-end acceptance boundary also includes the rendered field instance,
not just the designer overlay. Layout-backed text blocks explicitly retain
their saved minimum height, never auto-grow past a fixed template rectangle,
and use clipped overflow for new automatic suggestions. The notebook page
frame is an outline rather than a layout-affecting border, so the stretched
bitmap and its 820 × 1060 field coordinate space share the exact same origin.
Live import, review, save, apply, IndexedDB reload, and 50/78/100/150/200%
zoom checks retained all 46 fields; worst edge error was 0.025 screen pixels
at 200%, attributable only to browser subpixel rounding.

The exact-match fixtures and live workflow pass. The final repository gate also
passes: production build, 2/2 rendered smoke checks, 319/319 Vitest tests across
28 files, TypeScript, and `git diff --check`. ESLint reports zero errors and the
same six pre-existing unused-variable warnings in the isolated navigation-trace
prototype.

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

## Exact visual-geometry completion audit — 2026-08-10

- The user's original 1920 × 2160 planner is committed byte-for-byte with its
  SHA-256 checksum asserted. Production analysis returns exactly 46 intended
  fields: 16 hourly, 16 to-do, and 14 daily, with zero missing fields, zero
  extras, and line-centered source edges inside the strict fixture tolerance.
- The permanent real-template pack covers simple rules, merged boxes, a dense
  16-column grid, colored/antialiased rules, the complex planner, and a real
  fillable/vector PDF. Synthetic contracts separately exercise broken strokes,
  page edges, T-junctions, top-of-page writing rows, and resampling invariance.
- The planner passes at its original resolution and at 1440 × 1620,
  1244 × 1400, and 960 × 1080 with equivalent canonical geometry. Diagnostic
  overlays are regenerated by `npm run test:template-visual` and fail on any
  missing or unexpected field.
- Live browser verification used the real file chooser and production worker,
  reviewed all 46 suggestions, saved and applied the layout, then reloaded the
  46 instances from IndexedDB without drift or duplication. Measurements at
  50%, 78%, 100%, 150%, and 200% zoom showed a maximum 0.025-screen-pixel edge
  discrepancy, attributable to subpixel rounding.
- End-to-end inspection exposed and corrected two render-path defects that
  detector-only tests could not catch: the generic 60px text minimum/auto-grow
  no longer expands fixed template fields, and the page border no longer shifts
  the bitmap origin away from the canonical field origin.
- Final verification passed the production build, 2/2 rendered smoke checks,
  319/319 Vitest tests across 28 files, TypeScript, and `git diff --check`.
  ESLint has zero errors; its six warnings predate this work and remain isolated
  to the navigation-trace prototype.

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
- Flattening/exporting the completed notebook as a new PDF within this template-analysis project; notebook PDF export is tracked as a separate product feature in `PROJECT_PLAN.md`.
- Replacing the current rich-text engine, PDF renderer, workspace storage, or canonical page system.
