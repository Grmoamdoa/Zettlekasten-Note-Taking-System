# Public template universality evaluation

This evaluation uses three public, user-facing PDF templates with different visual grammars. The PDFs are fetched into the ignored `outputs/template-universality/public/` directory by [`scripts/evaluate-public-templates.ts`](../../../scripts/evaluate-public-templates.ts), rendered with Poppler at 144 DPI, and passed through the current raster `suggest field` detector. Red dashed boxes in the generated overlays are independent semantic writing regions; green boxes are detector suggestions. The source PDFs are retained only as local evaluation inputs and are not committed.

Run it from the repository root with:

```bash
node --import tsx scripts/evaluate-public-templates.ts
```

Sources and provenance:

| Fixture | Source | Visual grammar | Render |
| --- | --- | --- | --- |
| Vertex42 weekly planner | [printable-weekly-planner.pdf](https://www.vertex42.com/calendars/pdfs/printable-weekly-planner.pdf) | Portrait page; repeated ruled rows, seven day columns, Notes, task list, and call list | 1224 x 1584 |
| Adobe weekly planner | [Adobe-Acrobat-Template_Weekly-To-Do-List_UE.pdf](https://www.adobe.com/content/dam/dx-dc/us/en/acrobat/guides/to-do-list-template/download/Adobe-Acrobat-Template_Weekly-To-Do-List_UE.pdf) | Landscape page; six repeated checkbox/ruled groups plus three large blank sidebar regions | 1584 x 1224 |
| Cornell notes | [Cornell-Notes-Template-4.pdf](https://bpb-us-e1.wpmucdn.com/sites.northeastern.edu/dist/7/7597/files/2024/08/Cornell-Notes-Template-4.pdf) | Portrait page; colored Subject/Date cards, a two-column Cornell table, and a rounded Summary card | 1190 x 1685 |

## Current raster results

The script records independent expected geometry, union coverage of each semantic region by suggestions, the best region-to-suggestion IoU, and the number of suggestions that substantially intersect the region in `outputs/template-universality/public-template-analysis.json`. The `selected` column is the number shown as accepted by default; review-only suggestions are still present and can be accepted in the layout designer.

| Fixture | Candidates | Selected by default | Broad regions covered | Review boundary and remaining ambiguity |
| --- | ---: | ---: | ---: | --- |
| Vertex42 | 176 | 175 | 11/11 | Repeated rows and columns cover the seven schedules plus Notes, Prioritized Task List, People to Call, and Week of. The single isolated Week of rule is offered for review but remains unselected because it is not repeated; this avoids promoting one decorative or header-like rule automatically. |
| Adobe | 34 | 30 | 9/9 | Five ruled fields cover each of the six checklist groups. Top Priorities, Call + Email, and Next Week are detected from large shaded cards and remain review-only; the page's isolated top rule is also review-only. |
| Cornell | 7 | 2 | 5/5 | The Cue words and Notes table cells are split correctly and selected. Subject, Date, and Summary are detected from shaded cards for review, while two isolated decorative rules remain unselected. |

These results separate geometric coverage from automatic acceptance. A broad region counts as covered only when it has at least 35% exact union coverage and either a contained suggestion (IoU >= 0.25) or at least three independent row suggestions. Overlapping suggestions are unioned before coverage is measured, so one oversized field cannot inflate a region's score. The benchmark is intentionally not a claim of universal semantic inference: the detector has no OCR-dependent understanding of labels, and a plain borderless area with no distinct fill, rule, annotation, or vector boundary remains inherently ambiguous. Review is therefore required for shaded/freeform areas and isolated lines.

The overlays are generated at `outputs/template-universality/rendered/*-overlay.png` for visual review. They are ignored artifacts, like the downloaded PDFs and JSON report.
