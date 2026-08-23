# Long navigation-trace concepts

## Planned redesign: restored breadcrumb and contextual path weave — 2026-07-16

Visual review retained the established directory bar from `current-breadcrumb-reference.png` and rejected the replacement compact-locator treatment. The redesign now preserves that familiar breadcrumb and attaches the expanded **path weave** from the selected rail-switching concept to its circular path control. The new panel explains mixed saved-link and filesystem movement without changing the directory bar's established scan.

### Review-artifact checkpoint

The deterministic code-native prototype in `prototype/` is ready for user review; it remains a presentation specification and makes no production-code changes. Its 728px desktop panel was tuned through repeated same-size Safari comparisons and a 50% panel overlay with `mixed-journey-option-a-rail-switching.png`. The final mixed fixture keeps the restored full directory bar and matches the concept's panel anchor, header and selector bands, two-lane spacing, numbered stations, cobalt saved rail, neutral filesystem rail, transfer pills, current halo, and footer.

The step 3/4 handoff has explicit deterministic geometry: all filesystem folder/file icons and vertical segments share one axis; the solid labelled `Continue in folder` transfer reaches the saved station; Town Index sits on that axis; and a uniform 2px rounded elbow rises from Town Index and joins the saved rail through `Follow saved link`. Gray filesystem arrival ends at the Town Index node center, where the outgoing segment turns cobalt and stays cobalt through the complete elbow. The two transfer pills share one optical column. Neutral location attachments above remain dotted because they express containment rather than a transfer. At 440px and below, the complete UI uses one 12px-inset chronological spine, with the Continue connector and Town Index elbow landing on that same spine and no horizontal overflow.

Live review covered mixed, seeded direct-entry, unlinked, alternate, cycle, long chaptered, and narrow states. Long traces scroll to earlier chapters, expanding a chapter retains focus, Escape restores the circular route trigger, and Shift+Tab from the route selector reaches Close. Production integration has adopted this artifact's semantics in the real workspace: the circular directory-bar control opens the woven dialog, active traces use stable IDs and a loop-free per-project cursor, direct explorer folder/file opens append neutral stations, authored LinkRecord metadata survives every activation path, dashboard state suspends and restores exactly, workspace mutations repair or invalidate stations, and saved-route candidates remain explanation-only. The selected `mixed-journey-option-a-rail-switching.png` image remains authoritative for both relative scale and rail behavior. A live note → authored folder link → folder file reproduction found that production duplicated a saved-to-location handoff as both a transfer row and a station bridge; the destination junction now owns the single labelled handoff, masks the rail behind its copy, and continues cleanly down the neutral axis. The same reproduction found that a newly created file opened from that folder did not append itself to the active trace; creation now records the file as the final current station with an `Opened in folder` transition. Production also restores the concept's compact centered directory pill and a proportionally compact 580px panel. The weave explicitly resets the superseded generic ordered-list max-height and overflow, retaining fixed header/selector/footer bands while making `.path-scroll` the single authoritative viewport for every station and focus-scroll operation. Focused regressions cover the owned-folder junction label, trace activation, overflow, focus, and dismissal behavior; 4179 remains running for final review.

Layout follow-up on 2026-08-22 removed the retired row-grid bridge
pseudo-element that was still painting a full-width blue rule through mixed
production traces. The compiled SVG is again the sole rail renderer, and the
single-trail dialog now grows only to its content until the viewport cap is
reached, rather than leaving a large empty region below short paths.

### Concept options

Three reference-informed concepts were generated against the current Phandalin UI on 2026-07-16. They are design explorations rather than pixel-accurate implementation specifications.

#### A · Two-lane woven trace

![Two-lane woven trace concept](./path-weave-option-a-two-lane.png)

The clearest semantic split. Notes occupy the blue route lane; every row joins horizontally to its neutral filesystem location. Shared folder rails make repeated locations compact. This is the strongest baseline for implementation.

#### B · Stacked journey cards

![Stacked journey cards concept](./path-weave-option-b-cards.png)

The most readable at a glance and the easiest to stack responsively. It spends more vertical space and makes the filesystem relationship feel like metadata inside a note card rather than a second path.

#### C · Braided map

![Braided route map concept](./path-weave-option-c-map.png)

The most literal visualization of two coordinate systems. Folder stations and saved-link stations have separate rails with explicit bridges. It explains cross-folder links especially well, but requires careful simplification to avoid feeling like a technical graph.

Recommended synthesis: use A's row-level two-lane structure, B's generous selected/current row and compact route controls, and C's shared folder station/rail only when consecutive notes occupy the same location.

### Per-project active trace

The selected model is a **current path stack scoped to each project**, not a global chronological history. Within one open project, the trace continues when the user alternates between saved links and filesystem navigation. The dashboard sits outside every trace and pauses the project instead of becoming another step.

“Fresh” is scoped only against unrelated dashboard and project navigation. It never means discarding authored ancestry. If a user opens note D and the saved connection graph contains `A → B → C → D`, the project trace is seeded with `A → B → C → D` even when D was opened directly from the dashboard, search, or file explorer. Every seeded note is attached to its actual folder location in the neutral rail.

- If the project already has a suspended trace ending at the opened note, restore that trace exactly.
- If the project has no applicable trace for the opened note, derive the stable primary saved route to that note and use it as the initial active stack.
- If several valid saved routes reach the note, show the deterministic primary route and keep alternatives available in the route selector. Selecting an alternative changes the active explanation, not the authored graph.
- If no inbound saved route exists, the trace begins with the opened note alone and its filesystem location.
- Dashboard, search, and explorer entry describe how the project was activated, but they are not prepended as trace nodes and do not replace the saved chain.
- Graph-derived routes remain cycle-safe, so reconstructing ancestry cannot inject repeated notes into the active trace.

#### Mixed-journey concept A · Rail switching

![Mixed journey with explicit rail switching](./mixed-journey-option-a-rail-switching.png)

The most literal continuation of the braided map. The active project path stays continuous while labeled bridges transfer it between filesystem and saved-link rails. This explains cross-folder movement best, though it needs careful density limits.

**Selected direction on 2026-07-16.** The image is a conceptual reference, not a pixel specification. Generated inconsistencies—including duplicated navigation controls, imperfect line joins, ambiguous step numbering, speculative labels, and incidental panel geometry—must not be copied into implementation. The durable idea is the chronological two-rail journey with explicit, labeled transfers between authored-link and filesystem navigation.

#### Mixed-journey concept B · Transfer stations

![Mixed journey with transfer stations](./mixed-journey-option-b-transfer-stations.png)

The simplest chronological reading. One spine changes edge style and inserts explicit transfer rows where navigation mode changes. This is likely the strongest default for ordinary paths and narrow panels.

#### Mixed-journey concept C · Chaptered trace

![Long mixed journey grouped into chapters](./mixed-journey-option-c-chaptered.png)

The scalable long-path treatment. Consecutive actions of the same type become collapsible chapters, earlier context remains summarized, and the current chapter stays expanded. This is best used as the overflow behavior rather than the default for short traces.

Recommended synthesis: use A's two-rail map for the selected project path, borrow B's explicit transfer labels where the rail changes, and use C's chapters only to collapse long portions of the current path.

- Following a saved link continues the blue rail, even when the destination lives in another folder. The neutral folder station changes beside the destination node.
- Following a saved link to a folder ends that blue link at the folder station. Opening a file inside that folder continues downward on the neutral filesystem rail.
- Following another saved link from that file/note begins a new blue segment from the current node. It does not erase the earlier blue segment.
- Opening a folder or file directly from the explorer while the project is active continues the neutral rail. Search or a direct open within the active project may insert a labeled neutral transition rather than inventing a link edge.
- A direct saved link to an owned file remains a blue transition to that file, with its containing folder shown on the neutral rail. A standalone file can participate in the visit journey even when it cannot participate in graph-derived note ancestry.
- Repeated folders reuse the existing station in the active stack; the trace does not append duplicate stations merely to preserve chronological visit history.

This produces a sequence of typed segments rather than one misleading line:

```text
Saved link segment     Filesystem segment       Saved link segment

Note A ─blue→ Note B   ─gray→ Folder / File C   ─blue→ Note D ─blue→ Note E
          In Folder X             In Folder Y             In Folder Z
```

Back/Forward moves a cursor within the active project's stack. Navigating somewhere new after Back truncates the Forward portion and appends the new destination. Graph-derived **Saved routes** remain separately selectable and are not rewritten by this behavior.

### Dashboard suspension and dependable restoration

The current-location directory always reflects the active item's filesystem home. The path control displays only the active project's trace.

- Going to the dashboard suspends the current project's trace exactly as it is. The dashboard is never appended as a path node or transition.
- Opening a different project activates that project's independent trace. On its first open, the trace starts fresh at the entry item: `A`, then grows to `A → B → C` as the user navigates.
- When that entry item already has saved ancestors, the first trace is seeded with the complete selected saved route rather than only the entry item.
- Returning to a previously opened project restores its trace and cursor exactly as they were when the user left. Reopening the project does not append another copy of its root or current item.
- Each project owns at most one active trace for this first version. The system does not keep a stack of old journey instances and then present them as part of the current path.
- The prototype does not define reload persistence; the production integration reuses the Workspace's existing local navigation state where available. Inactivity never resets an active trace.
- An optional explicit **Reset project path here** action may replace the active project's stack with the current item as its new root. It is not required for normal dashboard switching.
- Moving or renaming an item updates the location metadata of its existing station. Deleted or unavailable items remain clearly marked or are removed during trace repair; they do not cause the entire project path to join another trace.

### Loop-free stack rules

The path is a simple active route, not a record of every visit. It therefore never shows the same canonical destination twice in one project trace.

- Navigating to a destination not already in the active prefix appends it with the real blue-link or neutral-filesystem transition.
- Navigating to a destination already present earlier in the stack moves the cursor back to that station and removes the later loop-producing suffix. It does not append a second copy.
- Navigating after Back removes the Forward suffix before appending the new branch.
- Reopening a suspended project restores its existing stack without running the append/deduplication algorithm, so `A → B → C` returns exactly as `A → B → C`.
- Canonical destination identity comes from the stable project-scoped item reference, not its title or folder path. Renaming or moving an item therefore cannot create a false duplicate.
- Page changes inside one notebook update the station's page detail rather than creating repeated notebook stations. Exact page-link metadata remains available on the transition.
- Saved-route cycle handling remains a separate graph concern. Cyclic alternative routes may be labeled in the saved-route selector, but cycles are never injected into the active project trace.

Example:

```text
Project One trace:  A → B → C
Dashboard:          trace paused; nothing appended
Project Two trace:  D → E
Dashboard:          Project Two paused
Reopen Project One: A → B → C   (restored exactly)

Inside Project One, C links back to A:
A → B → C  becomes  A            (cursor returns; no A → B → C → A loop)
```

### Deterministic review artifact — ready for review

The code-native review artifact now consists of [`COMPONENT_SPEC.md`](./COMPONENT_SPEC.md) and the isolated [`prototype/index.html`](./prototype/index.html). It uses fixed presentation fixtures for mixed rail switching, direct-entry seeded ancestry, an unlinked current note, long-route chaptering, saved-route previews, and the narrow stacked rendering. It does not import workspace state or change production navigation behavior.

User review rejected the compact-locator synthesis. The current artifact therefore combines two explicit sources without inventing a third visual language: the directory bar restores `current-breadcrumb-reference.png`, while the 720px current-path panel closely follows `mixed-journey-option-a-rail-switching.png`. The selected five-step fixture now uses numbered steps, neutral folder/file icons and rail, large blue Link nodes with arrowheads, the Sword Coast folder junction, a labeled saved-link transfer, a current-node halo, concept-style alternative controls, and the exact step/link/folder footer counts. The production implementation now ports these geometry and connector boundaries into `app/globals.css` and renders them from workspace state rather than prototype fixtures.

### Information model

The UI must keep three related ideas distinct:

1. **Current location** — the active workspace, immediate containing folder, note, and page.
2. **Saved connection route** — an authored, directed chain of links that can lead to the active note. This remains graph-derived so a note opened from search, the dashboard, or the file system still has a stable explanation.
3. **Active project trace** — the loop-free route stack currently being followed inside this project. It is suspended at the dashboard and restored without modification when the project is reopened.

### Restored directory breadcrumb

The ordinary directory bar uses the established `current-breadcrumb-reference.png` anatomy:

`Workspace / immediate folder / blue linked ancestors / current note / page                              [path count]`

- The full desktop bar shows the visible workspace label, immediate folder, and blue linked ancestors from the reference.
- The current note and page are never removed. When their titles match exactly,
  the page segment uses its ordinal (`Page N`) instead of repeating the title.
- The circular List Tree control remains at the far end and shows the saved-link count for the active explanation.
- Below 900px, linked ancestors collapse before structural location, the current note/page, or the path control.
- The route control is always available, even when no saved inbound route exists, because the expanded view is also the authoritative explanation of the current filesystem location.
- Back/Forward is not added to this bar because it is absent from the authoritative breadcrumb reference.

### Expanded path weave

The reviewed desktop expansion is `720px` wide (viewport-constrained) and uses the selected rail-switching concept's hierarchy and spacing:

```text
FILESYSTEM                         SAVED LINKS

Campaign notes  ── In ──  ○ Lost Mine of Phandelver · Page 1
New Notes       ── In ──  ○ Part 1 Goblin Arrows · Page 1
                    [Linked to folder]
○ Goblin Arrows folder
│ Session handout.pdf
                    [via “Session handout”]
Geography       ── In ──  ● Phandalin · Page 1 · Current
```

- The **blue connection lane** runs vertically through note/page nodes and answers “what saved links lead here?”
- The **neutral location lane** attaches to every note node and answers “where does this item live?” Its connector must be visually subordinate and must not look like a saved link.
- A note node is the explicit junction between the two lanes. This is the weave: linked notes can cross folder boundaries while every note keeps a durable filesystem home.
- Consecutive notes in the same folder may share a neutral folder rail instead of repeating the full path. A folder change breaks that rail and labels the new path.
- The current note receives the strongest highlight. The route should open scrolled to it.
- Each blue edge can show the saved link label. Link context and source/target kinds (text, page, file, image, and so on) appear as concise secondary metadata or on focus/hover, using the existing `viaLinkId(s)`, `viaSourceKind`, and `viaTargetKind` data.
- Clicking a note node navigates to that note/page. Clicking a folder segment opens that location in the file explorer.
- Alternate saved routes remain selectable without mutating workspace data or Back/Forward history. Prefer a compact route dropdown or segmented route label over Previous/Next controls with no route preview.
- If the current Back/Forward entry contains a real followed-link journey, the matching route is labeled **Followed route**. Other graph-derived candidates are labeled **Saved route**. Direct entries fall back to the stable primary saved route.
- Cycles, grouped parallel links, exact-page matching, and bounded/truncated searches retain their existing explicit labels.
- A note with no inbound saved route still opens the weave with its current node and full filesystem location plus the empty state “No saved connection path leads here yet.”

### Interaction and accessibility contract

- The route control remains a keyboard-reachable non-modal dialog trigger with `aria-expanded`, Escape-to-close, click-outside dismissal, and focus restoration.
- Lane meaning cannot depend on color alone: saved links use a link icon/edge label; filesystem branches use a folder icon and `In`/`Location` label.
- Long note, page, folder, and edge labels truncate visually but remain available through accessible names and tooltips.
- The popover has a capped viewport height, a sticky header and route selector, and vertical scrolling. It must never widen the editor or require horizontal scrolling.
- Responsive layouts stack each node's location beneath its title while preserving the blue vertical spine.

### Implementation slices

1. Refactor the compact capsule so it never maps every saved ancestor into the top bar and so the route control also exists for unlinked notes.
2. Build a presentation model that joins each saved-route step to its full `folderPath`, saved edge metadata, and optional followed-route status.
3. Replace the detached filesystem footer with the two-lane/stacked woven rows and improve alternate-route selection.
4. Add responsive, overflow, keyboard, empty-state, cross-folder, same-folder, alternate-route, cycle, parallel-link, owned-file, and Back/Forward regressions.
5. Verify the exact Lost Mine → Part 1 → Phandalin example at desktop and narrow widths before treating the design as shipped.

This planned redesign extends the existing graph-derived path decisions below. It does not merge folder containment and saved links into one undifferentiated breadcrumb.

## Historical design record — superseded where it conflicts with the planned redesign above

The sections below preserve the earlier chronological-history, compact-popover, and graph-route evolution. They are context, not the current implementation contract. The per-project loop-free trace and deterministic artifact above take precedence.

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

## Saved-link path supersedes click history — 2026-07-16 decision

The directory capsule now answers a durable question: **which authored connection chain leads to this note?** It derives the blue note segments from the workspace link graph every time, so opening the same destination from the dashboard, file system, search, Back/Forward, or a direct link produces the same chain. Click history remains responsible for Back/Forward restoration but is no longer the source of breadcrumb content.

Links are followed in their authored source-to-target direction while the path finder walks incoming connections backward from the active note. Object-level links—including files with a real notebook owner—resolve to their owning notes and pages; broken, missing, external, standalone-file, and other non-note-routable destinations cannot enter the chain. The active page gets preference when several links reach different pages of the same note. Among equivalent valid routes, the most context-rich finite chain wins with stable creation-time and ID tie-breaking.

The structural workspace/folder path remains neutral. Every linked ancestor is blue and directly navigable, followed by the current note and page. The wider desktop capsule accommodates useful multi-hop context; the existing capped, scrollable popover remains the authoritative complete view when the path exceeds the available width. This decision supersedes the 2026-07-13 behavior that retained repeated visits and stored the visible trace in Back/Forward entries.

## Branches, parallel links, and cycles — 2026-07-16 follow-up

A note can legitimately participate in more than one authored route. The compact capsule therefore remains a single stable primary path and never linearizes unrelated branches. Its path control carries a route-count badge; the popover provides ephemeral Previous/Next path selection and labels whether the selected route reaches the exact active page, the note generically, or only the connected note. Switching routes changes neither workspace data nor Back/Forward history.

Equivalent links between the same owned source and target pages are grouped into one displayed edge with a parallel-link count. Distinct page or note-wide targets remain distinct route candidates. A primary breadcrumb never repeats a note. Alternate cycle routes may revisit a note once, but the repeated occurrence is explicitly labeled **Cycle revisit** and styled separately so it cannot be mistaken for ordinary hierarchy. Searches are capped at eight returned paths, 64 steps, and 2,048 expansions; the popover says when more routes were omitted at the safety limit.
