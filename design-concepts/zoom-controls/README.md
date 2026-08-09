# Approved zoom-control concept

Generated and approved on 2026-08-09 using the existing Lattice workspace as
the visual reference. Earlier explorations were intentionally omitted from the
integration handoff; this directory retains only the direction implemented in
the product.

## Quiet Disclosure, two rows

![Quiet Disclosure, two rows](./05-quiet-disclosure-two-row.png)

The resting control is a compact editable percentage with a sibling chevron.
Opening it reveals exactly two horizontal layers: an annotated slider row, then
equal `Actual size` and contextual Fit actions. Notebook calls the second action
`Fit page`; Canvas calls it `Fit content`. Both use the application-level `⌘E`
shortcut.

The final trigger keeps the percentage and chevron visually balanced, supports
two- and three-digit values through the `200%` maximum, and avoids permanent
minus/plus buttons or duplicated zoom readouts.

### Approved interaction details

- `⌘−` and `⌘+` change zoom by 10 percentage points.
- The slider changes zoom in 1-point increments.
- `⌘0` restores actual size (`100%`).
- `⌘E` fits the active Notebook page or Canvas content.
- Exact percentage entry remains directly editable.
- Escape, outside click, and action selection close the popover with focus
  restored appropriately.

### Implementation

The shared control is implemented in `app/zoom-controls.tsx`, with fit and
content-bound helpers in `app/zoom-geometry.ts`. Focused interaction and
geometry tests cover the control, and live desktop/mobile checks confirmed the
two-row layout, contextual labels, fit behavior, viewport containment, and a
clean browser console.
