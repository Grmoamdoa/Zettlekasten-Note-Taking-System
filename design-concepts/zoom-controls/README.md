# Zoom-control concept round

Generated on 2026-08-09 with the built-in ImageGen path, using
`design-concepts/focus-stage-v2/editor-with-link-peek.png` as the edit target
and visual reference. The concepts deliberately change only the bottom-right
zoom surface so their interaction density and visual weight can be compared.

## 01 — Scale Rail

![Scale Rail](./01-scale-rail.png)

A persistent, one-row control that keeps every common action visible. The
slider adds quick coarse adjustment while the percentage remains directly
editable. This is the lowest-risk evolution of the current control.

Prompt:

> Use case: precise-object-edit. Asset type: desktop knowledge-workspace UI
> redesign concept. Input images: Image 1: edit target and exact visual-style
> reference. Redesign only the bottom-right zoom control in Image 1 as Concept
> A, a compact “Scale Rail.” Preserve the entire rest of the screenshot
> exactly. Replace the current large rounded zoom island with a slimmer
> 36px-high horizontal rail anchored in the same bottom-right area. Layout left
> to right: minus icon button, thin short tick-track with a small circular
> position indicator, editable text “100%”, plus icon button, then a subtle
> separator and fit-to-view corner icon. Use restrained warm-white glass, 1px
> neutral border, 8px corner radius, almost no shadow, 32px touch targets,
> black/gray icons, and semantic blue only for the active track indicator.
> Change only the zoom control; no extra labels, badges, logos, or watermark;
> practical shippable UI, not concept art.

## 02 — Zoom Disclosure

![Zoom Disclosure](./02-zoom-disclosure.png)

A quiet default button opens a precision popover with a slider, useful presets,
and step controls. This minimizes persistent chrome while adding the clearest
route to future options such as selection fit.

Prompt:

> Use case: precise-object-edit. Asset type: desktop knowledge-workspace UI
> redesign concept. Input images: Image 1: edit target and exact visual-style
> reference. Redesign only the bottom-right zoom control in Image 1 as Concept
> B, a compact “Zoom Disclosure” control. Preserve the entire rest of the
> screenshot exactly. Replace the current broad rounded zoom island with one
> 40px-high warm-white button showing a viewfinder icon, editable “100%”, and a
> downward chevron. Directly above it, show an opened 196px vertical popover
> with a precision slider, preset buttons “Fit”, “100%”, “200%”, and quiet minus
> and plus controls with keyboard hints. Use 8px corner radii, hairline neutral
> borders, editorial spacing, nearly flat shadows, and one cobalt-blue slider
> thumb. Change only the zoom area; no extra labels, badges, logos, or
> watermark; practical production UI, not concept art.

## 03 — Bare Corner HUD

![Bare Corner HUD](./03-bare-corner-hud.png)

Independent controls remove the visual weight of a shared panel entirely. The
tradeoff is a larger overall footprint and weaker grouping, especially when the
canvas behind the controls is visually busy.

Prompt:

> Use case: precise-object-edit. Asset type: desktop knowledge-workspace UI
> redesign concept. Input images: Image 1: edit target and exact visual-style
> reference. Redesign only the bottom-right zoom control in Image 1 as Concept
> C, a “Bare Corner HUD” with no enclosing pill. Preserve the entire rest of the
> screenshot exactly. Remove the current horizontal rounded island. Arrange
> four independent 34px warm-white square controls in a precise two-column grid
> with 6px gaps: minus top-left, plus top-right, a wider editable “100%” field
> spanning both columns, and a fit-to-view icon centered below. Each control has
> a 1px neutral border, 7px radius, and nearly invisible shadow; the group has
> no shared background or outer border. Add a hairline cobalt focus ring only
> around the percentage field. Change only the zoom control; no extra labels,
> badges, logos, or watermark; practical shippable UI, not concept art.

## 04 — Quiet Disclosure

![Quiet Disclosure](./04-quiet-disclosure.png)

This refinement removes the preset grid, duplicate zoom readout, viewfinder,
and dedicated step-button row from Zoom Disclosure. The resting state is a
single percentage trigger. When opened, shortcut hints are folded into the
slider and action rows as small muted annotations rather than given their own
space or button weight.

Prompt:

> Use case: precise-object-edit. Asset type: desktop knowledge-workspace UI
> redesign concept. Input images: Image 1 is the edit target and visual
> reference. Replace only the bottom-right busy zoom disclosure control with a
> much quieter “Quiet Disclosure” concept. Preserve every other UI element,
> layout, typography, canvas content, sheets, toolbar, colors, and geometry
> exactly. Closed/resting trigger at bottom right: one compact warm-white
> 96×36px control reading “100%” followed by a small upward chevron because the
> popover is open. No viewfinder icon, no permanent minus/plus buttons, no
> outer wide island. Open popover directly above, 172px wide and restrained.
> It contains only: first row, tiny muted keyboard shortcut capsule “⌘−”, then
> a thin zoom slider with one small cobalt-blue thumb, then tiny muted capsule
> “⌘+”; the shortcut capsules are annotations, not buttons. Second row: plain
> text action “Actual size” with a tiny right-aligned “⌘0” keyboard capsule.
> Third row: plain text action “Fit page”; do not show a shortcut for Fit page
> unless assigned. Use 1px neutral borders, 8px radius, warm-white surface,
> almost no shadow, compact 32–34px row rhythm, restrained black/gray type.
> Only the slider thumb uses cobalt blue. Text verbatim: “100%”, “⌘−”, “⌘+”,
> “Actual size”, “⌘0”, “Fit page”. Change only the zoom control area; no preset
> chips, no 200%, no separate plus/minus button row, no keyboard hint bar, no
> viewfinder icon, no duplicate percentage, no extra labels, badges, logos, or
> watermark. Shippable product UI, not concept art.

## 05 — Quiet Disclosure, two rows

![Quiet Disclosure, two rows](./05-quiet-disclosure-two-row.png)

The open control now has only two vertical layers. The slider and its step
shortcuts occupy the first row; `Actual size` and `Fit page` share the second
as equal actions. The approved application-level Fit shortcut is `⌘E`; it is
handled in both Notebook and Canvas, including while a rich-text editor has
focus, so the native browser/macOS default is not invoked.

Prompt:

> Use case: precise-object-edit. Asset type: desktop knowledge-workspace UI
> redesign concept. Input images: Image 1 is the edit target and exact visual
> reference. Replace only the open bottom-right zoom control with a more
> compact two-row version. Preserve every other part of Image 1 exactly. The
> closed trigger remains directly below the popover: one compact warm-white
> 96×36px control reading “100%” with a small upward chevron. The open popover
> is a single restrained warm-white card about 220px wide with exactly two
> horizontal rows. Top row: a tiny muted keyboard capsule “⌘−” at the left, a
> thin zoom slider across the middle with one small cobalt-blue thumb, and a
> tiny muted keyboard capsule “⌘+” at the right. These capsules are shortcut
> annotations, not buttons. Bottom row: two equal-width clickable action
> regions on the same row, separated only by one subtle vertical hairline. The
> left action reads “Actual size” with a tiny right-aligned “⌘0” capsule. The
> right action reads “Fit page” with a tiny right-aligned “⌘E” capsule. Use one subtle
> horizontal hairline between the slider row and action row. Use 1px neutral
> outer border, 8px radius, almost no shadow, compact 34–36px row height, and
> restrained black/gray typography. Only the slider thumb uses cobalt blue.
> Text verbatim: “⌘−”, “⌘+”, “Actual size”, “⌘0”, “Fit page”, “⌘E”, “100%”.
> Exactly two rows inside the popover; Actual size and Fit page must share one
> row; no third row, preset chips, 200%, separate minus/plus button row,
> keyboard hint bar, viewfinder icon, extra labels, badges, logos, or
> watermark. Change only the zoom-control area. Shippable product UI, not
> concept art.

## Current recommendation

Use **Quiet Disclosure, two rows** as the base direction. Keep the collapsed
state to the editable percentage and chevron. In the open state, the slider
supplies fast adjustment, while `⌘−`, `⌘+`, and `⌘0` remain discoverable as
compact annotations. Pair `Actual size` and `Fit page` on one action row, with
`⌘E` as the application-level Fit shortcut. Notebook uses the accurate
contextual label `Fit page`; Canvas uses `Fit content` with the same shortcut.

## Implementation status

The approved two-row control is implemented as React/CSS in
`app/zoom-controls.tsx`, with shared geometry helpers in `app/zoom-geometry.ts`.
The resting trigger is approximately 96×36px, the editable percentage and
chevron are sibling controls, and the popover has exactly two rows: annotated
slider first, equal `Actual size`/contextual Fit actions second. Focus
restoration, outside click, Escape, exact entry, 1-point slider updates, and
10-point shortcut stepping are covered by focused tests. The remaining gate is
the repository’s full test/build check plus live Notebook and Canvas visual
verification. That gate is now complete: the full build/render/Vitest suite
passes, and live checks at 1280×720 and 390×844 found no console warnings or
errors, no popover/rail/panel collisions, and correct Notebook/Canvas labels
and fit behavior. There is no remaining zoom-specific work.
