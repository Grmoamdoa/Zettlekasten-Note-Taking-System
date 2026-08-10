# Electric Ink lasso

Approved on 2026-08-10 as the live drawing treatment for the link lasso.

Approved reference: [electric-ink-active-lasso.png](./electric-ink-active-lasso.png)

The active lasso uses a solid cobalt path, restrained cyan glow, subtle interior
wash, fading particles along the newest part of the stroke, and a white-ringed
live endpoint. The contour stays visually open until pointer release and no
rectangular bounds box is shown.

This visual pass does not change selection semantics. Text remains
character/word precise, non-text objects remain whole-object selections, and
new drawing links continue to select whole strokes. Candidate feedback, item
counts, cancellation messaging, accessibility details beyond reduced motion,
and legacy-region treatment remain a separate design decision tracked in
`PROJECT_PLAN.md`.
