## Tab indentation for bullet and numbered lists — 2026-10-29

- [x] Add Tab to nest list rows and Shift+Tab to move them back out, retaining text, formatting, and caret position.
- [x] Verify nested continuation, selections, saving, undo/redo, and normal Tab behavior outside lists.
- [x] Publish only this list-editing fix over hosted version 55, preserving unrelated main-folder work and the public audience.

Tab and Shift+Tab now change real list nesting, retaining caret/range and inline
formatting. First-row indentation uses a markerless structural parent instead
of a visible empty bullet. Nested list markers distinguish levels, Enter
continues the active level, and Enter on an empty point moves it outward while
preserving child points and numbered-list counters. Ordinary Tab navigation
outside lists remains available.

Chrome verified bullet and numbered nesting, continued typing, Shift+Tab,
empty-point Enter behavior, and reload persistence in a fresh local notebook.
The main folder passed 162 focused tests and TypeScript, followed by 75 focused
checks and TypeScript after the final empty-row corrections. The clean release
passed the production build, both rendered-page checks, all 405 tests in 34
files, TypeScript, and lint (zero errors; six existing prototype warnings).
Initial import/navigation test failures did not recur in isolated and full
reruns; no unrelated source was changed.

Published successfully as version 56 on 2026-10-29 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.
Source commit: `e9591075e0008913c6af49f0b2b720b3a697b7a9`.
Only list editing, its 30 added regression cases, and scoped plan records were
published. No work remains for this fix; unrelated main-folder work remains
uncommitted.

## Two-stage Escape while editing text — 2026-10-28

- [x] Hide the text box highlight and transform controls on the first Escape while preserving editing, caret, and history.
- [x] Restore the highlight when clicking inside the same editor; retain full editing exit on the second Escape.
- [x] Verify typing, caret/range preservation, re-highlighting, dialog priority, and notebook/canvas behavior.
- [x] Publish only this refinement over hosted version 54, preserving unrelated main-folder edits and the public audience.

The text box's visual highlight is now independent of its focused editor state.
The first Escape leaves text editing active; the second uses the version 54
caret/focus cleanup. A click, focus change, or complete selection reset restores
normal box highlighting. Hidden highlights also override linked-box and dark
theme styling. Escape dialog dismissal cannot restore stale editor focus.

Chrome confirmed the two stages and click-to-rehighlight behavior in canvas and
notebook views, including dark mode and a native text selection. The main folder
passed 137 focused tests and TypeScript; the final 12 Escape regressions and
TypeScript also passed after the theme/dialog hardening. The clean release
passed the production build, both rendered-page checks, all 375 tests in 32
files, TypeScript, and lint (zero errors; six existing prototype warnings).
Published successfully as version 55 on 2026-10-28 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.
Source commit: `cd385fa5b8fe711e3263603b05c384d324ed7c57`.
Only the two-stage Escape refinement, its regression updates, and scoped plan
records were published. No work remains for this refinement; unrelated
main-folder work remains uncommitted.

## Escape releases text editing and restores tool shortcuts — 2026-10-28

- [x] Clear the browser caret/highlight and pending editor selection restore when Escape resets the page selection.
- [x] Verify Escape → Escape → L in notebook and canvas modes, preserving text, saved edits, and undo.
- [x] Publish only this fix over hosted version 53, preserving unrelated main-folder edits and the public audience.

Escape now transfers focus to the active notebook page or canvas without
scrolling, clears the browser selection, and cancels stale editor selection
restoration. Deferred list caret updates stop after blur. Chrome acceptance
confirmed Escape → Escape → L activates lasso from a caret and a text highlight
without changing the text. Regression coverage also exercises continuous-page
notebooks, link-dialog dismissal, saving, undo, and deliberate re-entry to editing.

Validation: all 134 focused main-folder tests and TypeScript passed. The clean
release copy passed the production build, both rendered-page checks, all 372
tests in 32 files, TypeScript, and lint (zero errors; six existing prototype
warnings).

Published successfully as version 54 on 2026-10-28 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.
Source commit: `ede56f1a848fe3c697700594ad96c669defd5c2e`.
Only the Escape/focus fix, its nine regressions, and the scoped plan record were
published. No work remains for this fix; unrelated main-folder work remains
uncommitted.

## Line-spacing overflow fix transfer and publication — 2026-09-18

- [x] Transfer only the typography-triggered overflow measurement and its two regressions into this main folder, preserving unrelated edits.
- [x] Main-folder focused tests and TypeScript pass; the clean hosted-source copy passes its production build, both rendered checks, 363 tests, TypeScript, and lint (zero errors, six existing warnings).
- [x] Publish the fix without unrelated main-folder/worktree changes; preserve the existing public audience.

The publication copy starts from hosted version 52 and includes only the
line-spacing fix, its regressions, and this scoped completion record.

Published successfully as version 53 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site` on 2026-09-18.
Source commit: `d3f4029a31857808e66bd0662c69586f1664fa8a`.
Unrelated main-folder edits remain uncommitted and were not published.

## Writing layout workflow redesign (2026-09-08)

- [x] Compare guided recipe, unified studio, and saved-layout library concepts.
- [x] Reduce the editing workflow to Library → Design and review → Apply.
- [x] Place automatic suggestion review inside Design instead of a separate tab.
- [x] Generate and retain the Apply visualization with sample writing and scope.
- [ ] Build and test the code-native interactive prototype.

The original Library and Layout Studio concepts remain the visual references;
their later flow variants were discarded after review because they were visually
weaker. The retained Apply image is in
`design-concepts/writing-layout-menu/simplified-flow/`. Apply shows temporary
sample text, target-page scope, and impact counts; Design owns suggestion review,
field editing, grouping, and Fit Lines.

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
- [x] Keep PDF text extraction compatible with browsers that expose `ReadableStream.getReader()` without async iteration.
- [x] Recover compound dashed rules and rounded writing panels without selecting capsule headers.
- [x] Preserve printed panel headings with automatic top padding and invalidate cached detector results after geometry changes.

Automated universality coverage completed on 2026-09-05. The detector now combines
topology-aware line/cell extraction with conservative shaded-region suggestions,
keeps PDF text widgets while excluding checkbox/signature/choice widgets, and
retains isolated or shaded candidates as review-only when their semantics are
ambiguous. The committed raster/PDF fixture suite and three independent public
PDF pages are covered by focused regressions and a reproducible evaluator. The public
benchmark reports 176 candidates for Vertex42 (175 selected by default,
11/11 broad regions covered), 34 candidates for Adobe (30 selected, 9/9 broad
regions covered), and 7 candidates for Cornell (2 selected, 5/5 broad regions
covered). Coverage includes review-only
shaded areas; it does not imply OCR-level semantic understanding. Borderless
plain areas and isolated decorative rules still require review or manual layout.

The post-detector public evaluator rerun on 2026-09-06 preserved those coverage
figures: Vertex42 176 candidates with 11/11 broad regions, Adobe 34 with 9/9,
and Cornell 7 with 5/5. This confirms the dashed-rule and rounded-panel changes
did not regress the independent public layouts.

The live landscape pass imported a 1584 × 1224 PNG, rendered the notebook page
at 820 × 633.64, and rendered the writing-layout review surface at 410 ×
316.82. It saved and applied 30 fields, accepted four typed samples, and
preserved the ratio, fields, and text after reload. The remaining live checks
completed on 2026-09-06 in a fresh local test notebook: portrait Cornell PNG
1190 × 1685 rendered 639.6 × 905.65 at runtime and 410 × 580.54 in the
designer; square authored PNG 1000 × 1000 rendered 639.6 × 639.6 and 410 ×
410; portrait Cornell PDF rendered from a 1606 × 2273 canvas as 639.6 × 905.21.
The runs saved/applied 2, 5, and 2 fields, typed multiline samples with no
visible clipping, and preserved geometry, fields, backgrounds, and text after
reload. The earlier locked-host result remains historical context in the
aspect-ratio plan.

The final gate after the designer transform passed `npm test`: production build,
2/2 rendered smoke checks, and 384/384 Vitest tests across 36 files. `npx tsc
--noEmit`, `git diff --check`, and ESLint also passed; ESLint reported zero
errors and the same six pre-existing navigation-trace warnings.

On 2026-09-06, PDF template analysis stopped calling PDF.js `getTextContent()`
on ordinary pages because PDF.js implements that method with `for await` over a
`ReadableStream`. It now consumes `streamTextContent()` through `getReader()`
and releases the reader lock on completion or failure, cancels it on analysis
abort, and preserves the `getTextContent()` path for pure XFA pages and legacy
page doubles. Focused integration coverage exercises a multi-chunk reader-only
stream and confirms the compatibility path is bypassed. Verification passed the production build,
2/2 rendered smoke checks, 389/389 tests across 37 files, TypeScript, and
ESLint (zero errors; six existing prototype warnings).

Live PDF acceptance on 2026-09-06 used the supplied
`White Grey Minimalist Simple To Do List Planner - A4.pdf` in an isolated
`localhost:3002` notebook. Its actual source page is 612 × 792 points despite
the A4 filename, so it shares the canonical 820 × 1060 ratio. Suggest fields
produced 33 raster candidates; the untouched default accepted 31 (29 at 90%
and two at 78%) and left two 73% header rules for review. Applying the saved
layout added 31 fields, kept the NOTES and REMINDER cards background-only, and
reload preserved the imported background, the layout, and typed samples
`Call dentist` and `Ship draft`. The live screenshot records remaining limits:
some capsule/header border rules were accepted and the first visible left
dashed rows were uncovered, so arbitrary-template semantic accuracy still
requires review.

The post-fix raster harness on the same rendered planner image now returns 37
geometric candidates: 26 To Do rows, 7 Priorities rows, 2 Month/Date fields,
and the 2 rounded Notes/Reminder panels. Thirty-five are selected by default;
the Month/Date rules remain review candidates. The capsule headings and panel
border fragments are excluded. Multi-scale authored regressions cover the same
compound dash pattern, rounded panels, and capsule-header exclusion. The raw
37-candidate browser view was followed by the unified mixed-flow acceptance
recorded at the top of this plan; that pass used the automatic four-region
selection and confirmed panel heading clearance after reload.

The detector cache version advanced to 5 on 2026-09-06. Newly recovered rounded
panels retain their outer border geometry while measuring a printed heading band
near the top and increasing only the field's top padding, so typed text begins
below labels such as panel headings. Existing rectangular cells keep their
pixel-exact geometry and typography behavior. An independent side-by-side
rounded-panel fixture with different dimensions and corner radii verifies the
same clearance rule.

# Lattice V1 project plan

## Current work: continuous-scroll page formatting inheritance

- [x] Generate an overscroll-created page through the same layout-copy path as the page-preview duplicate control
- [x] Retain the final page's built-in or imported surface and text-box formatting while clearing authored body content and objects
- [x] Add a focused continuous-scroll regression covering imported-template metadata and text formatting
- [x] Complete focused, full-suite, production-build, and lint verification
- [ ] Merge the verified change into `main` and publish it to the existing public site

Continuous-scroll page generation now copies the final page's formatting rather
than creating a fresh page from only its built-in template. The behavior matches
the page-preview copy action: surface metadata, writing-box geometry, typography,
and wrapping settings carry forward, while body content, drawings, attachments,
and regions do not. Verification passed on 2026-09-04 with the focused
continuous-scroll regression, production build, both rendered checks, all 361
Vitest tests across 31 files, and ESLint with zero errors plus the same six
pre-existing navigation-trace prototype warnings.

## Current work: page-preview rail proximity correction

- [x] Measure page-preview proximity from the visible thumbnails and navigation controls rather than the full positioning box
- [x] Preserve separate reveal and hide hysteresis for horizontal and vertical pointer movement
- [x] Add a regression for a pointer far across the unused filmstrip positioning area
- [x] Complete focused, full-suite, production-build, and lint verification
- [x] Publish the verified update to the existing public site

Implemented on 2026-09-04. The notebook filmstrip's absolutely positioned shell
can span most of the workspace even when its thumbnails and controls occupy only
the left side. Proximity now uses the union of those visible child regions, so a
pointer crossing the unused shell no longer keeps the page previews open. The
reviewed update preserves the existing 44px reveal radius, 8px horizontal hide
margin, and 20px vertical hide margin, and removes the competing workspace-level
filmstrip calculation. Verification passes with the focused workspace suite,
the production build and rendered checks, all 361 Vitest tests, and ESLint with
zero errors plus the same six pre-existing navigation-trace prototype warnings.

Published as public Sites version 48 on 2026-09-04 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: responsive notebook centering and PDF export

- [x] Center single-page and continuous notebook sheets across wide, narrow, tall, and short window shapes without hiding the page's leading edge when horizontal scrolling is required
- [x] Add an Export note as PDF control to Page Settings > Properties
- [x] Print every notebook page at canonical page geometry with authored backgrounds, text, drawings, shapes, images, and PDF material preserved where the browser can render it
- [x] Add focused interaction and rendered-style regressions
- [x] Complete type, lint, production-build, and full-suite verification
- [x] Publish the verified update to the existing public site after approval

This separately scoped PDF export uses the browser's native print pipeline,
with one canonical notebook sheet per output page. It does not mutate the note,
change the current page, or require continuous scrolling to be enabled.

Implemented on 2026-09-03. Notebook gutters now derive from the page's scaled
width and retain a minimum 18px leading edge when the page overflows, while the
old unscaled minimum-width and narrow-screen left offset are removed. The PDF
control prepares a non-mutating snapshot of every notebook page, waits for
fonts, images, and PDF canvases, and opens the native print dialog with exact
820×1060 page breaks. Focused interaction and rendered-style checks, TypeScript,
the production build, both server-render checks, and all 361 Vitest tests across
31 files pass. ESLint reports zero errors and the same six pre-existing unused-
variable warnings in the retained navigation-trace prototype.

Published as public Sites version 47 on 2026-09-03 at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: overscroll page creation

- [x] Require a deliberate downward overscroll burst at the true end of a continuous notebook
- [x] Show bottom-center progress and success animation while the gesture charges
- [x] Create exactly one distinct page per inertial gesture and reveal it smoothly
- [x] Preserve ordinary scrolling, wheel zoom, single-page notebooks, and page templates
- [x] Complete full regression and production verification
- [ ] Publish the verified update to the existing public site

Continuous notebooks now turn extra downward momentum at the document end into
an explicit page-creation gesture. A compact circular indicator fills only while
the user continues scrolling within a short window; reaching the threshold adds
one new page using the final sheet's built-in template. A gesture lock prevents
trackpad inertia or repeated wheel events from creating a run of accidental pages.
Verification passed on 2026-09-03 with the production build, both rendered
server checks, all 360 Vitest tests across 31 files, TypeScript, and ESLint with
zero errors plus the same six pre-existing navigation-trace prototype warnings.
Follow-up testing clarified that a flick used to reach the bottom must never
count as page-creation intent. Eligibility is now fixed when each wheel gesture
begins: a gesture that starts above the end remains ignored through its full
inertial tail, and only a separate downward gesture begun at the bottom charges
the indicator.
The bottom state now arms itself 90ms after wheel activity stops. This keeps the
inertial tail blocked but ensures the first deliberate overscroll after arriving
at the end—not a second attempt—starts filling the page-creation indicator.
Because macOS may keep the scrollbar visible while it emits a decaying momentum
tail, the detector also recognizes the rising delta pattern of a fresh touchpad
gesture. This lets the first renewed overscroll charge immediately without
waiting for scrollbar auto-hide, while the monotonically decaying tail remains
ineligible.
The success label now remains mounted until the indicator's fade completes, so
the pull instruction no longer flashes for a split second after "New page added."
The charge threshold was reduced from 260 to 234 normalized scroll units, making
the deliberate overscroll gesture 10% more sensitive without changing its
bottom-only eligibility or one-page-per-gesture safeguards.
The one-page gesture lock now releases explicitly when the success animation
finishes instead of depending on a future wheel-event gap. This prevents tiny
macOS momentum events from leaving page creation stuck until the user scrolls
up. After momentum has visibly decayed, one strong renewed delta can also arm a
fresh overscroll immediately; gentle tail fluctuations remain ignored.

## Current work: continuous page scrolling

- [x] Add a durable, backward-compatible continuous-scroll note property in Page Settings
- [x] Stack distinct notebook pages vertically with visible Google Docs-style separation
- [x] Keep page boundaries, active-page editing, navigation, zoom, and ordinary single-page view working
- [x] Add focused model, persistence, interaction, and rendered-style regressions
- [x] Complete full regression and build verification
- [x] Merge the reviewed feature into `main`
- [x] Publish the verified merge to the existing public site

Continuous scrolling will be opt-in from Page Settings > Properties. Enabled
notes will show their existing fixed-size pages in one vertical document view,
with a visible gap and independent page surfaces matching Google Docs. Page
records and boundaries remain intact for future PDF export, while Canvas mode
and the existing one-page-at-a-time notebook view remain unchanged.

Implemented on 2026-09-02. Scrolling promotes the page nearest the viewport
center to the active editable sheet; inactive sheets remain faithful previews,
and clicking a preview activates it without merging page data. Page overview,
filmstrip, previous/next controls, zoom, native templates, imported image/PDF
backgrounds, dark pages, save/reload, and portable workspace transfer retain
their existing behavior. Verification passed with a production build, both
rendered-server checks, all 357 Vitest tests across 31 files, TypeScript,
`git diff --check`, and ESLint with zero errors plus the same six pre-existing
unused-variable warnings in the retained navigation-trace prototype.

Follow-up on 2026-09-02 tightened the page-preview rail's proximity hysteresis:
it reveals within 44px, hides vertically beyond 20px, and hides laterally
beyond 8px. A document-level pointer sensor keeps lateral dismissal working
even after the cursor leaves the editor surface. Focused coverage covers both
near-miss suppression and prompt dismissal. The reviewed feature was merged to
`main` on 2026-09-02 and published as Sites version 39 to the existing public
Lattice URL.

## Current work: caret-first editing inside linked text

- [x] Preserve single-click link activation while a text box is in passive reading mode
- [x] Make pointer gestures that begin in edit mode place the caret without opening the link
- [x] Show a text cursor over linked words while their text box is being edited
- [x] Add focused interaction coverage and complete full regression verification
- [x] Stage the verified revision for publication
- [x] Publish the verified update to the existing public site

Linked words now distinguish the mode present when a pointer gesture begins.
Passive reading gestures still follow their destination, even if focusing the
editor rerenders it before the click completes. Gestures that begin while the
text box is already being edited keep the browser's native character-level
caret placement and do not start a link preview or navigate away.
Verification completed on 2026-08-23: the production build, both rendered-server
checks, all 355 Vitest tests across 31 files, TypeScript, and ESLint with zero
errors plus the same six pre-existing unused-variable warnings in the retained
navigation-trace prototype pass. The local site responds successfully on its
exact development URL and is ready to stage for the existing hosted project.
The user approved public publication on 2026-08-23, and this verified revision
is the version published to the existing Lattice site.

## Current work: dark standalone file previews and PDF fit controls

- [x] Keep PDF and image content in its original colors while darkening viewer chrome
- [x] Add explicit Fit width and Whole page modes to the standalone PDF viewer
- [x] Group Fit width and Whole page immediately beside the PDF zoom controls
- [x] Preserve manual zoom, pinch zoom, paging, and reset behavior
- [x] Add focused interaction and rendered-style regressions
- [x] Complete full regression and build verification
- [x] Publish the verified update to the existing public site

Standalone PDF and image viewers now use graphite headers, surrounding surfaces,
pagers, menus, and controls in application dark mode while leaving document and
image pixels untouched. PDF viewing starts in Whole page mode, can switch to a
scrollable width-fitted reading view, and returns to Whole page when its zoom is
reset. Manual zoom continues to enter a custom view without changing saved files.
Verification completed on 2026-08-23: the production build, both rendered-server
checks, all 354 Vitest tests across 31 files, TypeScript, and ESLint with zero
errors plus the same six pre-existing unused-variable warnings in the retained
navigation-trace prototype pass. The user approved public publication on
2026-08-23, and this verified revision is served by the existing Lattice site.
A same-day layout follow-up moves the fit-mode group immediately left of the
zoom group so all view controls read as one bottom-right cluster.

## Current work: material import in the workspace menu

- [x] Add an Import material action to the hamburger workspace menu
- [x] Route menu imports to standalone file records in Imported Material
- [x] Add focused interaction coverage for picker invocation and menu dismissal
- [x] Complete full regression and build verification
- [x] Publish the verified update to the existing public site

The hamburger menu now exposes a standalone, unrestricted file picker that
creates file records in Imported Material regardless of which note or dashboard
surface is open. These imports do not become notebook elements or enter the
notebook template/placement flow. Running the action closes the workspace menu
before opening the native file picker. Verification completed on 2026-08-23:
the production build, both rendered-server checks, all 354 Vitest tests across
31 files, TypeScript, and ESLint with zero errors plus the same six pre-existing
unused-variable warnings in the navigation-trace prototype pass. The user
approved public republication, and this verified revision is served by the
existing Lattice site.

## Current work: compact paths, text alignment, and snug text boxes

- [x] Give one-station Path Traces a compact presentation without empty lane chrome
- [x] Add left, center, and right text alignment to the floating toolbar
- [x] Add text alignment to full/shortened toolbar settings and previews
- [x] Make rotated resizing follow the text box's local axes
- [x] Lower only the text-box size floor and tighten padding for compact boxes
- [x] Complete focused, full-suite, and live-browser verification

One-station traces now omit the redundant lane-heading strip and use a narrower,
content-sized shell. Every trace depth keeps deliberately generous vertical
margins, especially beneath the final station row, and the Location and
Connections headers are 20% larger while their glyphs share the exact x-axes
of their rail nodes below.
The formatting toolbar exposes one segmented alignment control backed by the
existing durable block alignment field; settings treat it as one configurable
control and migrate existing saved full-toolbar configurations once. Text boxes
can shrink below the media/shape minimum, use tighter padding only at compact
heights, and interpret resize movement in their rotated local axes so diagonal
boxes can be fitted around small text and moved nearer page corners.

Verification completed on 2026-08-22: TypeScript, the production build, both
rendered server checks, all 353 Vitest tests across 31 files, and ESLint with
zero errors pass. The rotated-resize regression confirms text can reach a
40×32px floor while shapes and media retain 80×60px. Live dark-mode browser
inspection confirmed the compact one-station panel, the working alignment
segment, and the enabled Text alignment entry and preview in Toolbar settings.

## Current work: clear-workspace dialog dark mode

- [x] Replace the light destructive icon and warning surfaces in dark mode
- [x] Preserve the dialog's destructive hierarchy with dark red semantic accents
- [x] Complete focused regression and live-browser verification

The dialog shell already followed the application dark palette, but the
clear-workspace-specific icon, warning card, and error state retained their
light-theme pink and white surfaces. Dark-theme overrides now use graphite and
muted red surfaces with brighter semantic foregrounds, while the neutral
actions continue to share the standard dark button treatment.

Verification completed on 2026-08-22: the focused rendered-style contract and
clear-workspace interaction test, TypeScript, ESLint with zero errors, the
production build, and `git diff --check` pass. Live browser inspection confirmed
the modal, icon tile, warning card, neutral actions, and destructive action all
resolve to coordinated dark-mode surfaces and readable foreground colors.

## Current work: repair Path Traces rail layout

- [x] Reproduce the reported four-station trace in the user's live Safari tab
- [x] Remove the retired connector pseudo-element from the production rail bridge
- [x] Let single-trail panels size to their content while retaining the viewport cap
- [x] Add focused CSS-contract regressions
- [x] Complete type, lint, build, regression, and live-browser verification

The production rail's absolutely positioned transfer bridge still inherited a
pseudo-element from the retired row-grid renderer. Because that legacy line
used negative grid-column offsets, it expanded across the full panel and cut
through the third station in a mixed saved-link/filesystem trace. The mechanical
SVG is now the only connector renderer. Single-trail panels also use their
content height instead of reserving the full 700px cap, removing the large empty
area below short traces while preserving the existing maximum height and
scrolling behavior for long traces.

Verification completed on 2026-08-22: the production build, both rendered
server checks, all 349 Vitest tests across 31 files, TypeScript, ESLint with
zero errors, and `git diff --check` pass. Live Safari verification used the
exact reported `Smack → unavailable Start writing… → New Notes → Start
writing…` trace and confirmed that the stray full-width rule is gone, both
transfer pills remain in place, and the panel closes immediately after the
provenance message. A separate one-station browser check confirmed content-sized
height remains active below the existing 700px cap.

## Current work: linked-note naming defaults with independent editing

- [x] Initialize link-created notes with the selected text as both the note name and first page name
- [x] Expose independent Note name and Page name controls in Page Settings > Properties
- [x] Preserve existing note/page data and protect manually renamed notes from automatic relabeling
- [x] Complete focused regression and build verification
- [x] Publish the verified linked-note naming update to the existing public site

Link-created notebook notes now use the selected source phrase for both their
note name and initial page name. Properties edits continue to target the note
or active page independently, so either default can be changed later; existing
serialized titles are not migrated.
The note-name field supports clearing and retyping before committing on blur or
Enter, while an empty commit restores the durable current name. Verification
completed on 2026-08-22: the production build, both rendered-server checks, all
353 Vitest tests across 31 files, TypeScript, and ESLint with zero errors plus
the same six pre-existing unused-variable warnings in the navigation-trace
prototype pass. The user approved public publication on 2026-08-22, and this
verified revision is the release served by the existing Lattice site.

## Current work: native notebook pages in dark mode

- [x] Give native authored pages a distinct graphite sheet in dark mode
- [x] Adapt default text, guides, callouts, selection, caret, shapes, and black strokes for contrast
- [x] Keep linked objects blue without mutating saved drawing or shape colors
- [x] Preserve imported image and PDF page surfaces in their source colors
- [x] Mirror native dark pages in sidebar and filmstrip previews
- [x] Add focused theme-scope regressions and complete build verification

Native notebook pages now use a `#1b1e23` graphite surface inside the darker
workspace, with a subtle outline and shadow so the page remains visually
distinct. Default title and body text become soft white, template guides and
editing states use restrained dark-mode contrast, and default black or near-black
drawing strokes and shape outlines render soft white only on the dark sheet. Persisted
workspace colors remain unchanged, custom-colored marks remain authored, and
lasso-linked objects retain the semantic blue treatment. Imported PNG and PDF
page backgrounds continue to use their original source appearance. Native page
thumbnails and filmstrip previews mirror the dark sheet; imported-page previews
remain unchanged. Production build, the full 348-test Vitest suite, the rendered
source contract, and live computed-style and visual checks pass on 2026-08-17.

## Current work: clarify duplicate note and page titles

- [x] Preserve separate note and page levels in the directory bar
- [x] Replace an exactly repeated page title with its live `Page N` ordinal
- [x] Keep distinct custom page titles unchanged and expose the full page title accessibly
- [x] Run focused interaction, type, lint, build, and full-suite verification

The directory bar continues to show both the current note and current page as
separate location levels. When those two titles are identical, the blue page
segment now shows its current ordinal instead of repeating the same text, for
example `Start writing… / Page 1`. The full authored page title remains in the
page segment's accessible name, and reordering or changing pages updates the
ordinal from the active notebook state. Verification completed on 2026-08-17:
the focused duplicate/distinct-title interaction regression, TypeScript,
ESLint, the production build, both rendered-server checks, all 347 Vitest tests
across 31 files, and `git diff --check` pass.

## Current work: open directory-bar folders in the file system

- [x] Confirm the documented interaction for structural folder crumbs
- [x] Route note directory-bar folder clicks through the full file-system navigator
- [x] Preserve Back navigation to the exact originating note
- [x] Run focused navigation, type, lint, build, and full-suite verification

The navigation specification says the immediate structural folder crumb opens
that folder and that the directory bar behaves like a conventional filesystem
path. Production still used an older handler that only revealed the compact
Workspace sheet and focused its folder row. Folder crumbs now use the canonical
file-system navigation path, so selecting `New Notes` opens that location in the
dedicated explorer and records the originating note for Back. Verification
completed on 2026-08-17: the 12-test focused folder-navigation suite, TypeScript,
ESLint, the production build, both rendered-server checks, all 346 Vitest tests
across 31 files, and `git diff --check` pass.

## Current work: complete file explorer dark-mode controls

- [x] Replace the light current-folder breadcrumb treatment in dark mode
- [x] Restyle the grid/list view switch and its active, hover, and focus states
- [x] Run focused style regression, type, lint, build, and full-suite verification

The file explorer's main surfaces already followed the application dark palette,
but two more-specific light-theme rules still won for the current folder in the
path bar and for the grid/list segmented control. Scoped dark-theme overrides
now keep both controls within the explorer's graphite palette while retaining a
clear selected view and accessible pointer and keyboard feedback. Verification
completed on 2026-08-17: the focused rendered-style checks, TypeScript, ESLint,
production build, both rendered-server checks, all 345 Vitest tests across 31
files, and `git diff --check` pass.

## Current work: compact Shape rail

- [x] Add a separate, gapped one-row Shape rail above the existing bottom dock
- [x] Create circle, square, triangle, and arrow primitives with accessible controls
- [x] Persist primitive metadata and normalized arrow tail/bend/tip geometry
- [x] Render and manipulate arrow handles while retaining move, resize, rotate, delete, and link behavior
- [x] Normalize new shape metadata without changing legacy shape callout blocks
- [x] Add focused model and interaction coverage
- [x] Apply semantic link-blue styling to every lasso-linked primitive, including arrows
- [x] Keep primitive rendering visible and link-blue in Focus Preview and Link Peek
- [x] Place arrows with two authored endpoints, then pull the stroke to create an optional smooth bend
- [x] Remove visible link-cue badges from linked primitive shapes while retaining keyboard and pointer activation

Implemented on 2026-08-16 from `design-concepts/shapes/05-gapped-shape-rail.png`.
The rail is a compact independent rounded rectangle with an 8px gap above the
existing dock, and only exposes the four approved shape choices. New primitive
blocks remain first-class page blocks; arrows store local normalized control
points so their authored geometry scales with resize and follows move/rotation.
Arrows are placed with two clicks/taps as a straight segment, with a live
directional preview after the first point. Pulling anywhere along that segment
creates an optional persisted bend, and large pulls expand the editable arrow
footprint without moving its authored endpoints. The same pure SVG renderer
drives authored objects and Focus Preview/Link Peek so primitive geometry does
not disappear when a link is followed. Lasso-linked primitives now use the
same semantic blue language as linked rich text while unlinked shapes retain
their authored styling. Legacy `kind: "shape"` callouts remain rich-text
blocks and are normalized without conversion. TypeScript, the production
build, and full-suite verification passed with 345/345 tests; lint has zero
errors and six existing warnings remain in the navigation-trace prototype.

Arrowhead follow-up on 2026-08-17 replaced the aspect-ratio-sensitive SVG
marker with a physical-size triangle derived from the final shaft tangent.
Wide, shallow, tall, reversed, and curved arrows now retain a visible head at
the correct angle instead of flattening along the horizontal axis. The head
uses one fixed physical size, so reframing or redirecting the curve changes
only its rotation rather than shrinking or enlarging it. The visible shaft now
terminates beneath the opaque head, keeping its rounded tail without allowing
the final round cap to protrude past the arrow point.

Link-cue follow-up on 2026-08-17 keeps the compact badge on linked text and
imported content, but removes it from linked circle, square, triangle, and
arrow blocks. Primitive containers remain keyboard-focusable links with Enter/Space
activation and Shift+Enter link preview, while semantic blue rendering, lasso
persistence, and pointer link behavior remain unchanged. Focused shape
regressions cover the no-badge primitive path and the retained non-primitive
cue; TypeScript, lint, and the five-test shape suite pass.

## Current work: configurable toolbar controls

- [x] Add a Toolbar page to Application settings
- [x] Define the optional formatting/action control registry while keeping move and full/shortened controls mandatory
- [x] Configure the full and shortened toolbar states independently
- [x] Apply changes immediately and persist them outside workspace documents
- [x] Replace fixed drag-width assumptions with the toolbar's measured width
- [x] Add preference normalization, interaction, persistence, accessibility, and toolbar-state regressions
- [x] Redesign Toolbar settings around a live preview and compact grouped selection tiles
- [x] Complete the full type, lint, build, regression, and live-server verification

Started on 2026-08-12 after Toolbar became the first explicitly approved
extension to the Application settings category rail. The full state preserves
all thirteen existing formatting and action controls by default, while the
shortened state preserves its former empty optional-control default. Each state
can now expose any independent subset without removing the mandatory move handle
or full/shortened switch. Preferences apply immediately, remain device-local,
and restore after an application remount without entering workspace exports.

Completed on 2026-08-12. The settings rail and the full/shortened selector use
roving keyboard focus, every control has a state-specific accessible label, and
the settings dialog retains focus containment after switching away from
Interface. Invalid or obsolete stored IDs are filtered without losing valid
choices, while storage denial falls back safely to in-memory behavior. The
production build, both rendered-server checks, TypeScript, and all 332 tests
across 29 files passed. ESLint completed with zero errors and the same six
pre-existing navigation-prototype warnings. The development server responded
with HTTP 200 and remains available for review at `http://localhost:3000/`.
Live browser inspection confirmed the dark settings layout, scrollable thirteen-
control list, immediate shortened-toolbar update, mandatory move/state controls,
and clean console. The temporary shortened selection was reset to its empty
default after verification.

Visual polish follow-up on 2026-08-12 replaced the long checkbox ledger with a
preview-led layout that mirrors the toolbar being configured. Controls are now
grouped into History, Text, Lists & color, and Links, while each native checkbox
remains accessible underneath a whole-row selection tile. Selected rows use a
restrained slate surface and quiet full border rather than a visible form box
or a sharp one-sided accent;
the preview and counts update immediately for both full and shortened states.
The preview is state-bound: changing tabs swaps its mandatory expand/collapse
symbol and optional controls, and editing one state cannot leak into the other.
It now shares the production toolbar's control-group map and CSS primitives,
including native Font, Font size, color, and Line spacing shapes plus the live
document values and pressed/disabled states, so the preview cannot drift into a
different divider order, palette, or control vocabulary.
Preview-only positioning now uses an isolated 50%/50% anchor and symmetric
translation, keeping both the long Full toolbar and the empty Shortened capsule
geometrically centered without inheriting the floating toolbar's workspace
coordinates.
The Settings shell now keeps the largest 1080 × 690 desktop footprint for every
category instead of resizing when Toolbar becomes active. Interface cards and
rows continue to use responsive grids inside that stable frame, while the
Interface form caps at 720px to preserve card proportions on wide displays.
The existing tablet and mobile breakpoints retain their viewport-safe
dimensions, including short landscape screens.
Live switching confirmed identical dialog edges for Interface and Toolbar at
the active desktop viewport. The production build, rendered-source contracts,
TypeScript, all 332 tests, and ESLint with zero errors pass after the change.
Live browser review confirmed the full, shortened, selected, and empty preview
states in both light and dark themes at the available compact desktop width.
The final faithfulness pass compared the preview directly against the live
toolbar in both themes and matched its centered geometry, native control shapes,
live labels/values, order, separators, state icon, and disabled/pressed styling.
The production build, rendered-server checks, TypeScript, CSS contracts, and
all 332 tests pass; ESLint has zero errors and the same six pre-existing
navigation-prototype warnings. The development server remains available at
`http://localhost:3000/`.

Dark-toolbar dropdown follow-up on 2026-08-12 corrected the native Font and
Line spacing menus, whose white system popup had inherited near-white dark-mode
option text. Options now declare a matched light-on-dark popup palette, while
the closed toolbar controls retain their dark styling. Non-preset line spacing
is labeled `Custom · 1.6` instead of the state-oriented `Current (1.6)`.
Focused interaction, rendered-style, TypeScript, production build, both
rendered-server checks, and all 332 tests passed. Live computed-style inspection
confirmed every popup option resolves to light text on a dark background.

## Current work: application dark mode

- [x] Add a Dark mode control to Settings > Interface
- [x] Persist the application theme independently of workspace documents
- [x] Apply a dark palette to application chrome, dialogs, dashboards, file browsing, and navigation surfaces
- [x] Preserve authored notebook paper, imported templates, PDFs, and document colors
- [x] Polish hamburger utilities and dark Back, Forward, and directory-bar states
- [x] Normalize text hierarchy across dark menus, panels, inspectors, and dialogs
- [x] Complete focused, full-suite, and live-server verification

Started on 2026-08-12. Dark mode follows the existing local application UI-size
preference model, applies immediately, and restores from local storage after a
reload. The theme is scoped to the application shell so workspace documents do
not acquire theme-specific data. Notebook paper and imported content retain
their authored colors while surrounding controls and workspace surfaces use the
dark palette.

Completed on 2026-08-12. The native switch is keyboard and screen-reader
accessible, applies without closing Settings, and restores the selected theme
after an application remount. Focus containment now includes the appearance
control. Verification passed TypeScript, the 77-test workspace interaction
suite, both rendered-server checks, the production build, and all 325 tests
across 28 files. ESLint completed with zero errors and the same six pre-existing
prototype warnings. The local development server responded with HTTP 200 at
`http://localhost:3000/` for live review.

Live follow-up on 2026-08-12 removed the delayed Help-control fade when the
hamburger menu opens, replaced the disabled Forward button's inherited white
surface with an explicit dark state, and raised the Back/Forward and directory
bar text/arrow contrast to match surrounding interface text.

A second live follow-up replaced remaining fixed light-theme greys in submenus
and panels with dark-mode primary, secondary, and muted foreground tokens.
Workspace trees, inspectors, tool panels, nested file actions, dialog controls,
layout review surfaces, and reference-map details now retain clear readable
text hierarchy on dark surfaces without changing authored document colors.
The notebook/canvas zoom trigger and its expanded slider/action popover now use
the same dark panel surface and foreground hierarchy instead of paper white.
The floating formatting toolbar maps every label and icon, including disabled
controls, to the same near-white foreground as the rest of the dark interface;
disabled behavior no longer dims its text.
The Workspace sheet now applies that same near-white foreground to tabs,
location links, item labels, metadata, counts, search results, page labels, and
their control icons instead of retaining grey secondary-text colors.
The Path Traces trigger in the directory bar now overrides its legacy
light-theme declarations with a dark surface and near-white icon, including its
hover and expanded states.
The Path Traces panel itself now maps its header, sticky lane headings, rail
stage, numbered nodes, location and connection labels, saved-link nodes,
transfer pills, status pills, empty-state copy, and footer to a cohesive dark
palette while preserving the blue active-route distinction.
Opening Page Settings from the expanded top-bar workspace menu now dismisses
that menu immediately while opening the inspector.

## Current work: selectable repeated-row text blocks

- [x] Define deterministic repeated-row grouping and baseline rules
- [x] Add an explicit Individual fields / Text blocks choice to suggestion flows
- [x] Merge compatible repeated rows without crossing columns or irregular sections
- [x] Preserve the first detected baseline and use measured row pitch for multiline leading
- [x] Add real-planner, simple-template, persistence, and UI regressions for both formats
- [x] Type realistic multiline notes into the real planner and verify rule alignment, clipping, persistence, and multi-zoom rendering

Started on 2026-08-10 after the exact 46-field planner workflow showed a useful
second authoring pattern: repeated ruled cells can be treated either as
independent single-line inputs or as one natural multiline writing region.
Text-block mode will merge only stable vertical runs that share column
geometry and row pitch. The merged field keeps the detector's original first
baseline, derives subsequent leading from the measured printed-row pitch, and
never joins neighboring columns or irregular sections. Individual-field mode
remains available as the precise form-like option.

Completed on 2026-08-10. Both template import and the page inspector now ask
whether suggestions should remain individual fields or become text blocks.
Text-block mode deterministically merges only three-or-more compatible rows,
retains the first detected text baseline, derives leading from the median
printed-row pitch, and adds enough transparent bottom chrome to keep the final
row's descenders visible. Adjacent lanes, two-row tables, and irregular fields
remain separate.

The byte-identical supplied planner produces three automatic blocks covering
16 Hourly, 16 To Do, and 14 Daily rows; the simple ruled fixture produces one
eight-row block, while the dense 16-column and irregular colored fixtures do
not over-merge. Save/apply/reapply and UI choice paths have permanent tests.
Live browser acceptance used 46 lines of realistic schedule, task, and journal
text. All rows aligned at 50%, 78%, 100%, 150%, and 200% zoom with zero line-step
spread, no overflow warning, and persisted unchanged after reload. The final
production build, TypeScript, visual overlays, and 325/325 tests passed; ESLint
reported no errors and only six unrelated pre-existing prototype warnings.

## Current work: clipping-safe suggested-field typography

- [x] Reproduce the default text clipping in the real 46-field planner workflow
- [x] Centralize height-aware template-field typography defaults
- [x] Make single-line fields truly single-line and add runtime fit safeguards
- [x] Render the designer preview through the same typography contract
- [x] Preserve authored geometry/content while repairing existing automatic layouts
- [x] Add permanent descender, long-text, font, reload, and multi-zoom regressions
- [x] Complete focused, full-suite, and live browser verification

Started on 2026-08-10 after live typing exposed a presentation defect that the
exact field-geometry suite could not detect. The 46 detected rectangles remain
correct, but a short row's outer block chrome, 8px editor padding, 17px font,
and 1.6 line height leave less usable height than one rendered line. The fix
will preserve every field rectangle and authored value while deriving safe
typography from usable height, enforcing real single-line behavior, and using
runtime browser measurements as a final non-silent overflow guard.

Completed on 2026-08-10. New automatic fields derive font size, leading, and
vertical padding from the usable editor height, use fixed-geometry shrink
instead of silent clipping, and make `multiline: false` a real no-wrap layout
invariant. The browser remeasures after content, fonts, size, or viewport
changes, scales padding with text, and exposes an accessible overflow state
only when content cannot fit at the 8px readability floor. A box signature
prevents the fit writes from feeding their own `ResizeObserver` loop.

Existing untouched automatic layouts upgrade from the exact former
17px/1.6/8px-padding preset without changing rectangle geometry or HTML;
customized instances remain protected. Live verification retained all 46
planner fields and seven authored entries, including `Planning, quality,
progress` and a narrow To-do phrase. At 50%, 78%, 100%, 150%, and 200% zoom,
every populated field reported zero horizontal and vertical overflow; the same
text, fitted typography, and field count survived a full reload. The final
`npm test` passed the production build, 2/2 rendered checks, and 322/322 tests
across 28 files. TypeScript and `npm run test:template-visual` passed; ESLint
reported zero errors and the same six pre-existing prototype warnings.

## Current work: exact imported-template field geometry

- [x] Audit the existing raster/PDF suggestion pipeline and its synthetic coverage
- [x] Measure the supplied 1920 × 2160 complex planner and identify the detector's full-span/multi-region failure modes
- [x] Replace single-run raster scanning with topology-aware line and cell extraction
- [x] Add strict source-pixel geometry oracles for simple and complex templates
- [x] Require zero missing/extra fields and at most one source-pixel edge error in visual-overlay comparisons
- [x] Verify import, review, save/apply, persistence reload, canonical transform, and zoom invariance end to end
- [x] Run focused and repository-wide type, lint, build, and regression gates

Started on 2026-08-10 from the user-supplied complex planner. The analysis now
keeps every meaningful run, builds cells from local line topology, supports
fragmented/T-junction/merged grids, adapts to colored and antialiased rules,
and reconciles layered PDF form/vector/raster results by authority.

The committed real fixture pack contains the supplied PNG byte-for-byte plus
simple ruled, boxed/merged, dense 16-column, colored/antialiased PNGs and a
real fillable/vector PDF. Source-pixel manifests require no missing or extra
fields and at most one pixel per edge. The supplied planner produces exactly
46 intended fields (16 hourly, 16 to-do, and 14 daily), excluding its month,
date, and spacer lanes, at the original resolution and three real resamples.
Diagnostic overlays have been rendered for every fixture.

Live in-app verification imported the actual planner through the browser file
chooser and production worker path, reviewed 46 suggestions, saved the layout,
applied 46 fields, and reloaded them from IndexedDB without geometry drift. It
also exposed and corrected two downstream rendering errors that detector-only
tests could not see: layout-backed text boxes no longer inherit the ordinary
60px minimum or auto-grow beyond their fixed field rectangles, and the page
frame now uses a non-layout outline so the bitmap and canonical 820 × 1060
coordinate origin are identical. At 50%, 78%, 100%, 150%, and 200% zoom the
live browser retained all 46 fields with a worst rendered edge discrepancy of
0.025 screen pixels (subpixel rounding at 200%).

Completed on 2026-08-10. `npm run test:template-visual` regenerated and
validated overlays for all six real fixture classes. The final `npm test`
passed its production build, both rendered-server checks, and 319/319 Vitest
tests across 28 files. `npx tsc --noEmit` and `git diff --check` passed;
ESLint completed with zero errors and the same six pre-existing unused-variable
warnings confined to the navigation-trace prototype.

## Current work: synchronize the future-tweaks branch

- [x] Bring the complete current `main` history into `codex/ZNTS-Tweaks`
- [x] Preserve a linear history with a fast-forward rather than a duplicate merge commit
- [x] Leave the project checked out on `codex/ZNTS-Tweaks` for future tweak work

Completed on 2026-08-10. The existing tweaks branch was a direct ancestor of
`main`, so it was advanced to the same synchronization commit without conflicts
or rewritten history. Future tweak work can begin from `codex/ZNTS-Tweaks`
with the published dashboard updates and Electric Ink lasso already present.

## Current work: replace redundant dashboard recency with useful activity

- [x] Remove the repeated Last edited row beneath Continue working
- [x] Persist per-note open counts and one edit count per mounted application session
- [x] Rank a Most active note from combined editing and opening activity
- [x] Exclude the note already featured by Continue working
- [x] Omit the activity row until meaningful activity exists
- [x] Preserve full serif descenders in the enlarged Continue working title
- [x] Add model, dashboard, persistence-shape, and rendered-source regressions

Implemented on 2026-08-10: the secondary Continue working row now contributes
a distinct signal instead of repeating the newest note. Most active weights an
editing session as three opens, uses recent activity and note timestamps only
for deterministic tie-breaking, and displays the winning note's edit-session
and open totals. Edit counting is idempotent within one mounted app session,
so typing, drawing, autosave, and repeated mutations do not inflate the score.
Legacy workspaces normalize missing activity fields to zero without changing
their note identities; fresh workspaces leave the row absent until real use
produces a meaningful candidate. The feature title now uses a descender-safe
line box, preventing letters such as g, j, p, q, and y from being clipped at
Large UI sizing while retaining its single-line ellipsis.

Published publicly on 2026-08-10 together with the collision-driven directory
positioning and stronger UI-size typography at
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: preserve directory clearance across UI sizes

- [x] Replace the Workspace sheet's stale fixed directory offset with the active panel-width token
- [x] Keep the directory naturally centered until the rendered sheet actually reaches it
- [x] Shift by only the overlap plus the established 18px clearance, shrinking only when the remaining right-side space requires it
- [x] Add focused geometry and rendered-source regressions for collision-driven positioning

Corrected on 2026-08-10: revealing the Workspace sheet no longer moves the
directory bar to a preset coordinate. The application measures the sheet's
rendered edge and the directory's natural centered rectangle. If those remain
clear, the directory does not move; if they intersect, it shifts right by only
the overlap plus 18px. It retains its natural width whenever the right-side
space permits and contracts only as a final collision fallback.

## Current work: remove unintended starter and retired scaffolding

- [x] Remove the unused ChatGPT authentication helper
- [x] Remove the inactive D1/Drizzle starter example, empty schema, migration metadata, dependency declarations, and worker binding
- [x] Remove the retired path-weave geometry audit and its synthetic test harness
- [x] Remove saved-path compatibility exports and their obsolete focused regression after the completed origin-navigation migration
- [x] Preserve the explicitly retained path-rail developer labs and design-reference archive
- [x] Complete lint, TypeScript, production build, rendered checks, and full Vitest verification

Cleanup started on 2026-08-09 after a clean-main retention audit. The deleted
files had no production callers: authentication was never connected to the
public local-first workspace, Sites has no D1 binding, the geometry audit was
used only by its fabricated-snapshot test, and saved-path rendering had already
been replaced by origin-based navigation. The two path-rail developer routes
remain because the project plan explicitly retained them as ongoing mechanical
geometry tools.

Verification completed on 2026-08-09: TypeScript passed; the production build
and both rendered-server checks passed; and all 293 retained Vitest regressions
across 26 files passed. The first full parallel run had one transient
folder-navigation timeout; that case passed immediately in isolation and the
complete Vitest suite then passed cleanly. ESLint reports zero errors and the
same six warnings inside the deliberately retained navigation-trace design
prototype.

## Current work: anchored workspace menu and guarded reset

- [x] Make the workspace menu part of the hamburger bauble instead of a detached fixed popover
- [x] Preserve one stable hamburger glyph while the shared container unfolds down and left
- [x] Add a separated destructive `Clear workspace…` action
- [x] Require an accessible confirmation with Cancel, backup export, and explicit final deletion
- [x] Replace workspace records and attachments atomically with a minimal fresh workspace
- [x] Serialize reset behind in-flight autosaves so stale content cannot be restored afterward
- [x] Add focused storage, interaction, focus-restoration, Escape, and autosave-race regressions
- [x] Complete the full production build and test verification

Implementation checkpoint on 2026-08-09: the hamburger bauble and workspace
menu now share one top-right container. Opening the menu expands that container
from the same visual origin, retains the existing utility controls, and removes
the detached fixed-panel treatment. `Clear workspace…` sits below a separator
and opens a custom modal; no data changes until the user selects the final red
confirmation. The dialog also offers a portable backup export and keeps Cancel
as the initial focus target.

Reset now creates a fresh workspace with only the required New Notes and
Imported Material folders plus one blank Untitled note. Workspace JSON and all
attachment blobs are replaced in one IndexedDB transaction. Pending and active
autosaves are invalidated or allowed to finish before that transaction, so an
older snapshot cannot write itself back after the reset.

Verification completed on 2026-08-09: the production build and both rendered
HTML checks passed; all 291 Vitest tests across 27 files passed; TypeScript
passed; ESLint reported zero errors with the same six existing navigation
prototype warnings; and `git diff --check` passed. The completed menu, guarded
reset, settings, and location-restoration batch was published to the existing
public Lattice site after final integration verification.

Visual follow-up completed on 2026-08-09 after live review:

- [x] Keep the hamburger fixed at the bauble's original top-right coordinates throughout opening
- [x] Remove pointer-hover expansion so the panel begins from the single closed bauble
- [x] Eliminate open-state dead space to the right of the hamburger
- [x] Replace the fixed 360px height ceiling with a viewport-aware limit and overflow fallback
- [x] Re-run focused, build, and live visual verification

The burger now remains absolutely anchored at the bauble's original top-right
coordinates for the entire interaction. A separate background layer grows left
into the utility row and then down into the command list, so neither the glyph
nor its hit target is recreated or displaced during the transition. Removing
the simultaneous container width/height interpolation also eliminates the few
frames that previously showed a detached blank capsule. The open panel's right
edge ends directly behind the burger, and its height is capped against the live
viewport with internal scrolling instead of clipping at 360px.

Live frame-by-frame inspection at `localhost:3002` confirmed the anchored
origin, stable burger coordinates, complete bottom edge, and absence of right
dead space. Focused verification passed both rendered checks and all 67
workspace UI tests. Final verification passed the production build, both
rendered checks, all 291 Vitest tests across 27 files, TypeScript, and ESLint
with zero errors and the same six existing navigation-prototype warnings.

Screenshot alignment follow-up on 2026-08-09:

- [x] Center the hamburger button and SVG exactly within the closed bauble
- [x] Right-align Help, Settings, and the avatar immediately beside the anchored hamburger
- [x] Remove the menu button's transient hover fill that appeared as a second square surface
- [x] Keep the keyboard focus indicator inside a circular button boundary instead of overlapping the panel
- [x] Confirm the corrected closed, transition, and open states in the live browser
- [x] Re-run the complete production and regression verification

The supplied high-resolution crops identified state styling that was obscured
in the earlier full-window checks. The absolute button's one-pixel inset made
its glyph visibly off-center at Retina scale, the generic icon hover fill
painted a competing rounded square during opening, and the global external
focus outline overlapped the panel border. The top utility cluster was also
still laid out at the left edge, merely moving the empty area beside the newly
anchored burger. The corrected row shares an exact center across the bauble,
button, and SVG; keeps only 7px between the avatar and burger; uses no hover
surface; and draws its accessible focus treatment inward.

Final follow-up verification passed the production build, both rendered checks,
all 291 Vitest tests across 27 files, TypeScript, and ESLint with zero errors
and the same six existing navigation-prototype warnings.

Hover and frame-continuity follow-up on 2026-08-09:

- [x] Open the workspace menu immediately when a mouse enters the shared bauble/menu region
- [x] Keep touch toggling and Enter/Space keyboard toggling available
- [x] Add a short mouse-leave grace period so moving into a newly opened menu item cannot close it prematurely
- [x] Replace the composited pseudo-surface with one persistent DOM surface below the controls
- [x] Remove geometry, content-delay, and border-radius animations that produced blank or oval-clipped frames
- [x] Add focused hover-open, hover-leave, DOM-surface, and source regressions
- [x] Re-run the complete production and regression verification
- [x] Reduce the open panel to a compact width and retain natural top-row spacing without clipping commands

The menu now opens from mouse hover without requiring a click. A 90ms leave
grace period applies only when exiting, allowing the pointer to move throughout
the shared panel while menu actions remain clickable. The bauble and open panel
use the same permanently mounted surface element. The former opening animations
have been removed because the parent radius transition clipped the full panel
into an oval and the animated background layer could temporarily composite over
the hamburger. With geometry switching atomically, the hamburger and complete
menu remain painted from the first open frame.

Final hover follow-up verification passed the production build, both rendered
checks, all 292 Vitest tests across 27 files, TypeScript, and ESLint with zero
errors and the same six existing navigation-prototype warnings.

The final spacing correction narrows the open panel from 220px to 160px and
removes the artificial distribution slot. Help, Settings, avatar, and hamburger
now use their natural compact gaps. The command rows use the 15px left
border-to-glyph inset as their standard; the widest label ends approximately
15.6px from the right border. Live measurements confirmed that every command
remains on one line and that none of the menu buttons has horizontal overflow
or clipping.

## Current work: application-wide settings

- [x] Replace the inert Local profile avatar with a distinct Application settings gear while preserving Page settings
- [x] Add a responsive Concept A settings dialog with an extensible category rail and Interface UI-size cards
- [x] Persist Compact, Standard, and Large locally, hydrate deterministically after the Standard SSR render, and apply scoped chrome tokens immediately
- [x] Keep authored editor typography and canvas-world geometry outside the UI-size token scope
- [x] Add dialog semantics, initial focus, focus containment, Escape/backdrop/X closing, visible hamburger focus restoration, reduced-motion rules, and focused regressions
- [x] Refine the active UI-size card's keyboard focus treatment to a single strong selection border plus a restrained outer focus ring
- [x] Remove speculative Editor, Canvas, Storage, and Shortcuts entries from production while retaining them in the concept image as future reference
- [x] Rebuild the Interface preview samples with aligned sidebar marks and control-and-label rows matching Concept A
- [x] Complete focused tests, full build/render/Vitest gates, lint, and desktop/mobile browser inspection
- [x] Add new settings categories only after their scope is explicitly approved

Implemented on 2026-08-09: Application settings now opens from the hamburger
utility row as a separate centered dialog. Interface is the only production
category, with visual Compact, Standard, and Large choices; Standard is the
deterministic default and a locally stored choice is applied after hydration.
The sizing system uses explicit variables on `.app-shell` and named `.ui-chrome`
surfaces only, so notebook-authored text, `.rich-editor` typography, and
`.canvas-world` geometry are not resized by the preference. The standard
hamburger remains a 42px bauble with its center fixed; Large's open-menu width
was measured and tuned independently so its widest command has balanced edge
padding without clipping.

Final verification on 2026-08-09: focused workspace UI tests passed 72 tests;
the full Vitest suite passed 296 tests across 27 files; the production build
and both rendered HTML/source checks passed; and ESLint passed with zero errors
and six existing warnings in the navigation-trace prototype. Browser checks at
1280×720 measured Standard's 15.000px left / 15.625px right menu edge distances
and Large's 15.000px / 14.992px, with equal `scrollWidth` and `clientWidth` and
no row overflow. The clean Standard desktop capture is saved at
`settings-standard-desktop.jpg` in this worktree.

Toolbar was explicitly approved on 2026-08-12 as the first additional
production category. Its scope is limited to selecting the optional controls in
the full and shortened formatting-toolbar states.

Focus polish follow-up on 2026-08-09: the selected Standard card keeps its
2px selection border while its keyboard focus state uses a 1px gray outline at
a 2px offset, removing the previous concentric heavy ring without hiding focus.
The focused UI suite remains 72/72, the rendered source checks pass 2/2, and
the clean Standard screenshot was regenerated.

Reference-fidelity follow-up on 2026-08-09: production no longer advertises
speculative Editor, Canvas, Storage, or Shortcuts categories. Those ideas remain
visible only in the approved concept image for possible future use. The three
Interface cards now match the concept structure: concise labels, equal-height
preview frames, a stable gray sidebar with four aligned marks, and three aligned
control-and-label rows. The extra production-only card descriptions and header
eyebrows were removed so the modal hierarchy follows the selected reference.
The final 1280×720 browser pass confirmed consistent inner padding and row
alignment across Compact, Standard, and Large. The production build, both
rendered HTML checks, and all 296 Vitest tests across 27 files passed against
the final capture.

UI-size contrast follow-up started on 2026-08-10:

- [x] Widen Compact and Large beyond the previous subtle one-step scale
- [x] Resize the hamburger bauble, controls, icons, menus, panels, navigation, tool rail, zoom controls, dashboard typography, cards, and settings chrome through scoped tokens
- [x] Keep notebook-authored text and canvas-world geometry outside the UI-size scope
- [x] Complete focused, full-suite, and live visual verification at all three sizes

Completed on 2026-08-10. Compact now uses an 8px interface label, 36px
hamburger bauble, 248px workspace panel, and 13px dashboard-panel padding;
Standard remains 10px, 42px, 300px, and 18px; Large now uses 13px, 52px,
370px, and 25px. Live browser measurements confirmed those values, distinct
dashboard heading scales, and zero horizontal or vertical overflow in every
workspace-menu row at both extremes. All three settings states rendered without
clipping or console errors. The production build, rendered-server checks,
TypeScript, and all 293 Vitest tests across 26 files pass. ESLint reports zero
errors and the same six warnings in the retained navigation design prototype.

Large-typography follow-up on 2026-08-10: every Large typography token was
increased by exactly 25%, including primary and secondary interface labels,
dashboard headings and body copy, feature titles, dialog titles, and the
settings heading. The Large workspace menu widened from 210px to 242px solely
to preserve label fit; its control and icon sizing remains unchanged. Broader
verification was intentionally omitted at the user's request for this scoped
token adjustment.

Workspace-menu interaction follow-up on 2026-08-09:

- [x] Treat the complete expanded topbar as the inside-click boundary
- [x] Keep Help, Page settings, and Application settings active through pointer-down and click
- [x] Add a regression covering pointer activation of a topbar utility while the menu is expanded
- [x] Reproduce and verify the corrected behavior with real browser pointer input

The native outside-pointer listener previously recognized only the hamburger
button and command-list subtree, even though the utility controls are visibly
part of the same expanded surface. A pointer-down on a utility could therefore
collapse and reposition the surface before its click completed. The boundary
now follows the shared topbar container itself, matching the visual and
interactive model. Final verification passed the production build, both
rendered HTML checks, and all 297 Vitest tests across 27 files.

## Current work: restore the last workspace location

- [x] Persist the active dashboard, References map, file-system folder, or note page locally
- [x] Restore note inspector state plus file-system view and sorting context
- [x] Validate the saved workspace, note, page, and folder before restoration
- [x] Fall back to the dashboard when the saved destination is stale or belongs to another workspace
- [x] Add reload regressions for note/page restoration, invalid destinations, and file-system folders
- [x] Complete the final production build and full regression suite

Implemented on 2026-08-09: reloads now return to the last durable workspace
location instead of unconditionally opening the dashboard. The session record
is intentionally separate from workspace content, scoped to the workspace ID,
and limited to navigational state; transient dialogs, selections, and editing
gestures are not resurrected. Live browser reloads restored both page 2 of a
notebook with its inspector open and the Ideas file-system folder. Final
verification passed the production build, both rendered HTML checks,
TypeScript, and all 300 Vitest tests across 27 files.

Publication completed on 2026-08-09. The exact integrated `main` source was
pushed to the Sites repository and deployed to the existing public Lattice URL,
`https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: document worktree isolation

- [x] Add repository guidance requiring worktree tasks to stay inside the worktree folder
- [x] Explicitly prohibit touching the main repository folder from a duplicate worktree

Completed on 2026-07-26. The repository-level agent guidance now requires all work associated with a duplicate Git worktree to be performed only inside that worktree repository folder, without modifying the main repository folder.

## Current design work: canvas feel, wrapping, link lasso, and portable size

- [x] Audit the current line-spacing, zoom-control, text-wrap, link-lasso, and `.lattice` storage implementations
- [x] Generate three comparable bottom-right zoom-control concepts in `design-concepts/zoom-controls/`
- [x] Refine Zoom Disclosure into quieter fourth and fifth concepts with integrated shortcut annotations and a two-row open state
- [x] Quantify current gzip/base64 behavior for text-heavy and binary-heavy portable workspaces
- [x] Select a zoom direction or hybrid and define its collapsed, expanded, keyboard, focus, Notebook, and Canvas states
- [x] Implement a more perceptible line-spacing scale while preserving custom numeric values and baseline behavior
- [x] Replace the global wrap preference with page-scoped, image-only wrapping; exclude PDFs, text, regions, strokes, shapes, and template backgrounds
- [ ] Decide whether text-box collision avoidance is manual guidance, an opt-in one-shot arrangement action, or continuous automatic geometry
- [x] Select Electric Ink as the live lasso/link-drawing visual direction
- [ ] Define candidate feedback, counts, cancellation, accessibility, and legacy-region treatment
- [x] Decide to retain the current `.lattice` v1 gzip/base64 container and original-asset policy for this pass; keep v2 and import-hardening notes as future options
- [x] Implement the approved Electric Ink live-drawing visuals and complete focused, full-suite, and runtime smoke verification
- [ ] Complete one hands-on active-drag visual tuning pass at Notebook and Canvas zoom extremes
- [ ] Implement any later-approved candidate-feedback and link-lasso workflow changes in a separate pass
- [x] Integrate this completed tweak branch into the live project from a task rooted in the main project directory

Implementation checkpoint on 2026-08-09: line spacing remains a numeric value
per text block and now presents four perceptibly distinct choices: Tight `1.3`,
Normal `1.55`, Relaxed `1.85`, and Airy `2.15`. Existing values that do not
match a preset remain selected through a generated `Current (value)` option,
so legacy/custom authored typography is never coerced.

Text wrapping is now a durable page-level setting in Page Settings rather than
a workspace/localStorage preference. Only attachments with an image MIME type
produce exclusions; other text boxes, shapes, PDFs, link regions, strokes, and
template backgrounds do not. New and legacy pages default off, duplication
copies the source page setting, and IndexedDB plus `.lattice` round trips retain
it. Side selection preserves at least a 140px readable text column; if neither
side can do so, a full-width shaped slice keeps text above the image in place
and resumes it below. Existing temporary CSS floats, selection restoration,
auto-grow safeguards, and canonical page geometry remain intact. Moving or
notching the text-box frame itself remains the next separate spatial-layout
decision.

Combined verification on 2026-08-09 passed 160 focused model, storage, UI,
geometry, and rich-text tests; TypeScript; ESLint with zero errors and the six
existing navigation-prototype warnings; the production build; both rendered
HTML checks; and the final 288 Vitest tests across 27 files. Live
in-app-browser verification confirmed the four spacing choices, preservation of
`Current (1.65)`, a page-local wrap toggle that remained independent across
adjacent pages, the approved two-row zoom control at desktop and mobile sizes,
and no console warnings or errors. The temporary live wrap toggle was returned
to its original off state after verification.

Zoom concept checkpoint on 2026-08-09: the approved direction is `Quiet
Disclosure, two rows` (`design-concepts/zoom-controls/05-quiet-disclosure-two-row.png`).
The resting control is an approximately 96×36px editable percentage trigger
with a sibling chevron. Its open popover is one warm-white, lightly bordered
card with exactly two rows: muted `⌘−`/`⌘+` annotations around a 1-point
slider, then equal `Actual size` (`⌘0`) and contextual Fit actions. Notebook
calls the action `Fit page`; Canvas calls it `Fit content`. `⌘E` is the approved
application-level Fit shortcut and is prevented even while rich text has focus.
The implementation is in `app/zoom-controls.tsx` and
`app/zoom-geometry.ts`. Focused zoom tests pass, the full build/render/Vitest
gate passes (288 tests), and live checks at 1280×720 and 390×844 found no
console warnings or errors or collisions with the filmstrip, tool rail,
inspector, or viewport edges. There is no remaining zoom-specific work.

Fit Page follow-up on 2026-08-09: the first implementation treated the
notebook's full 105px top and 178px bottom scrolling gutters as mandatory
visible margins, making the fitted page smaller than necessary. Fit Page now
uses a balanced fit-only frame (up to 64px top, 48px bottom, and 24px at each
side, plus 12px breathing room) without changing the notebook's normal scroll
layout. The complete page remains visible, but occupies materially more of the
available viewport. The resting trigger's numeric field also now reserves only
three character widths—the full `200` maximum—instead of a fixed 48px column,
so two- and three-digit percentages sit as a balanced unit with the chevron
rather than leaving a large blank area before the value.

Integration handoff on 2026-08-09: the user chose to leave the current
`.lattice` storage and compression architecture unchanged. The approved zoom
concept README and final two-row reference are retained; four superseded
generated concepts are omitted from the production handoff. This repository is
being prepared as a tested commit on `codex/tweaks-and-fine-tuning`. The next
step must occur from a separate task rooted in the live
`Zettlekasten Note Taking System` directory: preserve that repository's
existing `AGENTS.md` and planning update, fetch this local branch, reconcile the
planning file, verify the integrated build, and only then consider publishing.
Final handoff verification passed the production build, both rendered HTML
checks, all 288 tests across 27 files, TypeScript, and ESLint with zero errors
and the six existing navigation-prototype warnings.

Local integration follow-up on 2026-08-09: the live repository's worktree
guidance and planning update were preserved separately in `3ab0dab`, the
prepared branch was fetched directly from the local tweaks repository, and its
tip was verified as `4aa6e06c498549fe5bb78be5df4140871f430852` before merge.
The expected `PROJECT_PLAN.md` overlap was resolved in `0010974` by retaining
both the live repository's worktree-isolation history and this branch's full
spacing, wrapping, zoom, and integration-handoff history. No other file
conflicted, and the `.lattice` storage/compression implementation remained
unchanged. The completed local integration is ready for a separate,
user-approved publishing and deployment task; nothing was pushed, published,
or deployed during integration.

Before the Electric Ink pass, the lasso was a blue dashed polygon with no live
candidate feedback. An earlier exploration proposed a graphite path, candidate
halos, and a cursor-adjacent `Link N items` capsule; Electric Ink supersedes the
path treatment, while candidate highlighting, counts, and the release
transition remain undecided. Selection semantics remain unchanged: text is
character/word precise, shapes and imported objects are whole-object, and
crossed drawing strokes are whole-stroke for newly authored links. Legacy
clipped-stroke and polygon-region links remain readable but visibly distinct.

Electric Ink implementation checkpoint on 2026-08-10: the approved reference
is preserved in `design-concepts/lasso/`, and the live lasso now uses an open
solid cobalt polyline, restrained cyan glow, pale interior wash, fading recent
stroke particles, and a white-ringed endpoint bead. The accidental rectangular
SVG bounds border is gone. Reduced-motion preferences disable the three ambient
animations, and selection/hit-testing semantics are unchanged. Focused lasso
and canvas coverage passed 14/14; the production build, both rendered-HTML
checks, and all 289 Vitest tests across 27 files passed; TypeScript passed; and
ESLint reported zero errors with the same six existing navigation-prototype
warnings. An in-app runtime smoke check loaded the Notebook lasso tool at 78%
with no console warnings or errors. A final hands-on active-drag tuning pass at
Notebook and Canvas zoom extremes remains open before expanding into candidate
feedback or count/cancellation workflow changes.

Main-branch transfer checkpoint on 2026-08-10: the Electric Ink changes were
moved from the older `codex/ZNTS-Tweaks` base onto the newer local `main` tip.
The only overlap was the reduced-motion block; the resolution preserves both
main's newer application-menu motion rules and Electric Ink's animation opt-out.
Focused canvas/lasso coverage passed 14/14, TypeScript and the production build
passed, both rendered-HTML checks passed, and ESLint reported zero errors with
the same six navigation-prototype warnings. The complete Vitest run passed
300/301; its unrelated folder-navigation timeout moved to a different case on
a file-only rerun, and both affected cases passed when run individually. No
lasso or canvas regression failed on the newer branch.

Public deployment completed on 2026-08-10. Sites version 28 was built from the
committed Electric Ink source and published successfully to the existing
production URL at `https://lattice-connected-notes.jetbooster91.chatgpt.site`.
The local development server used for review was stopped after the production
deployment succeeded.

Local editing storage already keeps workspace JSON and original attachment
blobs in separate IndexedDB stores, which avoids base64 inflation during normal
use. Portable v1 exports convert attachments to base64 data URLs and gzip the
whole JSON. Gzip reduces the checked attachment-free example workspaces to
roughly 13–15% of their JSON size and recovers nearly all base64 overhead for
incompressible binary data, but it cannot materially shrink already-compressed
JPEG, PNG, WebP, or PDF bytes. The immediate priority is therefore guardrails:
reachable-asset export, duplicate/reference checks, compressed/decompressed and
per-asset limits, bounded encoding concurrency, progress/cancel support, and an
orphan scan. A v2 manifest-plus-raw-binary archive should then remove base64
and lower peak memory while retaining indefinite v1 import and an explicit
plain JSON v1 export for inspection or AI-authored workflows. Lossy image
optimization must remain separate and opt-in; originals and PDFs should never
be silently recompressed.

Concept review: [`design-concepts/zoom-controls/README.md`](./design-concepts/zoom-controls/README.md)

## Current work: page naming and editing reliability tweaks

- [x] Use a linked note's backlink phrase as its first page title and visible page header
- [x] Keep manual Page title edits synchronized with the visible page header
- [x] Leave the notebook's bottom-left page-position control ordinal-only
- [x] Keep Page settings closed until the user explicitly opens it
- [x] Collapse workspace and link-destination note-name searches to one canonical page result per note
- [x] Preserve grow-to-fit text-box dimensions when moving content that extends past a notebook page
- [x] Preserve empty-list caret ownership while text-wrap exclusions are rebuilt
- [x] Add focused regressions and complete full verification

Completed on 2026-08-05. Page ordinals remain presentation
metadata, while a linked note's derived phrase now names its first page. The
inspector is opt-in, note-name searches no longer enumerate every page, moving
an oversized grow field no longer invokes a size-reducing recovery clamp, and
wrap-float rebuilds no longer translate an empty bullet caret back to the prior
text offset. Live browser checks covered the closed-by-default inspector,
canonical note search, linked page title/header naming, oversized text-box
movement, and continued-list caret behavior. The production build and both
rendered HTML checks passed; all 277 Vitest tests across 26 files passed;
TypeScript passed; and ESLint reported zero errors with the same six existing
prototype warnings.

## Completed: reliable Enter and editable trailing list rows

- [x] Recover a list item when the browser reports the caret between `li` children
- [x] Preserve a real `<br>` caret host in every empty bullet or numbered item
- [x] Give empty list items a stable minimum clickable height
- [x] Include blank list-row boxes in wrapped text-block growth measurements
- [x] Add focused regressions for boundary Enter and empty-item normalization
- [x] Complete the full suite, build, lint, and diff verification

Blank list entries could lose their caret placeholder and collapse to nearly no
height. Wrapped text-block measurement also considered text glyphs but not
trailing blank list boxes, allowing lower items to extend beyond the block's
interactive bounds. Empty items now retain an editable DOM placeholder and a
stable row height, participate in growth measurement, and recover list context
when a browser exposes the caret at a list-child boundary.

Verification completed on 2026-08-04: all 270 Vitest tests across 26 files and
both rendered HTML checks passed; TypeScript and the production build passed;
ESLint reported zero errors with the same six pre-existing prototype warnings;
and `git diff --check` passed.

## Completed: deterministic prospective formats and document-style lists

- [x] Preserve the live collapsed caret across sequential inline-format commands
- [x] Recover inline-format context when the caret sits just after a styled node
- [x] Avoid publishing a no-op edit while Bold, Italic, or Underline is pending
- [x] Derive authored inline and list state from the caret's DOM ancestry
- [x] Restore visible bullet and decimal markers after the global CSS reset
- [x] Add a deterministic paragraph/list fallback when native list commands are unavailable
- [x] Support enabling a list in a completely empty editor before any text exists
- [x] Handle Enter explicitly so populated items continue the list and empty items exit it
- [x] Reassert the new-item caret after the controlled rich-text publication
- [x] Cover paragraph conversion, list-type switching, toggle-off, and multi-paragraph grouping
- [x] Verify sequential inline toggles and complete list typing/Enter behavior in a real browser
- [x] Complete focused tests, the full suite, TypeScript, build, lint, and diff verification

The formatting toolbar now preserves the browser's live collapsed selection
instead of replacing it with an equivalent Range before every command. Pending
Bold, Italic, and Underline states therefore compose independently before text
is typed. A caret at the trailing boundary of styled text is normalized back to
the equivalent text edge before a new inline command, so turning off one active
style cannot accidentally invert the others. List controls retain native contenteditable behavior where available,
with a DOM fallback that converts the caret paragraph or selected paragraphs
into a real `ul`/`ol`, swaps list types, and toggles a list back to blocks.
Explicit editor list styles restore bullets and numbers removed by the global
CSS reset. Enter explicitly continues populated items and exits an empty item.

Verification completed on 2026-08-04: live browser checks passed the exact
Bold/Italic sequence, prospective empty-editor list creation, continued items,
empty-item exit, paragraph conversion, and visible markers; the temporary QA
content was removed afterward. The production build and both rendered HTML
checks passed; all 267 Vitest tests across 26 files passed; TypeScript passed;
ESLint reported zero errors with the same six pre-existing prototype warnings;
and `git diff --check` passed.

## Completed: centered formatting controls and visible Highlight state

- [x] Center every text-format icon within its fixed toolbar control
- [x] Expose Highlight through the same live pressed-state styling as the other text formats
- [x] Add focused semantic and stylesheet regressions
- [x] Complete focused tests, TypeScript, build, lint, and diff verification

The formatting controls now use an explicit centered layout with no native
button padding, so text glyphs and Lucide icons share the same visual center.
Highlight state is derived from the caret or selection's inline background and
reported through `aria-pressed`, allowing the established selected treatment to
paint the highlighter control as well.

Verification completed on 2026-08-04: the focused Workspace UI suite passed
62/62; all 260 Vitest tests across 25 files and both rendered HTML checks
passed; TypeScript and the production build passed; ESLint reported zero errors
with the same six pre-existing prototype warnings; and `git diff --check`
passed.

## Completed: reliable prospective formatting toolbar state

- [x] Let Bold, Italic, Underline, Bulleted list, and Numbered list activate at a collapsed caret before typing
- [x] Keep toolbar commands and saved selections scoped to the active editor/block, including keyboard toolbar activation
- [x] Recompute toggle state from caret and selection changes, including toggling off and switching between editors
- [x] Expose a consistent semantic pressed state and visible depressed styling through `aria-pressed`; keep Highlight and color as one-shot selection actions
- [x] Add focused regressions for prospective state, caret/range preservation, active-state semantics, caret movement, toggle-off behavior, and editor isolation
- [x] Complete final full-suite, build, lint, and diff verification

The note formatting toolbar now preserves the exact live or saved range before
refocusing an editor, so native inline and list commands can establish their
prospective typing state at a collapsed caret. Saved ranges carry their editor
ID and are discarded when selection ownership moves to another block. The
toolbar also supports keyboard activation, reports all five toggleable formats
through `aria-pressed`, and uses that semantic attribute for its selected visual
state. Highlight and text color remain selection-only one-shot actions.

Final verification completed on 2026-07-30: the focused Workspace UI suite
passed 62/62; `npm test` passed the production build, both rendered HTML
checks, and all 260 Vitest tests across 25 files; `npx tsc --noEmit` passed;
ESLint reported zero errors with the same six pre-existing prototype warnings;
and `git diff --check` passed.

## Completed: add list formatting to the note text toolbar

- [x] Extend the established rich-text command path with bulleted and numbered list toggles
- [x] Place both controls immediately before Highlight with accessible labels, tooltips, and active states
- [x] Preserve the current selection/caret and editor focus across toolbar activation for notebook and canvas text blocks
- [x] Add markup-preservation and focused toolbar interaction regressions
- [x] Run affected tests, the full suite, TypeScript/build, and lint verification

The floating note formatting toolbar now exposes native unordered-list and
ordered-list commands alongside the existing inline formatting controls. The
controls are limited to the note/canvas text editing surface, use the same
saved-range and focus-preserving interaction as Bold/Italic/Underline, and
report their active state through `aria-pressed`. List elements remain in the
sanitized authored HTML so the workspace model can persist them.

Verification completed on 2026-07-30: the focused model, rich-text, and
Workspace UI suites passed 123/123; TypeScript passed; the production build,
both rendered HTML checks, and all 258 Vitest tests across 25 files passed; and
ESLint reported zero errors with the same six pre-existing prototype warnings.

## Completed maintenance: explorer multi-selection deletion

- [x] Route Delete/Backspace and explorer delete actions through the full current selection
- [x] Preserve folder subtree trashing, note safety, link breakage, and restore semantics
- [x] Add model and UI regressions for deleting multiple selected files
- [x] Run focused and full verification

The explorer previously applied deletion only to the focused row even when
other files were selected. The selection-aware path now trashes the complete
selected set as one workspace update and clears the selection afterward, while
single-item deletion keeps its existing behavior. Verification passed all 255
Vitest tests, both rendered checks, and the production build; ESLint passed
with six pre-existing prototype warnings and no errors.

## Current work: living References map

- [x] Confirm that the existing stable, directed `LinkRecord` model can drive a generated workspace graph
- [x] Identify note-level aggregation as the readable default for object- and page-level connections
- [x] Define the map interaction and visual specification, including hub sizing, filters, broken links, focus, search, and reduced motion
- [x] Add a pure bounded graph-projection model with deterministic nodes, aggregated edges, degrees, components, and endpoint metadata
- [x] Build a full-workspace References destination with incremental force layout, pan/zoom, selection, and navigation
- [x] Redirect the Dashboard References control to the map while retaining repair and unlink access
- [x] Add model, interaction, accessibility, and performance regressions
- [x] Complete automated and live browser verification

Feasibility review on 2026-07-27 confirmed that this feature does not require a
workspace-schema change for its first version. The existing link table already
stores stable typed source and target references, direction, context, creation
time, and broken state. A graph projection can therefore be derived whenever
the workspace changes. To prevent object-level links from overwhelming the
view, the default map should collapse note-owned page, text, shape, stroke,
region, image, and PDF endpoints into their owning note; standalone files and
folders can remain first-class nodes, and selecting an edge can expose its
precise endpoint records. Node size should use a bounded degree scale rather
than raw growth, parallel links should share one visible edge with a count, and
self-links, broken endpoints, isolated nodes, dense components, and motion
preferences need explicit treatments. A dedicated full-workspace destination
is preferable to embedding the map in the small Dashboard card. The current
References inspector remains the detailed repair surface until equivalent
repair actions are intentionally added to the map.

The 2026-07-27 hand-drawn concept establishes the intended spatial behavior: a
large connected hub radiates to first-hop nodes; any of those nodes may become
a smaller local hub with second- and later-hop branches. Nodes and connecting
lines should be inserted, removed, resized, and re-spaced as links change. This
is a graph-depth presentation rather than a fixed hierarchy: branches may merge,
point back to an earlier node, or form cycles, and the layout must accommodate
those cases without duplicating the underlying workspace item.

There is no reserved `Main` node or single required root. Every node uses the
real title of its note, canvas, file, folder, or external destination. Several
high-degree items may appear as peer hubs, and disconnected link components may
each have their own largest hub. Hub prominence is calculated from workspace
connections and can change as links are authored or removed; selecting a node
may temporarily center the view without changing its underlying graph status.

Implementation on 2026-07-27 adds a dedicated history-aware `References`
workspace destination. A pure graph projection rolls note-owned page and object
endpoints into their real note or canvas, keeps folders, standalone files, web
sources, and missing endpoints explicit, groups parallel directed links, and
calculates degrees, hub weights, and disconnected components deterministically.
The SVG map uses a dependency-free incremental force layout with stable seeded
positions, neighbour-based insertion, collision spacing, component separation,
and bounded animation frames. It provides pan, zoom, reset, search, broken and
external filters, one- or two-hop focus, keyboard-accessible item navigation,
selection details, real item opening, and per-link repair/removal controls.
Back and Forward restore the map as a first-class location. Verification on
2026-07-27 passed TypeScript, the production build, both server-render checks,
all 253 Vitest tests across 25 files, and ESLint with zero errors and the same
six pre-existing prototype warnings. Live in-app browser verification confirmed
that the Dashboard opens a three-node/two-edge generated starter map, selecting
and opening a real titled node enters the correct note, Back restores References,
the current-location crumb remains truthful, and the checked session reports no
console errors. The live map is left open for the user's final visual inspection.

## Current work: move Trash into the file system

- [x] Remove Trash from the note settings inspector
- [x] Add Trash as a dedicated file-system destination with a breadcrumb and item count
- [x] Keep restore and permanent-delete actions available for every trashed item
- [x] Add a focused UI regression and complete type and production-build verification

Trash is now a dedicated destination in the Finder-style file system rather
than a note-settings tab. It appears alongside workspace folders, preserves the
existing trash data model, and presents each deleted item with Restore and
Delete permanently actions. The Workspace sheet’s Trash shortcut now opens
that destination directly. Verification completed on 2026-07-27: the focused
Workspace UI suite passed 57/57 tests, TypeScript passed, and the production
build completed successfully.

## Current work: truthful repeated markers in Current Path

- [x] Mark only the second and later occurrence of the same canonical item in the displayed active trail
- [x] Keep the marker independent of Saved Paths, alternate-route selection, route counts, and cycle/parallel route UI
- [x] Preserve note page-number metadata and cover the model and panel behavior with focused regressions

The simplified Current Path panel derives `Repeated` directly from earlier
canonical stations in its one displayed origin/contextual trail. It therefore
marks actual revisits only, while retaining each note station's `Page N` line
and without reintroducing any alternate-route or cycle presentation.

## Current work: focal-point-preserving canvas wheel and gesture zoom

- [x] Preserve the world point beneath the pointer through every canvas zoom change
- [x] Preserve the viewport-center world point for zoom buttons and exact percentage entry
- [x] Support coarse mouse-wheel zoom and modifier-backed trackpad pinch zoom
- [x] Retain fine two-finger trackpad scrolling as canvas pan
- [x] Accumulate rapid wheel events from the latest viewport and preserve the 20–250% limits
- [x] Contain recognized canvas zoom gestures at their limit so they cannot spill into browser/page zoom
- [x] Complete automated and live browser verification

Canvas zoom now uses one tested viewport transform rather than fixed percentage
steps. Ordinary coarse wheel input and browser pinch gestures zoom continuously
around the pointer, while fine unmodified two-finger scrolling still pans. The
implementation keeps a synchronous viewport snapshot so high-frequency events
compose without jumping back to a stale render, which is especially important
when zooming in from a distant 20% view. Because Safari exposes mouse wheels and
trackpad scrolling through the same event family, the coarse/fine distinction is
necessarily conservative; Ctrl/Command-wheel remains a reliable explicit zoom
fallback for devices that emit unusual precision deltas.

Verification completed on 2026-07-26: focused viewport, canvas UI, trace-model,
and trace-panel coverage passed 26/26; TypeScript passed; the production build,
both rendered-server checks, and all 239 Vitest tests across 22 files passed.
ESLint reports zero errors and the same six pre-existing prototype warnings.
Live testing in the in-app browser confirmed coarse wheel zoom from 82% to 133%,
modifier-backed pinch zoom from 133% to 149%, and center-preserving button zoom
from 50% to 60%. The measured pan changes retained the same pointer/viewport
world coordinates. A temporary QA canvas was moved to recoverable Trash after
the check.

## Current work: page-number metadata in Current Path

- [x] Carry each note station's 1-based page ordinal through origin and contextual trails
- [x] Show exactly one restrained `Page N` line for note stations only
- [x] Keep folder/file stations and all other trace metadata out of the secondary line
- [x] Cover page-2 source semantics in durable and followed trails, including the rendered durable-origin trail
- [x] Reserve mechanical rail spacing for wrapped titles, `Page N`, and `Current`
- [x] Run focused UI/model/rail tests and TypeScript verification

The Current Path panel now uses the stored page ordinal rather than a page title:
for an earlier note station it identifies the page that originated that trail
station's outgoing connection, while the current note identifies the open page.
The same representation is populated by durable origin seeding, followed-link
context, same-note page changes, saved-path previews, and trace repair.
The rail's fixed station gaps were expanded so a wrapped connection title can
stack with the page number and current indicator without running into the next
station.

Verification completed on 2026-07-26: 71 focused model, production-rail, and
workspace UI tests passed; TypeScript passed; and the production build plus the
two rendered-server checks passed. The focused UI regression uses a deliberately
long origin source title and an origin link from page 2, asserting both the
earlier source station and the current page-2 target render `Page 2`.
Independent completion verification passed all 232 Vitest tests and ESLint with
zero errors (the same six pre-existing prototype warnings remain). Live Safari
verification in the Crypts of Kelemvor workspace confirmed each note station
shows one restrained `Page 1` line, folder stations show none, and the wrapped
Campaign Master title does not collide with the page metadata or Current badge.

## Current work: simplify note provenance and current-path navigation

- [x] Replace graph-reconstructed display routes with one immutable note-level origin pointer plus an ephemeral followed context trail
- [x] Add schema-v4 `originLinkId` migration from v3, choosing the earliest valid inbound link and retaining broken pointers
- [x] Tombstone explicit unlinks so later links cannot silently become a note's origin
- [x] Use origin fallback for direct note opens and retain contextual trails through followed links, Back/Forward, and same-note page changes
- [x] Reduce the directory bar to at most one immediate semantic predecessor and the expanded panel to one trail without route alternatives/counts/cycle/parallel UI
- [x] Constrain and wrap long connection-station titles so the trail remains readable at narrow Safari widths
- [x] Update focused model, storage, navigation, and UI regressions
- [x] Complete TypeScript, lint, build, and full-suite verification

The workspace schema is now v4. Each note has an optional `originLinkId` with
three deliberate states: absent means eligible for its first valid inbound
link, a string remains the assigned origin even while its endpoint is trashed
and the link is broken, and `null` is an explicit-unlink tombstone. Migration
from v3 sorts valid inbound links by `createdAt` and ID, assigns only the first,
and never derives alternates. The visible path is either this durable origin
chain or the current link-following context; navigation history owns the latter
so Back/Forward restores it. Direct openings return to origin fallback, and a
same-note page change updates the current station rather than resetting or
duplicating it.

Verification completed on 2026-07-26: focused origin/navigation/storage/UI
coverage passed 118/118; TypeScript passed; the production build and rendered
server checks passed; and the full Vitest suite passed 230/230. ESLint reports
zero errors and the same six pre-existing unused-variable warnings in the
navigation-trace prototype. Independent review also added endpoint validation
so repairing an origin link to another target leaves the original note's
provenance unavailable instead of silently redirecting it. Live production
browser verification confirmed the origin rail paints correctly, the directory
bar exposes only one immediate predecessor, a followed inbound link replaces
that contextual predecessor, Back restores the origin trail, and no route
selector or console error remains. A follow-up Safari check with the Crypts of
Kelemvor workspace confirmed long connection titles wrap inside the rail instead
of being clipped by the panel's right edge.

## Current work: tweaks and fine-tuning

- [x] Create a dedicated Downloads worktree from the latest `main`
- [x] Implement the living References map as a history-aware workspace destination
- [x] Make explorer Delete/Backspace and delete actions honor the full multi-selection
- [x] Add focused graph, layout, map-interaction, model, and workspace regressions
- [x] Complete visual and automated verification before integration
- [x] Integrate the exact prepared tip while preserving the live repository's safety guidance and planning history
- [x] Re-run the complete automated gate and local browser smoke test in the integrated repository
- [x] Publish and deploy the verified local main only in a separate user-approved task

Started on 2026-07-26 in
`.-tweaks` on
`codex/tweaks-and-fine-tuning`, based on `main` at `b26b23d`. The worktree is
isolated and produced the completed refinement batch: a generated References
map with deterministic graph projection, bounded layout, filters, focus,
navigation, broken-link repair/removal access, and keyboard interaction, plus
selection-aware explorer trashing that preserves the existing folder, note,
link, and restore semantics. The exact prepared tip was integrated locally on
2026-08-09 without modifying or deleting the source repository.

Integrated verification on 2026-08-09 passed `npm test` (production build,
both rendered checks, and 288 Vitest tests across 27 files), `npx tsc --noEmit`,
and `npm run lint` with zero errors and the same six pre-existing prototype
warnings. The local browser smoke test covered notebook opening and page
navigation, all four line-spacing presets, page-scoped image-only wrapping,
the compact two-row zoom disclosure, Actual Size, Fit Page/Fit Content, and
Command-E fitting in Notebook and Canvas. It reported no console warnings or
errors, and temporary wrapping, spacing, zoom, panel, toolbar, and navigation
state was restored afterward. The user approved the separate release task on
2026-08-22. The integrated `main` source was pushed to the Sites repository and
published to the existing public Lattice site; the final release-record commit
was rebuilt, saved, deployed, and verified at the established production URL.
## Current work: protect directory navigation from Workspace sheet auto-reveal

- [x] Identify the global left-edge proximity trigger that interrupts access to Back
- [x] Exclude the directory bar and its approach corridor from Workspace sheet auto-reveal
- [x] Preserve immediate edge reveal outside the protected navigation area
- [x] Run focused and complete verification

The Workspace sheet no longer reveals while the pointer is over or approaching the directory bar, including its Back control. The protected corridor follows the rendered navigation cluster with a small horizontal and vertical margin, so it remains aligned across responsive layouts. The original 48px edge reveal remains active elsewhere.

Completed on 2026-07-21. The focused Workspace interaction suite passes 55/55 and TypeScript passes. The complete production build, both rendered-server checks, and all 225 Vitest tests across 20 files pass. ESLint reports zero errors and the same six pre-existing unused-variable warnings in the navigation-trace prototype.

## Current work: integrate the isolated mechanical path rail

- [x] Audit the rail worktree against the newer main checkout and confirm their branch relationship
- [x] Preserve the previously uncommitted rail implementation on `codex/path-weave-geometry`
- [x] Reconcile the mechanical two-rail renderer with newer PDF, canvas, terminology, and Workspace-sheet changes
- [x] Add the production rail compiler, geometry contracts, navigation collision measurement, developer labs, and focused regressions to main
- [x] Keep the newer single-label station presentation and exclude the 182 MB personal trace fixture from source control
- [x] Run TypeScript, focused integration coverage, the production build, rendered-server checks, the complete Vitest suite, lint, and diff checks

Completed on 2026-07-21. The isolated worktree was not a disposable copy: it held the later mechanical Path Weave implementation entirely as uncommitted changes on an ancestor of main. That exact work was first preserved in commit `0f07d2d`, then reconciled on `codex/integrate-path-rail` and fast-forwarded into main as `5e7cf09`. Main now uses the explicit SVG rail compiler and measured transfer geometry while retaining all newer main-only fixes and the simplified one-label station presentation. The developer assembly and lab remain available at `/dev/path-rail-assembly` and `/dev/path-rail-lab`. `npm test` passed the production build, both rendered-server checks, 20 Vitest files, and all 223 tests; TypeScript passed. ESLint reported zero errors and the six pre-existing unused-variable warnings in the navigation-trace prototype. The exact validated commit was pushed to the Sites source repository and published as public Sites version 19 on 2026-07-21 at `https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: natural-language AI workspace handoff

- [x] Confirm the current portable `.lattice` wrapper and workspace schema
- [x] Create a readable, importable sample Zettelkasten workspace with folders, notebook and canvas notes, and durable inline links
- [x] Remove the prescriptive request template in favor of a normal conversational description
- [x] Document the one-file upload, natural-language generation, backup, and import workflow
- [x] Verify the sample through the production import path and run focused type/lint checks

The example lives in `examples/ai-workspace-kit`. The user uploads the sample `.lattice` file as the format reference and explains the desired structure, starter notes, subject matter, and level of detail in ordinary language. There is no request form or expectation that the first generation be all-encompassing. The intended output is a broad, useful foundation the user can shape through normal work. It is intentionally attachment-free so an AI can generate it using text alone, while still exercising Lattice folders, pages, formatted blocks, notebook/canvas modes, and matching inline-link records. The plain-JSON `.lattice` transport remains directly importable and lets an AI inspect the format without decompressing a normal backup.

Verification completed on 2026-07-21. The sample parses as JSON and imports through `createWorkspaceStorage.importPortable` as a schema-v3 workspace with six notes, eight folders, six links, and zero attachments. The focused storage suite passed 10/10, TypeScript passed, and ESLint reported zero errors plus the same six pre-existing unused-variable warnings in the navigation-trace prototype.
## Current work: make AI-generated workspace imports layout-safe

- [x] Reproduce the Crypts of Kelemvor import from the generated `.lattice` file
- [x] Trace the overlap to implicit 54px/24px typography plus in-place `grow` behavior
- [x] Add an explicit AI workspace contract and import-time preflight
- [x] Repair and correctly name the Crypts workspace inside the AI workspace kit
- [x] Embed all generator instructions so users only describe the workspace they want
- [x] Run focused and complete automated verification
- [x] Re-import the repaired file and complete live browser layout verification

The source download was named `crypts-of-kelemvor-dm-notes-sample.lattice`
and lived beside, rather than inside, the repository. The isolated worktree now
contains the requested `examples/ai-workspace-kit/crypts-of-kelemvor-dm-workspace.lattice`.
The original file omitted `fontSize`, `lineHeight`, and `overflow` on all 102
text blocks. Lattice therefore applied its large UI defaults and grew measured
content without moving later spatial blocks; four final blocks also extended
past the fixed notebook page. The repaired file uses explicit, legible type,
`overflow: "shrink"`, and in-bounds geometry. Contracted AI files are now
rejected before persistence when layout fields are implicit, blocks overlap or
leave the notebook page, IDs/references are invalid, or imported HTML is unsafe.

Completed on 2026-07-25 in the isolated
`codex/ai-import-layout-guard` worktree. Live verification imported the repaired
file through the worktree build and measured non-overlapping title, callout,
event, ruling, and unresolved blocks on the previously broken live-notes page;
all used explicit 15–40px typography at a fit scale of 1. A deliberately
invalid copy with the first `fontSize` removed was rejected with the expected
preflight message, and the active Crypts workspace remained open. The complete
production build, both server-render checks, all 226 Vitest tests across 20
files, and TypeScript pass. ESLint reports zero errors and the same six
pre-existing unused-variable warnings in the navigation-trace prototype.

Follow-up on 2026-07-25: the contract now explicitly tells the receiving AI to
treat the user's message as content intent only, use the uploaded file as the
structural reference, preserve and validate the contract, and return one
uncompressed `.lattice` file. The user-facing workflow and example prompt no
longer ask people to repeat format, wrapper, typography, or overflow rules.

## Current work: stabilize Workspace sheet auto-hide and reveal

- [x] Reproduce the notebook Workspace sheet behavior in the user's running browser tab
- [x] Remove the stale-state race when moving quickly from the edge into the revealed sheet
- [x] Add a regression for a same-frame edge-to-sheet pointer movement
- [x] Make the menu report Show while the sheet is auto-hidden without turning Show into a pin
- [x] Auto-hide and edge-reveal the sheet on canvases as well as notebooks and Dashboard
- [x] Add a dedicated invisible left-edge sensor plus panel enter/leave handling
- [x] Complete automated and live Safari verification
- [x] Publish the corrected public build

The sheet's proximity listener previously closed over the last rendered `sidebarNear` value and was reinstalled every time that value changed. A quick pointer move from the 48px edge sensor into the sheet could therefore be processed by the old listener before React committed the revealed state, immediately hiding the sheet again. Each pointer event now derives visibility through the current functional state, so the sheet remains revealed while the pointer enters it and hides when the pointer leaves both the edge and panel. Published Safari testing also exposed that the visually hidden sheet was reported as “Hide workspace sheet.” The menu now reports Show while hidden, but Show remains a temporary reveal rather than a pinned mode: returning to the note or canvas workspace hides the sheet again. The same auto-hide and edge-reveal behavior now applies on canvases, backed by a dedicated invisible 48px edge sensor and panel enter/leave handling. Live Safari verification confirmed Show reveals the sheet and clicking back into the workspace hides it. The production build, rendered-server checks, TypeScript, and all 198 Vitest tests across 15 files pass; ESLint reports zero errors and the same six pre-existing prototype warnings. Published as public Sites version 18 on 2026-07-21 at `https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: simplify path trace stations and transparent canvas text

- [x] Remove secondary folder/page and route-via labels from every path-trace station
- [x] Remove the blue station rings and blue hover/focus outlines while preserving a restrained keyboard focus cue
- [x] Keep canvas text blocks transparent over imported material in resting, selected, and editing states
- [x] Run automated verification
- [x] Publish the corrected public build

The path trace now uses each station's primary label as the only persistent station copy. The redundant folder/page metadata, parallel-link wording, and inline `via`/transition capsule are no longer rendered inside station rows; the existing route selector, current marker, transfer connector, and footer still provide navigation context. Saved-link icons remain blue, but the unnecessary blue circular treatment and blue click/focus outlines are removed. Canvas text retains its foreground z-index over imported images and PDFs without applying a white fill or card shadow. On 2026-07-21, the production build, rendered-server checks, TypeScript, and all 195 Vitest tests across 15 files passed. ESLint reported zero errors and the same six pre-existing unused-variable warnings in the navigation-trace prototype. Published as public Sites version 16 on 2026-07-21 at `https://lattice-connected-notes.jetbooster91.chatgpt.site`.

## Current work: correct page creation and overlapping canvas/navigation interactions

- [x] Make Add/New page create a fresh page while keeping duplication exclusive to Copy page
- [x] Prevent the directory bar from overlapping the workspace sheet across responsive widths
- [x] Allow canvas text creation and editing over imported image/PDF media
- [x] Remove persistent gray fills from clickable path-trace stations and metadata while retaining clear hover/focus states
- [x] Add focused regressions and review all Terra/medium changes in the shared checkout
- [x] Complete the full automated suite and live browser verification

Work began on 2026-07-21 from the public version 14 testing build. Three user-visible Terra tasks at medium reasoning are handling the page-model/UI, canvas text/media interaction, and responsive/path-trace styling slices in the shared project under root supervision; root owns integration, review, live verification, and publication decisions.

The directory bar now reserves the desktop Workspace sheet's footprint only while that sheet is actually visible: canvas sheets reserve immediately, while auto-hidden notebook and Dashboard sheets reserve only after their edge-proximity reveal. Path-trace controls use transparent resting and hover surfaces with outline/ring feedback for hover and keyboard focus.

Canvas tool modes already make ordinary canvas objects pointer-transparent, so a text gesture beginning on an imported image or PDF reaches the surface handler. The missing foreground plane was after creation: canvas text blocks used the base z-index of 4 while imported attachment cards used 7, leaving the new editor hidden below the media. Canvas text now uses z-index 14, above imported media and the existing foreground drawing plane. Select-mode attachment movement, links, and controls remain on their existing interaction path; Draw mode still makes objects pointer-transparent. Focused coverage creates a text block from an imported image hit, focuses and edits the new rich-text editor, and locks the CSS interaction/stacking contract that applies to all `.note-object` media, including PDFs. Focused Vitest, TypeScript, production build, and rendered-server checks passed on 2026-07-21.

Completed on 2026-07-21. The combined production build, both rendered-server checks, and all 195 Vitest tests across 15 files pass; TypeScript passes; ESLint reports zero errors and the same six pre-existing unused-variable warnings in the navigation-trace prototype. Live browser measurements at the active desktop viewport showed an 18px gap between the visible Workspace sheet and the directory bar in both notebook and Dashboard states, with the reservation class clearing when the auto-hidden sheet retracts. All rendered path-trace station buttons reported transparent backgrounds, matching the requested removal of gray clickable surfaces.

Published as public Sites version 15 on 2026-07-21 at `https://lattice-connected-notes.jetbooster91.chatgpt.site`. This release includes the workspace-sheet behavior, fresh-page creation, canvas text-over-media, and path-trace surface corrections.

## Current work: separate new-page creation from page duplication

- [x] Trace the New page and Duplicate page flows through the workspace and page model
- [x] Keep the selected built-in page template for a new page while excluding imported backgrounds and media
- [x] Add a page-model regression for creating a page from a PDF-backed source surface
- [x] Run focused model and UI verification (90 tests)

The New page control called the empty-page model factory but then reattached the active PDF/PNG notebook-template metadata before layout instantiation. This made it visually resemble a copied page even though only the dedicated Duplicate controls should retain a source page's imported surface. New pages now remain fresh; duplication continues to use its dedicated clone path.

## Current work: remove global PDF viewing insets and fit complete pages

- [x] Inspect the running notebook PDF element and full file viewer visually
- [x] Measure the PDF component, canvas viewport, pager, padding, and background layers
- [x] Restore the embedded PDF component's intended vertical grid instead of a horizontal flex row
- [x] Remove the full viewer's gray padding and use a white PDF surface across presentations
- [x] Make 100% viewer zoom fit the complete page while retaining scrollable zoom above 100%
- [x] Preserve full-bleed notebook backgrounds and cover-style link peeks explicitly
- [x] Complete focused/full automated tests and live browser verification for embedded and full-view PDFs

Live diagnosis on 2026-07-21 found two global causes. The broad `.attachment-card > div` alignment selector had higher specificity than `.pdf-object`, forcing the canvas and pager into a horizontal flex row; the 378px embedded viewer consequently gave only about 303px to the page and about 75px to a gray side column. The full PDF viewer separately added a 12px gray inset and treated 100% as width-fit, producing a 1235px-tall canvas inside an 812px viewport rather than showing the complete page. The repair narrows the attachment selector, restores the PDF grid, removes the inset, and makes reset/100% use page-fit constraints.

Completed on 2026-07-21. Live verification measured the corrected embedded PDF canvas and viewport at the same 294.84×337.74 rendered pixels, with the full-width pager placed below and a white background throughout. The full-file dialog fits the complete page at 100% with no gray inset, while 120% remains scrollable. The shared absolute-fill canvas rule applies the same containment behavior to note elements and PDF backgrounds; full-bleed page templates and cover-style link peeks retain their explicit presentation overrides. `npm run test` passed the production build, both rendered-server checks, and all 190 Vitest tests across 15 files. TypeScript passed, and ESLint completed with zero errors and six pre-existing unused-variable warnings in the navigation-trace prototype.

Published as Sites version 14 on 2026-07-21 at `https://lattice-connected-notes.jetbooster91.chatgpt.site`. Access is public so external testers can open the release directly. The 191 MB local navigation-trace workspace fixture remains on disk but is ignored by Git and excluded from deployment source.

## Current work: reliable PDFs, responsive page controls, ordinal naming, and multi-file imports

- [x] Pair the PDF.js legacy API with its emitted legacy worker asset under Vite/vinext
- [x] Materialize blob-backed PDF assets as bytes before `getDocument`, with URL fallback for non-blob sources
- [x] Provide an accessible in-preview password prompt, including incorrect-password retry
- [x] Serialize multi-file material writes, preserve selection order, and stagger batch page elements deterministically
- [x] Keep dashboard/file-system imports direct while presenting notebook/template choices appropriate to single versus batch selection
- [x] Rebuild asset URLs from persisted IndexedDB blobs and ignore stale asynchronous refresh completions
- [x] Keep Page Settings visible and reopenable as a responsive drawer at desktop, intermediate, and narrow widths
- [x] Renumber page titles made only from `Page N` or bare `N` across create, duplicate, reorder, delete, restore, normalization, and template expansion while preserving custom titles
- [x] Reserve space for both collapsed and expanded top-right utilities so the directory bar shrinks before collision
- [x] Keep the current-path panel within the viewport after the directory bar compacts
- [x] Add focused PDF byte/worker/password and multi-file import regressions
- [x] Run focused TypeScript and Vitest verification: 59 tests pass
- [x] Verify the real protected-PDF prompt, incorrect-password retry, successful unlock/render, responsive settings drawer, menu spacing, and current-path bounds in the live vinext browser
- [x] Run the full project suite, rendered-HTML checks, lint, and final production-build verification

The initially requested isolated worktrees failed before producing changes. Replacement Luna Max tasks worked directly in the shared project checkout under root supervision: one implemented the PDF/import slice, one implemented the page-model slice, and root integrated the responsive CSS, reviewed every shared edit, added the CSS contract coverage, and performed the final live and automated verification.

Final verification on 2026-07-21: `npm run test` passed the production build, both rendered-server checks, and all 190 Vitest tests across 15 files. `npx tsc --noEmit` passed. ESLint completed with zero errors and six pre-existing unused-variable warnings in the navigation-trace prototype. The client build emitted the paired legacy worker asset and the PDF preview bundle points `GlobalWorkerOptions.workerSrc` at its hashed `/assets/` URL. Live testing at 1000×800 measured an 18px collapsed and 23px expanded gap between the navigation cluster and topbar, with the 580px path panel fully on screen. At 500×800, Page Settings reopened as a 320px drawer and the fixed path panel remained within 8px viewport gutters. A temporary password-encrypted copy of the known-good PDF showed the prompt, reported a deliberately incorrect password, and rendered its canvas and `Page 1 / 1` after the correct password; the imported test object, file, and both Trash records were permanently removed afterward.

## Current work: draw over imported canvas images

- [x] Trace canvas pointer handling and media/drawing layer order
- [x] Keep canvas drawings visually above imported images, including selected images
- [x] Add interaction coverage for drawing directly across an imported canvas image
- [x] Complete focused tests, type checking, lint, and production build

Canvas drawing input already passed through imported objects in Draw mode, but the drawing layer sat below image and PDF cards. The canvas-only drawing layer now occupies the foreground drawing plane, above ordinary and selected media, while notebook stacking remains unchanged. The interaction regression imports a PNG into the starter canvas, starts a stroke on the image itself, and checks both the stored polyline and foreground layer.

Completed on 2026-07-18. All 184 Vitest tests across 15 files pass, both rendered-server checks pass, TypeScript and `git diff --check` pass, and the production build completes. ESLint reports zero errors and the same six pre-existing unused-variable warnings in the isolated navigation-trace prototype.

Live follow-up on 2026-07-18: after the user reported that drawing over an image still failed in their running copy, the exact flow was repeated in the updated application with real browser input. A PNG was imported into Quick capture, Draw was selected, and a five-point stroke begun inside the image rendered continuously above it. Computed live state confirmed the selected image becomes pointer-transparent in Draw mode and the drawing layer remains above its selected-object plane. Temporary test material and marks were removed afterward. The remaining discrepancy is an older unpublished/running copy, not the patched canvas interaction.

Publication was not performed because the working tree still contains substantial unrelated in-progress changes. A Sites release must commit and package the exact validated source, and publishing this state would incorrectly bundle those unrelated changes.

## Current work: distinguish canvases from notes

- [x] Replace mixed note-only labels with explicit notes-and-canvases or neutral item terminology
- [x] Make canvas-specific creation, tools, properties, links, unavailable states, and Trash labels say canvas rather than note
- [x] Keep new canvases pointed at the durable New Notes system folder by default
- [x] Add interaction coverage for canvas naming and default-folder placement
- [x] Complete focused tests, type checking, lint, and production build

Canvas remains the permanent surface name and user-facing file type. The existing internal `Note` record and `note` link endpoint are retained as schema implementation details so saved workspaces remain compatible; they are no longer used to present a canvas as a note. Mixed discovery surfaces now say **notes & canvases**, while the existing **New Notes** folder keeps its durable name and continues to receive newly created canvases by default.

Completed on 2026-07-18. Creation switches its dialog title, description, placeholder, tools, Properties heading, connection scope, preview content type, and Trash label to canvas-specific wording as soon as Canvas is selected. Search understands “canvas,” mixed dashboard and explorer destinations explicitly include canvases, unavailable-route wording is neutral, and the page/social metadata and share card now represent both notes and canvases. The regression creates `Spatial ideas` as a canvas, confirms its Canvas-only chrome, and opens it from the New Notes folder.

Verification passed the production build, both rendered-server checks, all 183 Vitest tests across 15 files, TypeScript, and `git diff --check`. ESLint completed with zero errors and the same six pre-existing unused-variable warnings in the isolated navigation-trace prototype. No further work remains for this terminology correction.

Publication was not performed: the validated working tree also contains substantial pre-existing navigation-trace, styling, configuration, and binary changes outside this terminology request. A Sites release requires one pushed source state that exactly matches the packaged build, so publishing now would incorrectly bundle and commit that unrelated work.

## Current work: restore continuous location rail and final saved-note lane

- [x] Keep the filesystem rail rendered continuously through saved-note rows
- [x] Render a folder-opened final note as one dual-lane row with its folder attachment and saved-note station
- [x] Preserve the single `Continue in folder` handoff and dotted associations
- [x] Color lane crossovers by rail direction and add the rounded saved-axis return weld
- [x] Remove duplicate filesystem-arrival labels while preserving the single crossover explanation
- [x] Add focused coverage for continuous location-rail semantics and final Cragmaw lane placement
- [x] Root thread performs final live verification against the imported Cragmaw fixture
- [ ] User approves the latest clean screenshot or provides another visual correction

Live verification checkpoint on 2026-07-18: `PathWeaveDialog` now maps filesystem-opened note destinations to the saved rail without changing their real transition mode or footer counts; authored saved-link files retain their existing saved-rail behavior. The exact imported five-station Cragmaw journey renders one DnD folder junction, one blue filesystem-to-saved crossover, one rounded return weld, and one Cragmaw station with its DnD attachment. A temporary semantic overlay confirmed every filesystem icon and saved-link glyph is centered on its rail with a 0px delta; the five station rows have no overlap, the panel has no horizontal overflow, and the clean screenshot shows `Opened in folder` once on the crossover. Focused Vitest coverage passes 55/55; TypeScript, production build, and `git diff --check` pass; ESLint reports no errors and the same six pre-existing prototype warnings. The overlay was removed after capture, and the live clean panel remains open for user approval.

## Current work: repair mixed-journey rail handoff and compact breadcrumb

Visual-regression repair completed on 2026-07-21: the production Current Path panel was drawing both the mechanical compiler's SVG rails and the retired row-grid renderer's `location-slot` / `route-slot` pseudo-element rails. This doubled the saved-link spine and introduced stray neutral vertical fragments in simple seeded routes. The production override now suppresses those two legacy pseudo-elements while preserving the compiled SVG tracks and intentional dotted association lines. A rendered-CSS regression assertion protects the single-authority rail layer. Focused rail coverage passed 12/12; the production build, both rendered-server checks, and all 225 Vitest tests passed; TypeScript and `git diff --check` passed; ESLint reports no errors and the same six pre-existing prototype warnings. The in-app browser could not reach the host-local review server in this session, so final live visual confirmation remains available to the user from the local app.

- [x] Restore dotted filesystem-to-saved-node associations for every saved-link station
- [x] Align saved-link circles, chain glyph wrappers, and blue rail segments on one optical center
- [x] Keep the Phandalin → DnD folder transition as one `Continue in folder` junction handoff
- [x] Prevent the junction connector from crossing the folder icon-to-copy gap
- [x] Keep the neutral Cragmaw endpoint on the gray rail with visible title, folder/page metadata, `Opened in folder`, and `Current` treatment
- [x] Give the neutral current endpoint an explicit circular icon wrapper/halo and preserve non-overlapping rows 4/5
- [x] Scale the directory breadcrumb to the compact reference proportions while retaining its circular trace control
- [x] Add focused assertions for the single folder handoff and authored-label preservation
- [x] Run focused navigation-trace and workspace interaction tests
- [x] Root thread performs final live verification against the imported Cragmaw fixture after HMR/reload settles

Final verification on 2026-07-18: production `PathWeaveDialog` marks saved stations with dotted filesystem associations, uses explicit centered 20px Link2 wrappers with matching SVG dimensions, and exposes the folder junction as one canonical `Continue in folder` handoff. The junction masks its solid connector through the folder station cell, so the connector begins after the folder copy; the final neutral Cragmaw station uses the available bridge/right space and its current icon uses a 25px circular wrapper with a restrained blue ring. The breadcrumb bar is 38px high with the existing compact 29×26 trace-control ratio. Root-thread live verification in the imported Lost Mine → Part 1 → Phandalin → DnD → Cragmaw fixture measured three dotted associations, one handoff, zero-pixel saved-rail/icon center deltas, zero row overlap, and zero horizontal overflow. The settled render preserved the full Cragmaw title, `DnD · Page 1`, `Opened in folder`, and `Current` treatment while matching the selected rail-switching concept and compact breadcrumb proportions. Focused Vitest coverage passed 53/53; TypeScript, the production build, and `git diff --check` passed; ESLint completed with no errors and six pre-existing unused-variable warnings in the isolated prototype.

## Current work: restored directory breadcrumb and woven current-path explanation

- [x] Audit the current directory capsule, saved-link path model, visit-history state, responsive rules, and regression coverage
- [x] Define the semantic split between current location, authored saved-link routes, and the user's Back/Forward journey
- [x] Document the compact locator and two-lane path-weave interaction contract
- [x] Generate three reference-informed concept directions: two-lane weave, stacked journey cards, and braided map
- [x] Define mixed-journey continuity across saved links, linked folders, explorer descent, direct opens, and later saved-link segments
- [x] Generate mixed-journey concepts for rail switching, transfer stations, and chaptered long traces
- [x] Select rail switching as the conceptual direction without treating generated artifacts as implementation details
- [x] Explore explicit reset and chronological journey-instance semantics; superseded by the per-project active-trace decision
- [x] Define dashboard suspension, exact per-project restoration, and loop-free route-stack behavior
- [x] Define direct-entry bootstrapping from the complete graph-derived saved route so authored ancestry remains visible
- [x] Produce a deterministic code-native component specification and fixture for the selected rail-switching concept
- [x] Refine the review prototype against a same-window concept overlay, with special attention to the step 3 lane switch and step 4 Town Index elbow
- [x] Verify the complete mixed trace at desktop and narrow widths, plus alternate, direct-entry, unlinked, cycle, long-scroll, chapter-focus, Escape, and reverse-Tab states
- [x] Record the final deterministic panel, rail-axis, transfer-label, elbow, and narrow-spine geometry for user review
- [x] Restore the `current-breadcrumb-reference` directory bar anatomy and connect its circular path control to the new current-path panel
- [x] Make the route expansion available for notes with and without inbound saved links
- [x] Build woven rows that join each blue saved-link node to its neutral, clickable filesystem location
- [x] Surface followed-route status, edge labels, endpoint kinds, alternate routes, grouped parallel links, cycles, and truncation without conflating their meanings
- [x] Add desktop, narrow-layout, overflow, keyboard, empty-state, cross-folder, same-folder, Back/Forward, alternate-route, and graph-edge regressions
- [x] Make direct explorer file activation append a first-class file station on the neutral location rail while preserving authored-link file stations on the saved rail
- [x] Prove transition IDs are deterministic for identical reconstructions and differ when the authored viaLinkIds differ
- [x] Bound the Vitest worker pool so the full JSDOM suite remains reliable under host-wide parallel load
- [x] Verify the production panel in Safari at desktop and responsive/narrow viewport states, then run type, lint, build, and the complete test suite
- [x] Remove the legacy nested 320px ordered-list scroller so the woven route has one authoritative scroll viewport and long chains remain reachable
- [x] Restore the selected concept's compact centered directory pill and proportionally compact path-weave panel
- [x] Reproduce note → authored folder link → folder file navigation live and remove the duplicated saved-to-location handoff
- [x] Append newly created folder files to the active trace so the final file, rather than its containing folder, is current

Final verification checkpoint on 2026-07-17: the production Workspace owns a stable-ID, loop-free active trace separate from graph-derived saved-route candidates. Authored links preserve their LinkRecord metadata through canvas, inline, incoming-reference, and link-peek activation; direct explorer folder/file opens now append neutral filesystem stations; authored-link file targets remain saved-link stations with their containing folder on the location rail; dashboard navigation suspends the trace; Back/Forward restores the exact historical trace and cursor; and workspace mutations repair or invalidate affected stations. Transition rails use the spec vocabulary (`saved` / `location`) and derive the source rail from the rendered prefix. Repeated Safari and built-in-browser comparisons covered desktop and narrow states. The selected `mixed-journey-option-a-rail-switching.png` concept is again the sizing and rail authority: production now uses its compact centered pill and a compact 580px weave panel instead of letting both surfaces dominate a constrained viewport. Live note → folder link → file testing exposed and fixed two production defects: saved-to-location transitions were drawn twice, and creating a file inside the linked folder opened that file without appending its station. The junction now owns one labelled handoff with its rail masked behind the copy, and the final file is appended as the current neutral station. The superseded generic ordered-list cap remains neutralized so `.path-scroll` is the sole vertical viewport and long chains remain reachable. The single selector band, fixed rhythm, desktop rails, narrow spine, current halo, footer, focus, Escape, and overflow behavior remain intact. The production server remains open on 4179 for review.

Planning decision on 2026-07-16: the followed trace remains a loop-free route stack owned by the active project: the dashboard suspends it, another project activates an independent trace, and returning restores the earlier project exactly without adding dashboard or duplicate-return steps. The earlier proposal to replace the established directory breadcrumb with a compact locator was rejected during visual review. The bar now restores `current-breadcrumb-reference.png`; the new work is the rail-switching current-path extension opened from its circular end control.

Design-review checkpoint on 2026-07-16: [`design-concepts/navigation-trace/COMPONENT_SPEC.md`](./design-concepts/navigation-trace/COMPONENT_SPEC.md) and the isolated [`design-concepts/navigation-trace/prototype/index.html`](./design-concepts/navigation-trace/prototype/index.html) now encode the user-directed combination. The directory surface matches the old full-width breadcrumb with workspace, folder, blue linked ancestors, current note/page, and circular path count. The 728px extension closely follows the selected rail-switching concept: five numbered steps, filesystem and saved-link rails, large Link nodes with arrowheads, a folder junction, labelled transfers on one optical column, current halo, alternatives row, and step/link/folder footer. A same-window 50% overlay was used to tune the panel anchor, fixed bands, rail centers, step spacing, and especially the Sword Coast → Town Index → Phandalin handoff. Every filesystem icon and segment now shares one deterministic axis; gray arrival ends at the Town Index node center, the outgoing saved transition turns cobalt and stays cobalt through the uniform 2px rounded elbow, and the lower `Follow saved link` pill aligns with `Continue in folder`. Direct-entry, unlinked, alternate, cycle, long-scroll, chapter-focus, and whole-UI narrow states were exercised live in Safari. Escape restores the trigger, Shift+Tab from the selector reaches Close, and chapter expansion retains focus. Production integration now follows this approved artifact in the real Workspace and remains running for final verifier review.

The detailed UX, responsive, accessibility, data, and empty-state contract is maintained in `design-concepts/navigation-trace/README.md`. Production integration is in `app/navigation-trace-model.ts`, `app/path-weave-dialog.tsx`, `app/workspace.tsx`, and `app/globals.css`, with focused model and workspace interaction coverage in `tests/navigation-trace-model.test.ts` and `tests/workspace-ui.test.tsx`. The deterministic prototype structures map to the production `PathWeaveDialog`'s `lane-headings`, `weave-list`, station slots, and transfer rows; its grid custom properties and narrow-container rules map to the production path-weave CSS, with the single-spine treatment applied at the 620px whole-window boundary; and its fixture transition identity/keyboard dismissal logic map to `appendProjectTrace`/`traceNavigationForFile` and the Workspace route-control handlers. The live 4179 review state is left running for final inspection.

## Current work: graph-derived link paths and leaner workspace sheet

- [x] Remove the redundant Notebooks, Canvases, Folders label, and file shortcut buttons from the workspace sheet
- [x] Derive the directory bar's linked-note chain from durable workspace connections instead of click history
- [x] Keep the filesystem path neutral while making every linked ancestor directly navigable
- [x] Handle branches, exact-page links, broken endpoints, missing notes, and cycles deterministically
- [x] Expose multiple valid paths without presenting separate branches as one false linear chain
- [x] Group parallel links, resolve owned file/object endpoints, and label bounded cycle revisits
- [x] Preserve the compact path capsule and complete scrollable link-path popover for overflow
- [x] Add focused model and interaction regressions
- [x] Re-run the full build, type, lint, and regression gate after the multi-path follow-up

The saved link table is now the authoritative source for linked breadcrumbs. Opening a destination directly can reconstruct its full upstream chain without replaying the clicks used to reach it. The derivation resolves object links and owned files to notebook locations, prefers a connection to the active page, chooses the most context-rich finite primary route, and uses stable creation-time/ID tie-breaking. Broken, missing, standalone-file, and non-note-routable endpoints are ignored. Back/Forward still restores the user's actual route state, but that transient journey no longer changes the durable directory bar.

When several valid routes exist, the compact capsule keeps the primary path stable and shows a route-count badge. The popover switches among bounded alternatives without mutating history. Equivalent links between the same owned pages appear as one edge with a parallel-link count; distinct exact-page and note-wide routes remain separate. The primary path is cycle-free, while alternate cycle participation may repeat a note once only and must display the explicit **Cycle revisit** qualifier. Enumeration returns at most eight paths of 64 steps and stops after 2,048 expansions, reporting truncation rather than risking unbounded graph work.

The workspace sheet now moves directly from Locations to its file tree. Note creation, folder creation, and importing remain available through the dashboard, workspace menu, folder actions, and full file-system surface.

Final verification on 2026-07-16: the expanded model and workspace interaction suites passed 80/80, including alternate-route selection, parallel-link grouping, owned-file resolution, and visible cycle-revisit qualification. `npx tsc --noEmit` and `npm run lint` passed. `npm test` completed the production build, both rendered-server checks, and all 170 Vitest tests across 14 files. No further local implementation work remains for this request.

## Current work: contain notebook material import choices

- [x] Trace the dialog overflow to the long imported URL widening its grid column
- [x] Constrain the dialog grid and ellipsize long source names inside the modal
- [x] Run focused import-dialog, type, lint, and rendered-browser verification

The notebook material import dialog now uses a zero-minimum middle grid track and zero-minimum spanning content, so a long PDF/PNG source name cannot push the close control or choice cards outside the modal. Long source names remain readable through single-line truncation within the available header width.

Verification completed on 2026-07-16: `npx vitest run tests/notebook-templates.test.tsx` passed 6/6; `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `git diff --check` passed. After reloading localhost, the rendered app exposed the corrected `minmax(0, 1fr)`, min-width, and truncation rules.

## Current work: contain file-system card action menus

- [x] Trace the menu’s leftward overflow into the file-location navigation
- [x] Anchor grid-card menus to the card content area and open them below the card
- [x] Run focused navigation, type, lint, build, and rendered-browser geometry verification

Grid-card action menus now use the full card-width action layer for positioning instead of the narrow action-button wrapper. The menu therefore stays in the explorer content column and opens below the card, leaving the folder navigation and card contents unobstructed. List-view and sidebar action menus retain their existing placement.

Verification completed on 2026-07-16: `npx vitest run tests/folder-navigation.test.tsx tests/notebook-templates.test.tsx` passed 17/17; `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `git diff --check` passed. In localhost, the menu measured 9px below the card and fully to the right of the navigation edge; its **Go to File** action remained functional.

## Current work: canvas text-box interaction reliability

- [x] Add an invisible 8px selected/editing frame so every text-box edge can drag without intercepting the central rich-text editor, links, or controls
- [x] Make resize/move pointer cleanup resilient to direct up, cancel, lost capture, and unrelated second-pointer movement
- [x] Clear selection, focused-editor state, DOM focus, and passive selection chrome when the notebook margin is clicked
- [x] Keep temporary wrap floats out of canonical authored markup, stabilize selection offsets during float rebuilds, and use flow layout so floats actually shape text
- [x] Keep the selected resize control and its hit target usable at reduced notebook zoom
- [x] Let a deliberate downward resize override auto-grow while preserving readable authored text
- [x] Keep resize pointer capture interactive after an existing text box is clicked off and reselected
- [x] Prevent the bottom page-filmstrip proximity overlay from blocking low resize handles
- [x] Add focused regressions and run focused, type, and lint checks

Selected or editing text boxes now expose a transparent, inward 8px perimeter hit band; the band is not rendered in passive reading state, and it leaves the central editor, inline links, resize/rotate controls, and drag affordance untouched. Pointer gestures retain a single active pointer, release capture on every terminal path, and cannot be mutated by an unrelated pointer. Clicking the notebook margin clears object selection, multi-selection, editor state, and DOM focus so passive text boxes cannot retain dashed or linked-object chrome.

Wrap exclusions now live in a block flow context rather than a flex formatting context, allowing their `shape-outside` geometry to affect text. Before a temporary float is rebuilt, the editor records a selection as authored-text offsets and restores it after insertion; authored/model comparison also uses canonical browser-parsed HTML to avoid harmless markup normalization resetting the editor.

Focused verification completed 2026-07-16: `npx vitest run tests/canvas-geometry.test.tsx tests/rich-text-layout.test.tsx` passed 24/24; `npx tsc --noEmit` and `npm run lint` passed. Main-workspace integration then passed `npm test`: the production build, 2/2 rendered-server checks, and 14 Vitest files with 152/152 tests. The full gate exposed and corrected a zero-size JSDOM frame-hit edge case without changing real browser hit geometry. The isolated worktree required `npm ci --ignore-scripts`; npm reported 16 pre-existing dependency-audit advisories, with no audit or dependency changes made.

Live Safari follow-up on 2026-07-16 reproduced a report that the active Phandalin body field would not move or resize while a rich-text selection/editor state still owned the pointer. Returning focus to the page and selecting the object frame restored the intended controls: keyboard nudging moved the field, the bottom-right handle resized it, and dragging the selected perimeter moved it. The field was left cleanly selected with its resize handle exposed; no additional source correction was required.

A second live report at 65% zoom exposed the remaining usability problem: the 18px resize control was transformed with the notebook page and rendered at only about 12 screen pixels. Notebook resize controls now counter-scale against page zoom, keep their bottom-right anchor fixed, and expose a larger invisible grab area plus a direct “Drag to resize” tooltip. Focused tests now verify the inverse-zoom contract across the supported 50–200% range.

Final verification on 2026-07-16: the focused precision and canvas interaction suites passed 14/14; TypeScript, ESLint, and the production build completed cleanly. After the user navigated to the current Shim Sham page at 78%, live Safari verification selected the body field, exposed the described resize control, and enlarged the field in both width and height with one drag. The resize control remained selected and available after the gesture.

The Phandalin-specific follow-up reproduced a different constraint: dragging the long body field upward changed its width but automatic grow-to-content immediately restored its height. A deliberate manual height reduction now fixes that height and clips visual overflow while retaining the authored text at its readable size; enlarging the field restores grow-to-content behavior. Switching away from grow also cancels any pending stale grow request. Existing shrink-to-fit template fields still remeasure from their unscaled authored layout and retain the established 8px readability floor. Focused coverage exercises the grow-to-manual-fixed-height transition before live Phandalin verification.

Final Phandalin verification on 2026-07-16: the focused canvas and rich-text suites passed 25/25, TypeScript and ESLint passed, and the production build completed cleanly. In Safari at 78%, an upward drag on the selected Phandalin body field reduced its visible bottom edge and kept the original readable font size instead of snapping back or collapsing the typography. The fixed-height field remained selected with the enlarged resize target available, and the workspace reported Saved locally.

The remaining reselect-only failure was in the gesture lifecycle rather than the peg styling: a captured pointer move still depended on bubbling back to the notebook stage, and the gesture existed only in React state. The resize/rotate handles now process their own captured move stream, while a synchronous gesture ref preserves the first move even when Safari delivers it before the reselect render commits. Regression coverage performs the exact click-off, reselect, and second-resize sequence while deliberately preventing the move from reaching the stage.

Reselect-lifecycle verification on 2026-07-16: the focused canvas and precision suites passed 15/15, TypeScript and ESLint passed, and the production build completed cleanly. Live Safari verification reopened Phandalin Page 1 after the development reload, selected the previously saved body field, dragged its resize peg to enlarge it, confirmed the handle remained active, and confirmed the workspace returned to Saved locally.

The low-handle report isolated a separate stacking problem: approaching the bottom of the notebook revealed the higher-z-index page filmstrip, whose wide transparent flex container intercepted pointer input above the still-visible resize peg. The filmstrip's transparent container now stays pointer-transparent in proximity, focus, coarse-pointer, and touch layouts; only real page thumbnails and navigation buttons accept pointer input. This keeps the controls usable without allowing their empty overlay area to block notebook objects beneath it.

Bottom-edge verification on 2026-07-16: the production build, both server-render checks, all 162 Vitest tests across 14 files, TypeScript, and ESLint passed. In live Safari at 68%, the selected Phandalin Page 2 field placed its peg directly inside the filmstrip overlay's former dead zone near the page bottom; dragging that low peg resized the field, retained selection, and returned the workspace to Saved locally.

## Current work: live font-size toolbar updates

- [x] Apply a valid font-size change while the size input remains focused
- [x] Keep the typed draft and existing Enter/blur clamping behavior for incomplete or out-of-range values
- [x] Coalesce live size edits into one ordinary Undo step
- [x] Add a focused regression and verify the running app updates the box and editor immediately
- [x] Run the complete production-build and regression gate

Font-size edits now apply on each valid in-range input event, so the selected text box and its contenteditable editor update before the toolbar loses focus. Live changes share one interaction boundary and therefore remain one Undo operation; empty, invalid, and out-of-range drafts still wait for Enter or blur before the existing 8–96px clamp is applied.

Final verification on 2026-07-16: `npx vitest run tests/workspace-ui.test.tsx` passed 38/38; `npx tsc --noEmit` and `npm run lint` passed; live preview verification showed a focused box move from 24px to 31px while the size input retained focus, and Undo restored 24px; `npm test` passed the production build, 2/2 rendered-server checks, and 14 Vitest files with 152/152 tests. No further work remains for this correction.

## Current work: Phandalin linked-note layout feedback loop

- [x] Trace the live Lost Mine → Part 1 → Phandalin failure to self-inflating wrap-float measurement
- [x] Make generated wrap floats end at stable obstacle geometry and add float-aware overflow measurement
- [x] Add focused rich-text regression for the Phandalin linked content and repeated grow sequence
- [x] Run the complete automated gates
- [x] Repeat the exact navigation, Back/Forward, and rich-text auto-growth checks in Safari

The remaining update-depth failure was not caused by the navigation setters named by the stale source map. On the Phandalin path, `rectangularTextWrapExclusions` clipped an obstacle to the current block bottom, and `installWrapExclusions` then rendered that exclusion as a float as tall as the current editor content box. Wrapped content could therefore extend the measured height, which enlarged the block, which enlarged the float, producing a strictly increasing height request that bypassed the earlier equal-height guard.

The correction keeps the obstacle's real lower edge, sizes each layout-only float to the stable exclusion extent, and measures overflow from authored rendered text rather than a generated exclusion's height. When exclusions are present, text ranges/elements are measured after float layout; raw `scrollHeight` remains the no-exclusion fallback. Height requests are deferred and coalesced to one animation frame per block, so valid mount-time corrections cannot recurse synchronously through layout effects.

Final verification on 2026-07-16: `npx tsc --noEmit` and `npm run lint` passed. `npm test` passed after the production build, 2/2 rendered-server checks, and 14 Vitest files with 149/149 tests passing. In Safari, three exact Lost Mine → Part 1 → first Phandalin journeys rendered **Phandalin Page 1** with no runtime overlay; the Back/Forward round trip also returned to Phandalin cleanly. A live edit grew the affected block from 892px to 1009px (+117px; editor 882px to 999px), then Undo restored the original content with the marker absent, **Saved locally**, and no overlay.

## Current work: wrapped text auto-grow update loop

- [x] Trace the maximum-update-depth failure to wrapped grow fields
- [x] Size wrap floats to the editor content box instead of its padded outer height
- [x] Make page updates and text-height requests idempotent against the latest workspace state
- [x] Run focused rich-text, type, lint, build, and live-browser verification

Wrapped text exclusions are floated inside the rich-text editor. Their height follows the rendered content box (excluding vertical padding), preventing the exclusion itself from manufacturing permanent overflow. A live Safari reproduction nevertheless showed that repeated layout/resize notifications could still schedule the same grow-height update using a render-captured height. Page updates now return the existing workspace state when the latest stored block already satisfies the request, stopping redundant layout commits and the resulting React update-depth loop.

Verification completed 2026-07-16: `npx tsc --noEmit`, `npm run lint`, and `npm run build` passed; `npx vitest run tests/rich-text-layout.test.tsx tests/workspace-ui.test.tsx` passed 52/52. In live Safari, reloading the same `localhost:3000` app removed the React error overlay. Appending five lines to the previously affected rich-text block expanded it normally with no runtime error; Undo plus a reload restored the original note and reported **Saved locally**.

Follow-up verification on 2026-07-16 after the error was reported again found that Safari was still displaying the pre-fix Vite development overlay. Its stack mapped `workspace.tsx:1026` and `:1069` to the old auto-grow code, while those lines in the current source are unrelated navigation setters. Reloading the existing Safari tab loaded the current bundle, cleared the overlay, and opened the previously affected **Shim Sham** note without recurrence. A fresh `npx tsc --noEmit` plus the focused rich-text/workspace run passed 52/52. This follow-up was therefore a stale development-page state, not a user-action error or a newly reproduced code defect.

## Consolidated usability correction — completed 2026-07-16

- [x] Make font-size entry, whole-box typography, Undo, and long-line wrapping reliable
- [x] Restore Page Settings and add safe web-link destinations plus notebook-wide Connections
- [x] Separate blue authored-link journeys from structural filesystem breadcrumbs
- [x] Repair canonical overlap wrapping, image resizing, off-page controls, and passive text-box outlines
- [x] Normalize note names, complete Go to File, add All Folders, simplify the starter workspace, and make batch moves atomic
- [x] Route dashboard imports directly to Imported Material while retaining notebook import choices
- [x] Complete the integrated build, type, lint, regression, and test-state-isolation gate

All requested corrections are integrated in the parent workspace. Formatting keeps an editor's last valid range available while toolbar controls have focus, but tracks actual editor focus separately so reading-mode outlines still become passive. Workspace UI tests now clear their own IndexedDB workspace record before each case, preventing page-creation tests from contaminating later filmstrip assertions while preserving within-test reload coverage.

Authoritative final-tree evidence (2026-07-16): `npm test` exits 0 after the production build, 2/2 rendered-server checks, and 14 Vitest files with 146/146 tests passing. `npm run lint`, `npx tsc --noEmit`, and `git diff --check` all exit 0. This supersedes the scoped worker notes below that intentionally deferred the full suite or reported persisted-test-state leakage.

Repository housekeeping on 2026-07-21 audited the eight detached `.codex/worktrees` used during this consolidation. Their core modules and focused tests were already identical to the committed parent result, their remaining differences were superseded worker variants, and they contained no non-regenerable ignored data. All eight stale worktrees were removed through Git after the audit.

## Current work: dashboard source imports

- [x] Route dashboard-initiated material imports directly to Imported Material
- [x] Keep notebook imports on the existing template-or-element decision flow
- [x] Add focused dashboard-versus-notebook import coverage

Dashboard imports now create standalone source-file records in Imported Material without exposing notebook placement/template choices. Imports initiated from within a notebook retain the existing explicit background, saved-layout, analysis, and separate-element options. Focused verification on 2026-07-16: `npx vitest run tests/notebook-templates.test.tsx` passed 6/6, including dashboard PNG/PDF routing and the notebook decision dialog.

## Current work: filesystem navigation, lean starter structure, and atomic multi-move

- [x] Normalize durable note titles at creation, rename, migration, and default normalization without replacing legitimate fallback labels
- [x] Make every file-system item menu—including folders, notes, files, and PDF file context—offer stable **Go to File** navigation
- [x] Add a real **All Folders** scope that lists the full folder hierarchy without creating a synthetic folder
- [x] Remove Inbox from the fresh starter workspace while preserving legacy Inbox folders, IDs, contents, and links during migration/load
- [x] Replace prompt-by-prompt moves with one destination picker, whole-selection validation, and one atomic undoable update for multi-selection and drag/drop
- [x] Parent consolidated verification: broader regression suite and final integration review

Compatibility: new workspaces place Quick capture in **New Notes** and no longer create an Inbox. Existing workspaces and legacy imports retain their Inbox records unchanged, so stored folder IDs and links never need rewriting. A batch move validates each selected item before committing: protected system folders cannot be moved, a folder cannot move into itself or a descendant, and a folder cannot be moved together with one of its descendants. Valid moves preserve stable IDs/links and keep the moved selection visible in its destination.

Focused evidence (2026-07-16): `npx tsc --noEmit` passed. `npx vitest run tests/workspace-model.test.ts tests/folder-navigation.test.tsx` passed 40/40, including durable whitespace/fallback title handling, legacy Inbox retention, All Folders, Go to File for folders and notes, multi-file destination selection and retained selection, atomic move rollback/cycle/system-folder rejection, and durable note-origin link naming. Parent integration then passed the authoritative 146/146-test gate recorded above.

## Current work: canvas overlap reflow and recoverable controls

- [x] Reflow overlapping text around canonical obstacle slices at every notebook zoom
- [x] Keep selected text-box controls reachable at page edges and recover geometry only when manipulated
- [x] Restore visible image resize handles, aspect-lock resizing, and cancelled-pointer cleanup
- [x] Make text-box chrome explicitly passive, selected, or editing rather than depending on focus state
- [x] Run the focused geometry, rich-text, precision, and TypeScript checks

Text wrapping now uses page-coordinate `shape-outside` float slices instead of flex-incompatible spacers or an initial-glyph filter, so a prior reflow cannot push later text into a previously ignored obstacle. Stored over-bound geometry remains visually untouched while reading; selecting it presents inward control proxies, and a move, resize, rotate, or keyboard transform recovers the object into the notebook page bounds. Image cards no longer override their resize/rotate affordances, Shift preserves their current aspect ratio, and cancelled/lost pointer capture clears the active gesture. Text boxes expose a deliberate passive/selected/editing state, leaving no reading-mode editing outline.

Focused evidence (2026-07-16): `npx tsc --noEmit` passed; `npx vitest run tests/canvas-geometry.test.tsx` passed 5/5; `npx vitest run tests/rich-text-layout.test.tsx tests/precision-workspace.test.tsx` passed 19/19. The geometry coverage explicitly compares 50% and 200% canonical wrap slices, verifies no passive recovery mutation, exercises edge-control proxy/recovery, tests image pointer cancellation plus Shift aspect lock, and asserts the explicit passive outline state. No full suite was run for this scoped correction.

## Current work: reliable rich-text editing, history, and wrapping

- [x] Keep font-size input as an editable draft and commit only on Enter or blur
- [x] Apply whole-box type changes consistently while preserving non-typographic inline formatting
- [x] Coalesce rich-text typing into one Undo step without competing with native input history
- [x] Wrap unbroken long strings and URLs inside text-box bounds
- [ ] Repeat the focused font-size replacement check in live Safari before closing the prior Safari-only acceptance note

Completed in the implementation worktree on 2026-07-16. Font-size input now permits select-all replacement and temporary blank/intermediate values without applying or clamping them until Enter/blur. When a box, rather than a text range, is the formatting context, its font-size/family is applied at block level and matching inline overrides are removed while bold, color, highlights, and links remain. Focused rich-text edits establish one application-history boundary; Undo first finalizes that boundary, preserves a compatible focused caret range, and does not intercept native Undo in ordinary inputs. Text blocks use box-sizing and aggressive word wrapping so URLs and other unbroken tokens stay within their bounds.

Focused evidence: `npx vitest run tests/rich-text-layout.test.tsx` passed 13/13; individual focused `tests/workspace-ui.test.tsx` cases for whole-selection size Undo, draft commit/clamping, mixed-format whole-box size, and repeated-typing Undo each passed. `npx tsc --noEmit` passed. Parent integration corrected the toolbar-focus interaction and isolated IndexedDB state between UI cases; the complete 146/146-test gate now passes.

## Current work: safer external links and notebook-wide connections

- [x] Make Page Settings open the Connections inspector without its opening pointer event closing it
- [x] Accept normalized `http(s)` and unambiguous bare-domain targets while rejecting unsupported, malformed, and credential-bearing schemes
- [x] Persist external targets as durable web connection records and preserve them through IndexedDB and `.lattice` round-trips
- [x] Add a de-duplicated notebook-wide Connections section for links on other notebook pages, with exact source/destination navigation and scope labels
- [x] Keep filesystem crumbs structurally distinct from the link journey and mark link-path segments blue in the long-trace popover
- [x] Run focused model, storage, UI, type, and lint verification

External links use the existing connection model with a `web` target whose ID is the canonical URL; this does not require a storage-schema change. The destination picker accepts explicit `http://` or `https://` URLs and conventional bare domains (including a numeric port), normalizes bare links to HTTPS, and rejects `javascript:`, `data:`, `file:`, credentials, whitespace, malformed input, and ambiguous protocol-like input. Activation validates once more and opens the destination in a new tab with `noopener,noreferrer`, leaving Lattice's Back/Forward journey unchanged.

The Connections inspector retains concise current-page and direct-note sections, then adds **Connections across this notebook** for records on other pages. A record is shown only once across those sections. Its direction and scope label distinguish a direct note link, page link, page/object link, filesystem link, or web link; activation follows the exact opposite endpoint for incoming records and the target for outgoing records.

The navigation-trace design decision is recorded in [`design-concepts/navigation-trace/README.md`](./design-concepts/navigation-trace/README.md): filesystem breadcrumbs remain the structural path, while blue trace segments communicate authored link traversal. The scrollable trace popover now exposes both layers without conflating them.

Focused verification completed on 2026-07-16: `npx tsc --noEmit` and `npm run lint` passed; `npx vitest run tests/workspace-model.test.ts tests/workspace-storage.test.ts` passed 33/33; the targeted web-link, Page Settings, and notebook-wide Connections interactions passed 3/3; and the long navigation-trace interaction passed 1/1. Parent integration isolated IndexedDB state between UI cases, and the complete workspace UI file plus authoritative 146/146-test gate now pass.

## Current work: template-aware precision text layouts

- [x] Add durable, portable writing-layout definitions for built-in and imported PNG/PDF templates
- [x] Make manual text-box creation and multi-box arrangement fast, baseline-precise, and zoom-independent
- [x] Add a reusable layout designer with page-aware application, idempotency, and authored-content protection
- [x] Add local, reviewable field suggestions for fillable/vector PDFs and raster/scanned templates
- [x] Complete the final repository-wide build, type, lint, regression, and acceptance audit

The implementation contract, architecture, interaction behavior, detection pipeline, delivery milestones, tests, and completion gates are defined in [`TEMPLATE_TEXT_LAYOUT_IMPLEMENTATION_PLAN.md`](./TEMPLATE_TEXT_LAYOUT_IMPLEMENTATION_PLAN.md). The safe default for unknown templates is background-only use. Automatic analysis proposes fields for confirmation; accepted layouts then reproduce deterministically across their configured notebook pages without paid services or hidden network dependencies.

### Execution log — 2026-07-14

- [x] Milestone 1 complete: schema-v3 layout/provenance model, migration, deterministic application, and model/storage coverage
- [x] Milestone 2 complete: precision editor interactions, shared snapping, baseline measurement, and multi-box editing
- [x] Milestone 3 complete: page-aware designer, import choices, saved-layout application scopes, and synchronization review
- [x] Milestone 4 complete: local PDF/raster analysis, per-source-page review, worker lifecycle, caching, and cancellation
- [x] Milestone 5 complete: final repository-wide gates and completion-criterion audit

The feature implementation is complete in the working tree. Existing unrelated UI, rich-text, test, and plan changes were preserved throughout the work.

Milestone 1 evidence (2026-07-14): `npx tsc --noEmit` passed; `npx vitest run tests/template-layout.test.ts tests/workspace-model.test.ts tests/workspace-storage.test.ts` passed 35/35. The new focused coverage validates schema rejection, durable color/provenance, current-page idempotency, safe authored/customized preservation, confirmed missing-field removal vs detachment, built-in and multi-page PDF source mapping, new-page instantiation, canonical raster/PDF transform behavior, and actual IndexedDB plus `.lattice` schema-v2 migration entry paths. Layout normalization now removes malformed optional layouts/field metadata while leaving legacy authored page content intact.

Milestone 2 evidence (2026-07-14): `npx vitest run tests/precision-workspace.test.tsx` passes 7/7. It drives notebook pointer gestures at 50%, 78%, 100%, 150%, and 200%, with exactly equal canonical creation geometry; verifies the screen-space tiny-drag fallback, live guide/measurement lifecycle, Alt bypass, Shift axis lock, group motion, and right/bottom anchored resize. It also compares the DOM first-line baseline marker against the shared 1px border + 4px chrome and measured text offset at every required zoom. Snapping candidates are pre-indexed at gesture start; the 420-field, 120-move pure timing gate remains below 16ms per move.

Milestone 3 evidence (2026-07-14): `npx vitest run tests/template-layout-designer.test.tsx` passes 4/4, covering real-surface 50%-scale resize anchoring, snapped/direct drawing with live measurement and Alt fallback, marquee/group operations plus keyboard nudge/duplicate/delete, and independent suggestion review/navigation for each source page. The safe import decision exposes Background only by default, explicit saved-layout scopes, and Suggest writing fields; focused import/PDF expansion coverage confirms a background-only page has no fields, discovered source pages retain authored content, and explicit all-scope layouts are applied only to correct new source pages.

Milestone 4 evidence (2026-07-14): `npx vitest run tests/template-analysis.test.tsx` passes 5/5. A mocked two-page PDF exercises PDF.js viewport-coordinate conversion, form widget, vector label/rule, and raster fallback extraction; it proves separate per-source-page cache reuse and targeted invalidation. The same suite proves worker progress/result caching and termination without cache on abort, direct PDF/image abort behavior, and PNG/PDF import-review cancellation leaving the post-import workspace with zero generated fields. Raster cell/rule analysis is local and emits reviewed guides/suggestions.

Durability evidence (2026-07-14): `npx vitest run tests/workspace-model.test.ts tests/workspace-storage.test.ts tests/template-layout.test.ts tests/template-analysis.test.tsx` passes 49/49; `npx vitest run tests/precision-workspace.test.tsx tests/workspace-ui.test.tsx` passes 38/38. The former adds page duplication with fresh block IDs and preserved template provenance, atomic save/apply/revise/synchronize undo/redo states, and actual `.lattice` export/import preservation of layout fields, guides, style, and provenance. The whole-selection formatting assertion now checks exact authored HTML equality rather than incorrectly assuming existing color/highlight spans are absent.

Application-scope evidence (2026-07-14): `npx vitest run tests/pdf-notebook.test.tsx tests/workspace-ui.test.tsx` passes 40/40. The rendered UI creates a saved one-field layout, applies it independently to the current page, a selected page, and all matching ruled pages, preserves authored text, and proves repeated application is idempotent. The PDF import workflow discovers three source pages and verifies that explicit **Current imported page** and **All imported matching pages** choices adapt the saved layout only to the requested pages.

Final automated gate evidence (authoritative final-tree run, 2026-07-14): `npx tsc --noEmit` exits 0; `npm run lint` exits 0 with no warnings; and `npm test` exits 0 after the production build, 2/2 rendered-server smoke checks, and 13 Vitest files with 126/126 tests passing. This supersedes all earlier partial-gate counts.

Live acceptance status (2026-07-14): an in-app browser run verified a ruled-template layout could be saved, safely applied, automatically instantiated on a newly created page, edited, and recovered with its authored text after a reload. Imported-file paths are covered through rendered user-upload integration tests—PNG/PDF Background only, saved-layout current/all scopes over discovered PDF source pages, and Suggest writing fields review/cancellation. A second native file-picker run was not attempted after the OS-level Computer Use session was explicitly stopped; this is an automation-environment limitation, not an untested product code path.

Completion audit (2026-07-14): every feature criterion in the implementation plan now has current-worktree evidence. Precision placement is zoom-independent and baseline-aware; built-in and imported template families have explicit background/layout/suggestion paths; current, selected, and matching scopes are deterministic and idempotent; authored/customized content is protected; analysis is local, reviewable, cancellable, cached, and worker-backed; and layouts/provenance survive history, page operations, migration, reload, and portable workspace round-trips. No unresolved regression remains in the final automated gates.

## Current work: persistent sidebar auto-hide

- [x] Restore the Workspace Sheet's default mounted state for dashboard and notebook proximity reveal
- [x] Preserve the mounted auto-hide sheet after ordinary outside clicks
- [x] Verify initial and reload behavior

The Workspace Sheet is now available through its edge proximity zone immediately after launch and reload, rather than requiring the toolbar toggle to mount it first. It remains mounted but visually auto-hidden, and outside clicks return it to that auto-hidden state instead of disabling it. Focused workspace, navigation, image, template, and PDF verification passed 50/50 on 2026-07-14.

## Current work: notebook formatting toolbar shortened at launch

- [x] Start the notebook's floating formatting toolbar in its shortened state
- [x] Preserve its expand/collapse toggle and dragging behavior
- [x] Run the focused toolbar regression

The floating formatting toolbar now opens shortened by default on notebook notes. Its existing expansion toggle and draggable position remain unchanged. Focused UI verification passed 31/31 on 2026-07-14.

## Current work: workspace sheet closed at launch

- [x] Initialize the Workspace Sheet/sidebar as closed when the app launches
- [x] Preserve existing dismissal, manual toggle, and dashboard/notebook proximity auto-hide behavior
- [x] Update startup and auto-hide interaction regressions
- [x] Run focused and complete verification

The Workspace Sheet now stays closed on launch and reload so the dashboard remains distraction-free. Its existing toolbar toggle, close control, outside-click dismissal, and dashboard/notebook proximity hiding behavior remain unchanged once opened. Focused Workspace, folder navigation, image-viewer, notebook-template, and PDF regressions pass 50/50. Complete verification on 2026-07-14 passed the production build, both server-render checks, all 89 Vitest tests across 9 files, TypeScript, and ESLint.

## Current work: freehand single-word lasso regression

- [x] Inspect the failed Characters → Xalia lasso in the live Safari workspace
- [x] Trace the over-selection to erased rendered-line boundaries, character line-box edge intersection, and block-spanning anchor markup
- [x] Select text only when the lasso encloses a character's visual center
- [x] Render multi-line selections as valid per-line inline anchors with shared durable metadata
- [x] Verify focused regressions, production build, type checking, and lint
- [x] Remove the persisted incorrect Xalia/Roskil/Tiberius link and repeat the live freehand Xalia test

Reproduced on 2026-07-14. A freehand loop intended for only `Xalia` created one durable range spanning `Xalia`, `Roskil`, and `Tiberius`; the final word `Lament` remained plain. The first correction made hit-testing require meaningful character enclosure and made cross-block anchors valid, but a second live Xalia-only test still selected the same three words. That result isolated the primary over-selection defect: browser `textContent` concatenated the three block lines as `XaliaRoskilTiberius Lament`, so whole-word promotion treated the first three rendered lines as one non-whitespace word. Character rectangle edge contact and invalid block-spanning anchor markup were additional precision and styling defects.

Whole-word expansion now receives structural boundaries whenever the rich-text walker moves between rendered block containers, preserving word breaks even when `textContent` omits them. Text lasso hit-testing also requires the visual center of a rendered character to fall inside the polygon before whole-word promotion, so merely grazing the tall line box of a neighboring line no longer selects that word. Range rendering wraps each participating DOM text segment in its own valid inline anchor while reusing the same durable source identity, keeping multi-line selections consistently blue without nesting block elements inside an anchor.

The focused rich-text suite passes 11/11, including structural rendered-line boundaries, neighboring-line grazing, and valid multi-line anchor reconstruction. The production build and both server-render checks pass, as do TypeScript and ESLint. The complete Vitest run passes 87/88; its only failure is the previously documented Focus Preview reset timing assertion (`media.scrollTop`), which passes when run alone and does not exercise lasso selection or inline links. The user removed the malformed link and confirmed on 2026-07-14 that a fresh Xalia-only freehand lasso worked in the live app.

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
- [x] Refine Link Peek into an anchored destination preview with context, Open/Pin/Close, hold-triggered persistence, keyboard preview, and no navigation before Open/click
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

### Sidebar responsiveness and dashboard autohide correction

- [x] Remove the delayed sidebar reveal and expand the left-edge proximity zone to 48px
- [x] Apply the same sidebar autohide/reveal behavior on the dashboard
- [x] Add dashboard and immediate-reveal interaction coverage
- [x] Prevent a queued Focus Preview zoom frame from overriding a later Reset action
- [x] Complete the full production test pass

Verification completed on 2026-07-14. The workspace sheet now reveals immediately within the outermost 48px of the left edge, hides after the pointer leaves its safe zone, and applies that same behavior while the dashboard is open. Full verification also exposed and corrected a stale Focus Preview zoom frame that could restore scroll after a Reset action. The production build, both server-render checks, all 89 Vitest tests across 9 files, TypeScript, and ESLint passed.

### Sidebar file-location action

- [x] Add a Go to File action to the Workspace Sheet file overflow menu
- [x] Open the containing folder in the dedicated file system with the file selected
- [x] Complete focused and production verification

Verification completed on 2026-07-14. The Workspace Sheet file menu now provides a direct route to the selected file's containing folder in the full file system, with that file selected. The focused folder-navigation suite, production build, both server-render checks, all 89 Vitest tests across 9 files, TypeScript, and ESLint passed.

The redesign is intentionally limited to application chrome and controls. Authored notebook and canvas material—including drawings, page templates, imported content, text colors, highlights, and linked-content blue—will retain its semantic color.

The underlying V1 behavior and faithful Focus Stage reconstruction are complete. The correction pass for navigation, previews, formatting-toolbar mobility, and top-right collisions found during hands-on use is implemented and verified.

### Top-right utility spacing correction

- [x] Remove the redundant reserved space between the local-profile avatar and workspace-menu control
- [x] Verify the focused layout regression and inspect the expanded utility pill live

Verification completed on 2026-07-13. The server-render regression and TypeScript checks passed. Live in-app browser inspection measured the expanded pill at its content-driven 218.3px width and confirmed exactly 2px—the standard topbar flex gap—between the GG avatar and workspace-menu button, with no browser warnings or errors.

The next iteration can concentrate on deliberately deferred concepts: collaboration, graph analysis, spaced repetition, presentation pathways, touch input, and optional advanced link visualizations. These remain outside the V1 boundary. Further explorer parity can add multi-selection, copy/paste and duplication, sortable detail views, and an optional user-chosen on-disk directory adapter where the browser supports the File System Access API. The current explorer remains local-first and portable across supported browsers.

AI assistance remains explicitly out of scope.

### Compressed portable workspace exports

- [x] Trace the `.lattice` export/import path and identify base64 attachment overhead as the primary format-level size cost
- [x] Add transparent whole-file compression while retaining import support for existing JSON `.lattice` files
- [x] Cover compressed round trips, legacy imports, invalid compressed input, MIME behavior, and measurable size reduction
- [x] Run focused storage tests and repository-wide type, lint, build, and test gates

Completed on 2026-07-16. New `.lattice` exports use a gzip transport wrapper around the existing portable JSON document when the browser provides the native Compression Streams API; unsupported exporters safely retain the prior compact JSON transport. The inner `lattice-workspace` format and schema version remain unchanged. Import detects the gzip signature before parsing and continues to accept all existing uncompressed backups, while corrupt gzip is rejected before any persisted workspace is replaced.

The binary-heavy benchmark uses 128 KiB of deterministic incompressible attachment data: the compact JSON/data-URL export measured 180,603 bytes and the gzip `.lattice` export measured 133,923 bytes, a 25.8% reduction that primarily recovers base64 transfer overhead. Text-heavy workspaces will generally compress further; already-compressed images and PDFs remain byte-for-byte intact after import rather than being lossily recompressed. Focused storage verification passed 9/9, including exporter and importer behavior when the relevant Compression Streams API is unavailable. Final verification passed the production build, both server-render checks, all 156 Vitest tests across 14 files, TypeScript, and ESLint.

### Persisted notebook page-title alignment audit

- [x] Inspect the live Safari notebook filmstrip and breadcrumb
- [x] Compare the displayed page labels with the page model, duplication logic, and load path
- [x] Identify the persisted-data boundary responsible for the mismatch
- [ ] Normalize legacy auto-generated page titles without overwriting deliberately customized titles
- [ ] Add regression coverage for loading a saved note containing `Page 1 copy` and repeated positional `Page N` labels
- [ ] Verify the corrected saved workspace in the live browser

The live `Artificer - Artillerist` note currently exposes ten stored page labels in this order: `Page 1`, `Page 1 copy`, `Page 3`, `Page 4`, `Page 5`, `Page 6`, `Page 7`, `Page 8`, `Page 3`, and `Page 4`. The filmstrip controls and breadcrumb render `page.title` verbatim, while the large heading and thumbnail preview come from the separate title text block. Current page duplication creates a sequential insertion title and renumbers compatible downstream automatic titles, but workspace loading only applies structural defaults and does not repair titles already persisted by the older copy behavior. Consequently, the corrected duplication code prevents new instances but cannot align this existing local IndexedDB workspace. The next correction should perform a narrow legacy-title normalization that preserves genuine custom page names.

### Dashboard recent-notes responsive containment

- [x] Prevent recent-note grid columns from imposing a width larger than their dashboard panel
- [x] Adapt the table based on its actual panel width, hiding the folder column when necessary while retaining updated dates and link counts
- [x] Verify the correction with type, lint, build, and a narrow live-dashboard resize

The Recent notes panel now uses zero-minimum grid tracks, so a narrow sibling layout cannot force its title, folder, date, or link-count cells beyond the panel border. Its responsive breakpoint is container-based rather than viewport-based: when the panel itself is too narrow for all four columns, Folder hides and Title, Updated, and Links remain contained and readable. At the supplied 1054px-wide desktop resize, the live dashboard retained each note's title, date, and link count while correctly hiding Folder; the production build, TypeScript, and ESLint also passed on 2026-07-14.

### File movement, workspace-sheet, zoom, keyboard, and wrapping correction

- [x] Keep the current file-system location visible after moving selected items and preserve an appropriate post-move selection without navigating to the destination
- [x] Prevent the folder currently being viewed—especially a protected system folder—from leaking into a multi-selection of its visible contents
- [x] Remove the redundant bottom Files section, move Trash into Locations, and reuse the Files-section All Files icon for the surviving All Files location
- [x] Remove the pinned Open File System button from the bottom of the workspace sheet while retaining the dedicated explorer routes
- [x] Remove the labeled Exact Zoom control and turn the percentage between the zoom buttons into the exact editable zoom field
- [x] Make Escape clear the same transient selection and UI state as clicking the empty page surface
- [x] Raise undersized application-chrome typography without changing authored note typography or established page geometry
- [x] Stabilize rectangular text wrapping so stale or non-intersecting obstacles cannot shift text or manufacture wrapping
- [x] Add focused regression coverage and complete type, lint, production-build, and automated interaction verification

Completed on 2026-07-16 with three supervised Luna/High background tasks covering file movement, workspace UI/keyboard behavior, and wrapping geometry. Moving items now keeps the explorer at its current location, filters post-move selection to items still visible there, and no longer carries the opened system folder into a multi-file move. The workspace sheet now has one consolidated Locations section with FileText for All Files and Trash in place, while the redundant Files section and pinned Open File System control are gone. Notebook and canvas zoom share the editable percentage field, Escape performs the full off-page selection reset, and undersized application chrome is one step larger without altering authored content.

Text-wrap exclusions now use the editor content-box origin and ignore authored-empty text blocks, preventing invisible boxes from manufacturing wraps or shifting visible text. Verification passed 114 focused interaction/model tests, TypeScript, ESLint, the production build, both server-render checks, and all 160 Vitest tests across 14 files. The screenshot referenced for any additional unnamed UI removals was not present in the task context, so no screenshot-only controls were guessed at; those would still require the image to be attached again.

### Shapes dock expansion exploration

- [x] Capture the live current notebook surface and proximity-revealed bottom dock as the authoritative visual reference
- [x] Explore basic shape selection plus direct arrow manipulation through tail, bend, and tip points
- [x] Correct the initial detached-popover direction so Shapes expands as one continuous dock surface
- [x] Preserve stacked-drawer and upward-expanding-dock concepts with notes in `design-concepts/shapes`
- [x] Select a single attached row with circle, square, triangle, and arrow only; omit variants and preview graphics
- [x] Replace the joined geometry with an independent shape rail separated from the dock by a small gap
- [x] Confirm the exact production spacing and rail dimensions during implementation
- [x] Implement shape insertion and persisted shape-specific data without changing existing text-block behavior
- [x] Add direct manipulation, keyboard/touch behavior, and focused regression coverage
- [x] Complete visual and production verification

Completed from the 2026-08-16 concept round and its selected
`05-gapped-shape-rail.png` direction. The production rail is a compact,
independent row centered above the active Shape control with an 8px gap and
only circle, square, triangle, and arrow choices. Primitive metadata persists
without converting legacy shape callouts. Arrows support direct tail, bend,
tip, and stroke manipulation; every primitive retains move, resize, rotate,
delete, keyboard activation, and link behavior. The pure SVG renderer is shared
with Focus Preview, and linked primitives retain semantic blue rendering.
Focused geometry, interaction, persistence, accessibility, preview, TypeScript,
lint, build, and full-suite verification are recorded in the completed compact
Shape rail section earlier in this plan.

### Focus Preview hold and pin persistence correction

- [x] Keep a hold-triggered Focus Preview visible after pointer release so its controls remain usable
- [x] Preserve a pinned Focus Preview while following links into another note
- [x] Continue clearing unpinned previews when a link navigation actually occurs
- [x] Add a regression covering hold release, pinning, and pinned navigation
- [x] Complete focused interaction, type, lint, production-build, server-render, and full automated verification

Completed on 2026-08-22. Releasing a held link now leaves its Focus Preview open instead of immediately tearing it down. Pinning changes the preview to its persistent dialog state, and link activation only clears a preview when it is still unpinned, so a pinned reference remains available while moving through linked notes. The focused preview regression, 95 surrounding Focus Preview/link/PDF/shape interaction tests, TypeScript, ESLint, the production build, both server-render checks, and all 353 Vitest tests across 31 files passed. ESLint retains six pre-existing unused-variable warnings in the navigation-trace design prototype and reports no errors.

### Focus Preview resize affordance and dark-mode correction

- [x] Replace the hairline corner marks with a clear, accessible resize control
- [x] Add hover, keyboard-focus, pressed, and dark-mode states for the resize affordance
- [x] Apply dark-mode styling to the preview shell, header, media stage, zoom controls, copy, footer, and actions
- [x] Render native note/page previews on their dark authored surface while leaving imported media source treatments intact
- [x] Add interaction and rendered-style regressions and complete live visual and production verification

Completed on 2026-08-22. Focus Preview now uses a 28×28 diagonal-resize icon button in the top-left header corner with a distinct hit target and clear hover, focus, and pressed feedback. The previous pair of one-pixel pseudo-element strokes is gone. In dark mode, every layer of the preview adopts the graphite application palette; native model-rendered note pages also receive dark page typography, templates, shapes, and attachment treatments, while bitmap and PDF previews retain their source appearance. Live browser review on an isolated local test origin confirmed the grip and complete dark preview visually. TypeScript, ESLint, the focused interaction and rendered-source checks, the production build, both server-render checks, and all 353 Vitest tests across 31 files passed. ESLint reports only the six pre-existing unused-variable warnings in the navigation-trace prototype.
## Writing layout menu concepts (2026-09-08)

- [x] Audit the current Design, Suggest, saved-layout, and Apply workflow.
- [x] Generate three distinct menu and workflow concepts.
- [x] Record the concepts, tradeoffs, shared rules, and recommendation.
- [ ] Build and test the selected code-native interactive prototype.

Recommendation: use the guided Layout Recipe for creation, compact Layout
Library cards for saved layouts, and the Layout Studio shell for advanced
editing. Concept images and full rationale are in
`design-concepts/writing-layout-menu/README.md`.
