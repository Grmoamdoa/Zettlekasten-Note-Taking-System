# Reference-matched controls and note layout library

Scope: the Design-stage field inspector from Concept 2 and the note-level layout overview from Concept 1, as confirmed by the user. Both references are indexed in [the reference directory](../../../writing-layout-menu/README.md).

## Implementation

- Name, Text type, and Line spacing use paired label/control rows.
- Four-sided padding supports linked opposite sides and independent values when unlocked.
- Alignment uses three mutually exclusive buttons; field order is editable from the selected field header.
- Fit Lines derives typography from nearby horizontal guides and rejects unusable or materially irregular spacing.
- The field picker and advanced geometry/typography are disclosed separately.
- Writing layouts lists layouts matching any page in the active note, with template previews, Edit/Apply actions, Duplicate/Delete, and an explicit saved-layout chooser.
- Cross-page actions navigate to a matching page; a currently matching page remains selected.

## Verification status

Completed 2026-09-10. The initial iteration images exposed inherited CSS grid conflicts, a navigation overlap, and excessive field-picker height; the final CSS pass resolved those issues. The accepted captures are `final-design-desktop.png`, `final-library-desktop.png`, `library-phone.png`, `library-phone-chooser.png`, `design-phone.png`, `design-phone-alignment.png`, and `apply-landscape.png`. `design-desktop.png` and `design-multiline.png` remain useful intermediate interaction evidence.

Automated verification passed: production build, 2 rendered checks, 378 tests across 31 files, TypeScript, and ESLint with zero errors and six existing warnings in the pre-existing navigation prototype. Luna High independently reviewed the final visual set and found no material clipping or reference mismatch. The multi-page source-page regression is covered in `tests/template-layout.test.ts`.
