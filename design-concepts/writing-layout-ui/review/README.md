# Visual fidelity review — 2026-09-08

Status: this document preserves the original before-state review. Implementation was subsequently authorized; see `after/README.md` for fix verification. A Luna High subagent independently audited the five key screenshots and the concept; the primary reviewer then visually rechecked the three P1 screenshots. Pixel measurements and source causes below come from the primary live DOM/source review, not inference from screenshot pixels.

Reviewed the current worktree UI at `http://localhost:3011` against Concept 2 and all six PNGs in the parent `writing-layout-ui` folder. Used the existing **Landscape aspect QA** layout: 30 short-text fields on an imported planner, 16 guides, and four authored boxes reported as preserved. No layout was saved, applied, duplicated, or deleted. No application source, existing plan, or reference image was edited. All review artifacts are in this folder. The temporary worktree server was stopped and browser viewport override reset after review.

Viewports: Design at 1440×900, 768×1024, and 390×844; Apply at those sizes plus 844×390. Exercised later-field selection, Design writing preview, inspector scrolling, all three Apply scopes, all sample styles, sample writing off, and Back to Design. Selected-pages mode had one matching page available. This was a visual review, not a test of committing layout changes. No build/unit tests were run.

## Prioritized findings and concrete changes

### P1 — Phone Apply clips its primary action

At 390×844 the dialog is 390px wide but its header, body, controls, and footer measure approximately 503px. `Apply safely` occupies x=399.6–485.6, entirely outside the visible dialog. Back to Design is partially clipped. The preview is displaced to the right; sample controls and impact require a small inner scrolling region. Focusing an offscreen control shifts clipping to the left instead of producing a usable responsive layout.

Evidence: [initial Apply](06-apply-narrow-390.png), [selected pages](10-apply-narrow-selected-pages.png), [scrolled controls](11-apply-narrow-controls-scrolled.png).

Change: constrain all Apply grid children with `min-width: 0`; use a `minmax(0, 1fr)` mobile column; make the paper's layout wrapper reflect its fitted size; give the header a deliberate mobile arrangement and let footer actions wrap within the dialog. Keep preview/controls in a usable scrolling body. Relevant source: `app/globals.css:1457`, `:1462`, `:1466`, `:1522`, `:1528`.

Acceptance: at 390×844 all actions, labels, and controls stay within the viewport without horizontal scrolling or focus-induced horizontal shifts.

### P1 — Design centers oversized paper before the scroll origin

At 390×844, with canvas scrollTop/scrollLeft both zero, the canvas begins at x=12/y=108 and measures 366×430, while paper begins at x=-10/y=58 and measures 410×530. Thus the top and left paper edges are outside the scroll origin. The planner title and left labels are cut off. At 768×1024 the same 430px canvas height crops the top of the paper even though horizontal space is plentiful.

Evidence: [initial phone Design](15-design-narrow-initial.png), [tablet Design](14-design-tablet-768.png), [phone inspector after focusing Name](05-design-narrow-scrolled.png).

Change: calculate fit from both available width and height, or place full-sized paper in a scroll-sized wrapper with safe start alignment when it exceeds the viewport. Avoid centering overflowing content before x=0/y=0. Relevant source: `app/globals.css:1305`, `:1407`, `:1534`–`:1536`.

Acceptance: every paper edge and field remains reachable at scroll origin and through normal scrolling, with no negative unreachable overflow.

### P1 — Short landscape Apply lets paper cover the header

At 844×390, the 530px paper cannot fit the available body height. It paints upward over the title and workflow navigation and extends through the lower area. Scope choices are clipped below the small controls viewport. The primary footer action remains visible, but the preview obscures the workflow.

Evidence: [short landscape Apply](13-apply-short-landscape-844.png).

Change: fit the paper to available body height or contain it in an independently scrolling preview. Add a height-aware layout rule; the width-only 780px breakpoint does not cover this case. Relevant source: `app/globals.css:1457`, `:1467`, `.layout-apply-page-shell` at `:1473`, `:1522`.

### P2 — Workflow headers differ from the concept, with an Apply regression

Concept 2 has a centered title above the three steps. Live Design places its title left of the steps; at phone width it wraps to two lines, and the close target overlaps the right side of the Apply tab. Measured phone close bounds are x=344–378 while the stepper extends to x=372. The saved final Design screenshot already shows the desktop side-by-side arrangement, so that portion is an unresolved concept difference rather than a new regression.

Live Apply renders two steps inside the shared three-column stepper, leaving an obvious empty third cell. Unlike the saved Apply references, the current dialog sits at the top of an opaque warm backdrop, hiding the notebook context rather than floating over a dimmed notebook. Design's serif title also becomes a smaller sans-serif title in Apply.

Evidence: [desktop Design](01-design-desktop-30-fields.png), [desktop Apply](07-apply-desktop-selected-pages.png), [phone Design](15-design-narrow-initial.png).

Change: explicitly scope Design and Apply header/backdrop rules. Use one column with separate title and stepper rows for Design, reserve space for close, and either use two actual columns for Apply or intentionally implement the same three-step workflow. Restore a centered dimmed Apply modal to match saved references, or deliberately unify Apply with the full-window workspace. The more-specific `.template-layout-designer > header` flex rule overrides the later `.layout-studio-header` grid declaration. Relevant source: `app/globals.css:1250`, `:1284`, `:1287`, `:1296`, `:1386`, `:1462`; `app/workspace.tsx:5409`–`:5414`.

### P2 — Dense Design fields and inspector lose the concept's readability

The 30-field state makes short fields carry both field names and origin/confidence text in very little height. Labels appear clipped/overprinted, and every field shows a relatively prominent blue southeast handle. Concept 2 gives strong handles only to the selected field and uses quieter overlays elsewhere. Desktop's 340px inspector shows only the upper portion of the focused editor below the field index; most typography and padding controls require scrolling. The paper itself occupies less than half the canvas width at 1440×900; this portrait fixture differs from the landscape concept, so this is a layout-density comparison, not a demand to distort the source aspect ratio.

Change: show names/confidence in the inspector or hover label for small fields; render handles only for selected fields; use readable common controls and put geometry/advanced typography behind disclosure. Consider fit/zoom controls to use canvas space while preserving source aspect ratio. Relevant source: `app/template-layout-designer.tsx:294`; `app/globals.css:1304`, `:1308`, `:1409`.

Evidence: [dense desktop](01-design-desktop-30-fields.png), [field 17 selected](03-design-selected-field-17.png).

### P2 — Preview retains editing decoration; several handles imply unsupported actions

Design writing preview removes the resize buttons but retains the selected field's blue fill/outline, so it is not a clean view of the writing result. Source inspection also confirms that seven of the eight displayed handles are decorative: the handle overlay has `pointer-events: none`; only the southeast button invokes resize. This handle behavior is source-confirmed, not drag-tested, to keep the review non-editing.

Change: explicitly clear selected decoration in preview. Implement directional resizing for displayed handles or show only the supported handle. Relevant source: `app/template-layout-designer.tsx:294`; `app/globals.css:1309`, `:1410`–`:1420`.

Evidence: [Design preview](02-design-preview-desktop.png).

### P3 — Sample options provide limited variation for short fields

Everyday notes and Lorem ipsum both produce `Sample entry` in all 30 short fields. Field labels works. Source confirms the short-text return precedes the Lorem branch (`app/workspace.tsx:133`–`:142`). Turning sample writing off substitutes field labels but still says “Sample writing is temporary.” This limits the usefulness and clarity of preview, rather than preventing the flow.

Change: choose sample style before the short-text branch; provide short Lorem content, and make the preview caption reflect labels/sample-off state. Relevant source: `app/workspace.tsx:133`, `:5418`, `:5422`.

Evidence: [Lorem](08-apply-desktop-lorem.png), [field labels](09-apply-desktop-field-labels.png).

## What worked

- Desktop Design preserves the warm workspace, serif title, collapsible count-first inspector, and persistent footer from the latest saved implementation.
- The 30-field index scrolls and selecting field 17 updates the focused editor. Phone inspector fields can be reached by scrolling/focusing, although this involves multiple scrolling areas.
- Desktop Apply keeps scope, sample selector, impact summary, and all footer actions visible at 1440×900. Tablet Apply actions remain visible at 768×1024.
- Current page, Selected pages, and All matching pages switch correctly in the reviewed one-matching-page fixture. The impact reports one matched page and four existing boxes preserved. No actual Apply operation was performed to validate preservation.
- Field-label preview, sample toggle state, and returning to Design work.

## Next steps

1. Fix phone Apply horizontal overflow, Design's negative paper overflow, and short-height Apply containment.
2. Separate or unify workflow header/backdrop styling deliberately; remove the empty Apply step cell and close/tab collision.
3. Refine dense-field labels and the selected-field inspector; clean up preview decoration and handle affordances.
4. Recheck the same four viewport sizes with short fields and a mixed multiline layout before accepting fidelity. This pass used the existing 30-short-field layout; mixed multiline and newly analyzed suggestion states remain unverified.

## Screenshot index

| Screenshot | State |
| --- | --- |
| [01](01-design-desktop-30-fields.png) | Desktop Design, 30 fields |
| [02](02-design-preview-desktop.png) | Desktop Design writing preview |
| [03](03-design-selected-field-17.png) | Desktop Design, later field selected |
| [04](04-design-narrow-390.png) | Phone Design, later field selected |
| [05](05-design-narrow-scrolled.png) | Phone Design, inspector scrolled to Name |
| [06](06-apply-narrow-390.png) | Phone Apply, Current page |
| [07a](07-apply-desktop-current-page.png) | Desktop Apply, Current page |
| [07b](07-apply-desktop-selected-pages.png) | Desktop Apply, Selected pages |
| [08](08-apply-desktop-lorem.png) | Desktop Apply, Lorem ipsum |
| [09](09-apply-desktop-field-labels.png) | Desktop Apply, Field labels |
| [10](10-apply-narrow-selected-pages.png) | Phone Apply, Selected pages |
| [11](11-apply-narrow-controls-scrolled.png) | Phone Apply, controls scrolled |
| [12](12-apply-tablet-768.png) | Tablet Apply |
| [13](13-apply-short-landscape-844.png) | Short landscape Apply, sample off |
| [14](14-design-tablet-768.png) | Tablet Design |
| [15](15-design-narrow-initial.png) | Phone Design, initial scroll origin |
