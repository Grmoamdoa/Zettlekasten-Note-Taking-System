# Writing layout menu concepts

Created 2026-09-08 with the built-in image-generation tool. These concepts
reorganize the current Design layout, Suggest fields, saved-layout, and Apply
layout controls. They preserve automatic field review, Fit Lines, safe apply
scopes, local storage, and protection for authored text.

## Recommended product direction

Use **Layout Recipe** for creating a layout, then show saved layouts using the
compact cards from **Layout Library**. Open **Layout Studio** when a user edits
an existing layout or chooses advanced arrangement controls. This gives new
users one obvious path without taking direct editing away from experienced
users.

## Apply concept

![Preview and apply](./simplified-flow/step-3-apply-preview.png)

The original concept images remain the visual references for the Library and
Design views. This additional Apply concept shows sample writing, target-page
scope, and a concrete impact summary. Sample text is temporary and lets users
judge line alignment before the layout changes any pages.

## Concept 1 — Layout Recipe

![Layout Recipe](./concept-1-layout-recipe.png)

One guided sequence replaces the three equal-weight inspector actions:

1. Choose the background or source page.
2. Review automatically suggested fields and confidence exceptions.
3. Arrange and style fields on the page.
4. Save, preview, and apply to an explicit scope.

This is the clearest first-run workflow. It adds steps, so existing layouts
should have a direct Edit shortcut.

## Concept 2 — Layout Studio

![Layout Studio](./concept-2-layout-studio.png)

A single large workspace uses Suggest, Design, and Apply modes. Suggestions,
fields, and guides stay available in collapsible sections, while the footer
shows the apply impact before anything changes.

This is efficient for repeated template work and keeps context visible. It is
the densest concept and needs progressive disclosure for geometry and text
formatting controls.

## Concept 3 — Layout Library

![Layout Library](./concept-3-layout-library.png)

The inspector becomes a compact library of matching saved layouts. Each card
has Edit and Apply actions, while New layout offers Suggest from template,
Draw fields, or Start from saved layout.

This scales best when a user has several reusable layouts. It is heavier than
needed when only one layout exists, so the empty and single-layout states
should remain compact.

## Shared workflow rules

- Suggest fields should lead directly into review; users should not have to
  discover a separate design action afterward.
- Saving and applying are distinct choices, with **Save and apply** available
  as the normal completion path.
- Application scope remains Current page, Selected pages, or All matching
  pages, with protected-text counts shown before applying.
- High-confidence fields can be accepted together; exceptions remain visible
  and editable.
- Preview writing stays available throughout review and arrangement.
- Existing layouts expose direct Edit and Apply actions.

## Generation prompt set

All three images requested a high-fidelity 16:10 desktop UI mockup in the
existing warm, restrained Lattice visual language. Concept 1 specified a
four-step review recipe beside a journal page. Concept 2 specified a unified
studio with Suggest, Design, and Apply modes beside a weekly planner. Concept
3 specified saved-layout cards and a New layout menu beside a habit tracker.
Prompts required legible interface copy, thin neutral borders, subtle shadows,
blue-gray accents, and excluded generic analytics dashboards, dark mode,
gradients, logos, and watermarks.

## Next step

Build a code-native interactive prototype using the original Library and Studio
concepts plus the Apply visualization. Test first automatic suggestion within
Design, manual correction, editing a saved layout, previewing Fit Lines with
sample writing, and safely applying one layout to multiple pages.
