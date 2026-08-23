# Shapes dock expansion concepts

These concepts use the live Focus Stage interface captured on 2026-08-16 as
the layout and styling reference. Earlier side-sheet and toolbar studies were
treated as historical context only.

## Directions

- `01-stacked-drawer.png` — a roomy two-tier drawer with the shape library and
  arrow editor above the existing tools, contained by one shell and shadow.
- `02-upward-expanding-dock.png` — a tighter instrument-panel treatment where
  the dock itself grows upward and the added controls remain visually anchored
  to the active Shape tool.
- `03-single-row-extension.png` — the selected direction: one attached row
  containing only circle, square, triangle, and arrow, with no variants,
  labels, secondary controls, or preview graphics.
- `04-modular-stacked-rail.png` — keeps the selected row and placement while
  replacing the organic joined silhouette with two crisp rectangular tiers
  meeting at a flat seam.
- `05-gapped-shape-rail.png` — the current direction, with the same compact row
  centered above Shape but separated from the dock by a restrained 8px gap.

Both directions keep the shape palette inside the dock's continuous surface
and show an arrow manipulated through tail, bend, and tip points. The second
direction is the stronger fit for a compact dock-first interaction; the first
leaves more room if arrow styling grows beyond the initial controls.

The final refinement removes that extra depth entirely. Shape-specific editing
belongs on the object itself, so the dock extension only chooses what to place;
the arrow's tail, bend, and tip handles appear on the authored arrow.

The current geometry refinement is the modular stacked rail. The lower dock
retains its normal rectangular capsule, while the shape row sits directly above
it as a compact manufactured tier rather than flowing into it organically.

The latest feedback removes the junction as well. A small gap preserves the
preferred placement and clear relationship to Shape while allowing both the
rail and dock to keep simple, independent rectangular silhouettes.

## Implementation status

Implemented on 2026-08-16. The final concept is now the production Shape tool:
an independent single-row rail with an 8px gap, four primitive choices, and no
variants or preview controls. Primitive shapes persist as page blocks. Arrows
retain normalized tail, optional bend, and tip points and expose authored points
directly when selected. Arrows are placed with two clicks/taps as a straight
segment, with a live directional preview between points. Straight arrows show
only tail and tip; pulling anywhere on the shaft creates the persisted bend and
continues the same drag. Large pulls expand the editable footprint without
moving the endpoints. Lasso-linked primitives, including arrows, adopt the same
semantic link blue as linked text while unlinked shapes and legacy rich-text
shape callouts remain compatible. Focus Preview/Link Peek reuse the same
primitive SVG renderer so linked shapes remain visible away from the authored
page.

Linked primitive shapes intentionally do not render the generic link-cue badge:
their full object bounds remain the pointer target, and the linked primitive
container is a keyboard-focusable link for Enter/Space activation or Shift+Enter link
preview. Linked text and imported content retain their compact cue marker.

The arrowhead is calculated from the arrow block's physical dimensions and
final tangent rather than an SVG marker stretched through the normalized
viewBox. It therefore stays triangular and correctly oriented in wide,
shallow, tall, reversed, and curved arrow layouts. Its fixed physical length
and base width remain unchanged as the arrow is redirected or reframed. The
visible shaft ends beneath the filled triangle, preventing its round end cap
from protruding beyond the point while preserving the rounded tail.
