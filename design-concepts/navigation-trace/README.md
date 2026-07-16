# Long navigation-trace concepts

![Four long-trace interaction concepts](./long-trace-concepts.png)

## A · Collapsed middle

The capsule keeps the workspace, immediate origin, current note, and page visible. Older intermediate steps collapse behind one ellipsis control. This is the quietest default state, but the ellipsis needs a secondary surface to expose the entire trace.

## B · Trace popover

The capsule stays compact and adds a dedicated trace control. Its popover presents the complete journey vertically, so an arbitrarily long chain remains readable and every step can be a direct destination. This is the most reliable full-history inspection model.

## C · Adaptive capsule

Inactive steps compress into small chips and expand on hover or keyboard focus. It provides more context without opening another surface, but long traces will eventually exceed even the expanded viewport and hover-only discovery is insufficient by itself.

## D · Scrollable trace

The trace remains in one horizontal capsule with edge fades, directional controls, and drag/trackpad scrolling. It preserves spatial continuity but makes scanning and selecting distant steps less efficient than a vertical list.

## Recommended direction

The selected and implemented direction is a hybrid of A and B: keep the ordinary capsule compact with the immediate linked origin, current note, and page always visible; collapse older steps into a single trace button showing the complete step count; open B's vertical popover to display the complete chain. The popover grows to a capped height and scrolls vertically, which handles an arbitrarily long trace without widening or clipping the writing interface. Each row is keyboard reachable and directly navigable, with the current location marked and the relationships between steps visually connected.

C can inform the compact chip styling, while D is best reserved for trackpad exploration rather than the primary accessibility path.

Implementation completed on 2026-07-13. The popover opens at the newest/current step, scrolls upward through earlier history, retains repeated visits rather than deduplicating a real journey, and stores the full trace in Back/Forward entries. Same-note page changes preserve the journey; ordinary cross-note navigation starts a new one.

## Link journey and filesystem context — 2026-07-16 decision

The filesystem breadcrumb remains the structural baseline: it answers where the current note lives and continues to behave like a conventional folder path. The navigation trace answers a different question—how the reader arrived here by following connections. Combining those two into one undifferentiated chain would make folder containment look like an authored relationship.

The implemented hybrid keeps the compact capsule and vertical popover from A + B. In the popover, every historical link-path segment now has a blue node and blue connector, while the current note's filesystem path appears in a separately labeled neutral path row. Its folders remain keyboard-accessible destinations. The dedicated file explorer continues to use its native path bar as the authoritative filesystem navigator. This makes a long linked journey scannable without losing the note's durable filesystem home or misrepresenting ordinary folder navigation as a link traversal.
