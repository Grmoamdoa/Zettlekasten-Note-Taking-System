# Imported background aspect ratio

## Goal

Keep imported PNG and PDF template pages proportional to their source dimensions while preserving the existing 820×1060 coordinate space used by authored objects and template analysis.

## Progress

- [x] Add optional persisted source dimensions to imported page metadata.
- [x] Derive a rendered page height from source aspect ratio, with 820×1060 as the compatibility fallback.
- [x] Scale the canonical content layer uniformly in X and proportionally in Y so suggested fields remain aligned with the source background.
- [x] Feed image dimensions at import time and PDF page dimensions from PDF.js into page metadata.
- [x] Verify the integrated editor manually with a fresh landscape PNG: 1584×1224 source rendered as an 820×633.64 page, with 30 suggested fields saved/applied and four typed samples visibly aligned without glyph squashing or clipping; reload preserved the ratio, fields, and text.
- [x] Complete live verification with portrait and nonstandard-ratio PNG/PDF templates.

## Compatibility notes

The detector continues to emit canonical 820×1060 field rectangles. Runtime rendering maps that coordinate layer into the imported page's proportional height; existing workspaces without dimensions retain the prior geometry exactly.

The writing-layout review surface uses the same transform as the notebook page. A 1584×1224 landscape source therefore renders as a 410×316.82 review surface, and pointer Y coordinates are converted through the proportional scale before fields are saved.

Live follow-up completed on 2026-09-06 in a fresh local browser test notebook.
The portrait Cornell PNG (1190 × 1685) rendered as a 639.6 × 905.65 runtime
page at 78% zoom and a 410 × 580.54 designer surface; two suggested fields
were saved/applied, typed text remained visible, and reload preserved the
background, layout, field geometry, and text. The square authored form PNG
(1000 × 1000) rendered as 639.6 × 639.6 at runtime and 410 × 410 in the
designer; five fields were saved/applied, two lines fit without overflow, and
reload preserved the result. The portrait Cornell PDF rendered from a 1606 ×
2273 PDF.js canvas as a 639.6 × 905.21 runtime page; two fields, typed text,
and geometry also survived reload. No glyph clipping or page distortion was
visible in these checks.

The supplied `White Grey Minimalist Simple To Do List Planner - A4.pdf` was
also imported and analyzed live on 2026-09-06 after the reader-based PDF fix.
Its actual first-page source is 612 × 792 points (Letter geometry despite the
filename), matching the notebook's 820 × 1060 aspect ratio. Suggest fields
returned 33 raster candidates; the untouched default accepted 31 fields (29 at
90% confidence and two at 78%), leaving two 73% header candidates for review.
The accepted fields tracked the repeated planner rows and avoided the large
NOTES and REMINDER panels, and save/apply reported 31 fields added. Live typing
and reload preserved `Call dentist` and `Ship draft` and the 31-field layout.
The screenshot also exposed remaining detector limits: capsule/header border
rules were among the accepted candidates and the first visible left dashed rows
were not covered, so this template is evidence of a concrete review-needed
miss rather than universal semantic accuracy.

The earlier locked-host result is retained in the project history below as
historical evidence; no automated geometry test is failing for these dimensions.
