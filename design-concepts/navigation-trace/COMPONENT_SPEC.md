# Compact locator and path weave — deterministic component specification

Status: review artifact, 2026-07-16. This file and the adjacent prototype define presentation behavior only. They do not change workspace navigation, graph derivation, persistence, or production UI.

## 1. Component boundary

The redesign is one presentation family with two components:

- `DirectoryLocator` is the always-visible established directory capsule. It preserves the reference bar's workspace, immediate folder, blue linked ancestors, current item/page, and one route trigger; those crumbs remain a compact scan and do not replace the expanded trace model.
- `PathWeaveDialog` is the non-modal explanation surface opened by that trigger. It renders the loop-free active project trace by default and can preview a graph-derived saved route without replacing or mutating that trace.

The components keep these concepts separate:

1. **Current location**: workspace, immediate folder, current item, and page.
2. **Saved route**: graph-derived authored ancestry and its alternates.
3. **Active project trace**: the loop-free current route stack, suspended outside the project.

The fixed fixtures in `prototype/prototype.js` exercise presentation states only. They are not a proposed persistence format.

## 2. Compact locator

### Desktop anatomy

The directory bar deliberately restores the existing `current-breadcrumb-reference.png` anatomy. It is the established long breadcrumb, not the previously proposed compact locator. Back/Forward is not added to this surface because it is absent from that reference.

```text
[ workspace / folder / linked ancestor / linked ancestor / current note / page                         (path count) ]
```

| Part | Contract |
| --- | --- |
| Overall width | Full available workspace width minus `12px` |
| Height | `70px` |
| Border / radius | `1px solid #d3d3d3`, `999px` |
| Surface / shadow | `rgba(252,252,252,.98)`, the existing compact navigation shadow |
| Workspace | Visible workspace label; opens Dashboard |
| Immediate folder | Folder icon plus only the immediate containing folder; opens that folder |
| Linked ancestors | Blue Link icon plus label, in the same order as `current-breadcrumb-reference.png` |
| Route control | Circular List Tree control at the far end; visible saved-link count; opens the current-path panel |
| Current item | Graphite, semibold, truncating; never removed |
| Current page | Cobalt, truncating; never removed; uses `Page N` when its title exactly matches the current item |

Saved ancestors render as the established blue linked crumbs on full desktop widths. The current-path panel extends that bar; it does not replace its familiar location and saved-ancestor scan.

The circular control shows the number of saved-link transitions in the active explanation, matching the established reference:

- mixed five-step journey: `3` saved links;
- an unlinked note: `0`;
- saved-route alternative counts remain in the expanded selector row.

The accessible label includes all meanings, for example: `Open current path, 5 stations, 4 transitions, 3 saved routes`. Parallel authored records do not increase the transition count.

### Width priorities

1. Current note, page, and circular path control remain in the DOM at every supported width.
2. On full desktop widths, the workspace, immediate folder, and blue linked ancestors match the reference bar.
3. Below `900px`, linked ancestors collapse from the visual row before structural location or current-note content is removed.
4. Text truncates with an ellipsis. The bar never scrolls horizontally and never widens the editor.

## 3. Expanded panel

### Frame and fixed regions

| Part | Desktop value |
| --- | --- |
| Width | `728px`, constrained to `calc(100vw - 24px)` |
| Maximum height | `min(790px, calc(100vh - 130px))` |
| Offset from breadcrumb | `10px` below, aligned `6px` from its end |
| Border / radius | `1px solid #c8c8c8`, `16px` |
| Surface | `rgba(255,255,255,.99)` |
| Shadow | `0 24px 58px rgba(26,26,26,.16)` |
| Header | `96px`; `Current path` eyebrow plus Georgia heading; close control at end |
| Route selector | `64px`; `Followed journey` at the start and saved-route-alternative count at the end |
| Scroll body | vertical only; `overscroll-behavior: contain`; current station revealed on open |
| Status footer | `62px`; exact step/saved-link/folder-step counts plus the concept's end action |

At viewports `820px` high and below, the fixed bands compact deterministically to `88px / 50px / minmax(0,1fr) / 52px`. The title becomes `28px`, the lane-heading band is `52px`, station rows are at least `72px`, and the transfer row is `40px`. The short-height Town Index elbow rises `5px` above the raw transfer-row midpoint and its pill rises `6px`, closing the visual gap beneath the file metadata while preserving the same rail anchors.

The heading is `Journey to {current item}`. The eyebrow is `Current path`.

The native, labelled route selector names both source and match quality:

- `Followed journey`
- `Saved route 2 · note-wide`
- `Saved route 3 · connected note · cycle revisit`

The current project path is always the first option. A newly seeded direct entry is labelled `Current project path · seeded from saved ancestry`; a path containing a real followed-link segment may add `Followed route`. Selecting a saved-route option changes only the read-only explanation shown in the dialog. It does not modify authored connections, the active trace, the active Back/Forward entry, or project navigation state. The status region announces `Showing Saved route 2; project path unchanged.` Activating a station is different: it is real navigation and applies the normal active-trace loop/truncation rules.

### Desktop rail grid

The scroll body has two named lanes and one bridge gutter:

```text
FILESYSTEM                              SAVED LINKS
[folder/file station] —In—  [note/page station]
```

- Step-number column: `42px`.
- Filesystem lane: `228px`.
- Bridge gutter: `114px`.
- Saved-link lane: remaining width, minimum `240px`.
- Filesystem rail axis: `17px` inside its lane; every folder/file icon, vertical segment, connector join, and lower elbow uses this center.
- Saved-link rail axis: `24px` inside its lane; each `40px` saved node is centered on it.
- Ordinary station row: minimum `88px` (`72px` in the short-height viewport).
- Transfer row: `24px` by default and `40px` in the short-height viewport.
- Main rail/elbow stroke: `2px`; horizontal location attachments remain `1px` dotted rules.
- Saved connection: cobalt solid stroke plus Link icon.
- Filesystem navigation: graphite-gray solid stroke plus Folder/File icon.
- Row-level location attachment: neutral dotted rule; folder and page metadata remain visible in text.

Meaning never depends on color. Every station includes an icon and a visible type label or relationship label.

### Station anatomy

Every canonical destination is represented once in the active prefix.

```text
icon  primary label · page detail
      secondary metadata
      status / edge qualifier when needed
```

For a note or owned file reached by an authored link:

- the station sits on the saved-connection lane;
- its actual location is a neutral, clickable attachment on the same row;
- the second line is the concept's compact `{folder} · {page}` metadata rather than implementation/debug metadata;
- grouped parallel links add `{N} parallel links` without replacing the edge label.

For a folder or file reached by filesystem navigation:

- the station sits on the neutral lane;
- its second line names its folder/page context;
- no blue link edge is invented.

The current station receives an emphasized node halo, `Current`, and `aria-current="location"`; it does not receive a bulky full-row card. Selection of an alternate saved route uses a control state in the selector and does not compete with the current-station highlight.

Unavailable items retain their station, use `Unavailable`, and disable navigation. A repaired presentation model may omit them later, but it must never join two unrelated traces around the missing item.

### Transfer bridges

A transfer bridge is a labelled portion of a real transition whose source and destination are rendered on different rails. Labels are verbs, not step numbers:

- authored link ending at the folder junction: `Continue in folder`;
- filesystem descent after that folder stays on the neutral rail and labels its gray edge `Opened in folder`;
- saved link followed from a neutral file/folder station: `Followed saved link`;
- direct/search/explorer navigation within an already active project stays neutral and labels its edge `Opened directly` plus the source as secondary text.

The bridge line reaches both rail anchors and terminates at each anchor. It is visually masked only directly beneath its label; there is no extra pre-label break. Desktop transfer pills share one optical column `44px` to the right of the raw two-axis midpoint, matching the selected concept. `Continue in folder` is a solid cobalt transfer, not a dotted containment attachment. At Town Index, the incoming filesystem descent remains gray through the file node center; the outgoing saved-link transition turns cobalt at that center and remains cobalt through the uniform `2px` bottom-left elbow with a `12px` radius. `Follow saved link` sits on the horizontal segment and the segment joins the saved axis exactly. Labels include a transfer icon and remain visible in high-contrast or monochrome rendering.

Every non-root edge is a first-class transition with a stable ID, source/destination occurrence IDs, mode, action, and optional authored metadata. Root stations never have a transfer or incoming transition. A saved link to an owned file remains a blue transition; a standalone file can occur only in the active trace, never in a graph-derived saved-route preview.

### Repeated folders

Consecutive stations with the same immediate location share one neutral vertical rail. The folder label is announced on the first row and the later row uses `Same folder: {name}`. A location change caused by a saved link starts a new neutral station beside the destination; it does not create a gray navigation edge.

## 4. Fixed presentation states

The prototype contains five deterministic states.

1. **Mixed route**: two authored note transitions, an authored link to a folder, neutral descent to a file, and a saved link back to a note. This is the primary rail-switching fixture.
2. **Direct entry, seeded ancestry**: Dashboard/Search/Explorer is excluded; the stable saved route `Lost Mine → Part 1 → Sword Coast → Phandalin` is visible with each note's real location.
3. **Unlinked note**: one current station and its full filesystem home, plus `No saved connection path leads here yet.` The route trigger remains available.
4. **Long route**: earlier chapters are collapsed deterministically while the current chapter and last five stations remain expanded.
5. **Narrow mixed route**: the Narrow frame control renders the exact IDs and semantics from state 1 through the responsive stacking rules; it is a fifth review state, not a second fixture object.

### Direct-entry initialization algorithm

1. Reopening a suspended project restores its trace and cursor byte-for-byte; no append or deduplication algorithm runs.
2. First activation, or an entry with no applicable suspended trace, seeds the stable primary cycle-free saved route to the destination. If there is no inbound saved route, create one current station.
3. A direct open inside an already active project uses the normal append, loop truncation, and Forward-branch truncation rules and records a neutral filesystem/direct-open transition.
4. Dashboard, Search, or Explorer activation is trace-level metadata only. It never creates a root station or artificial transition.

## 5. Long-route chaptering

Chaptering begins only when the active trace exceeds eight canonical stations.

1. Partition the route into consecutive runs by incoming transition type: saved link or filesystem.
2. Keep the current chapter expanded.
3. Keep at most the final five stations of an overlong current chapter expanded and summarize its earlier stations as `Show {N} earlier saved-link steps` or `Show {N} earlier filesystem steps`.
4. Collapse each complete earlier chapter into one button containing type, count, first label, and last label.
5. Expanding a chapter is ephemeral dialog state. It does not modify the route stack or persistence.

The scroll viewport remains capped even when chapters are expanded. There is no horizontal scrolling.

## 6. Narrow layout

Between `441px` and `620px`, the same two-rail map compresses its columns and typography so the rail-switching concept remains reviewable without horizontal overflow. At `440px` and below, the bar and panel use the app-frame width minus `16px`, aligned `8px` from its edges, and the path becomes a single spine.

- Lane headings become a two-item semantic legend.
- Each chronological station in the active prefix becomes one stacked card on a single vertical spine. The view model carries a cursor; Forward-suffix stations are not part of the rendered active prefix.
- Saved steps retain a solid cobalt segment and Link icon; filesystem steps retain a gray segment and Folder/File icon.
- The location attachment moves beneath the station title and begins with `In` plus a Folder icon.
- Transfer labels become full-width rows between stations. The narrow spine is `12px` from the list edge; the junction connector begins on that spine, and the lower transfer row uses the same `12px` inset so Town Index, the vertical descent, and the rounded elbow cannot drift apart.
- The current highlight, edge label, endpoint kinds, route selector, and alternate count remain visible. Endpoint/type metadata may wrap to two lines and is never removed by truncation.

This is a responsive rendering of the same station IDs and transition types, not a separate trace model.

## 7. Keyboard and focus behavior

- The route chip is a button with `aria-haspopup="dialog"`, `aria-expanded`, and `aria-controls` targeting the rendered dialog ID.
- Enter or Space opens the panel. Keyboard-open moves focus to the route selector when alternatives exist, otherwise to the current station. Pointer-open may leave focus on the trigger.
- The dialog is non-modal, has `role="dialog"`, `aria-labelledby`, and `aria-describedby`, and does not trap focus.
- Escape closes it from any descendant and restores focus to the trigger.
- Clicking outside closes it and leaves focus where the pointer placed it.
- The close button closes it and restores focus to the trigger.
- Keyboard-open starts at the route selector; Shift+Tab reaches the close control. Forward Tab then visits chapter controls and station/location buttons in DOM order.
- Opening scrolls the current station into view with `block: nearest`; reduced-motion users receive no smooth scroll.
- Note/file stations navigate to their exact canonical target. Folder buttons open the file explorer at that stable folder ID.
- Truncated labels have full accessible names and `title` text.

## 8. Presentation-model input

Production wiring should adapt existing graph and navigation state into a view model shaped like this. Active trace and saved-route candidates remain separate collections:

```ts
type PathTraceViewModel = {
  projectId: string;
  locator: {
    workspace: { id: string; label: string };
    immediateFolder?: { id: string; label: string };
    current: { id: string; kind: "note" | "file" | "folder"; label: string; pageLabel?: string };
  };
  activeTrace: {
    id: string;
    cursor: number;
    activationSource?: "dashboard" | "search" | "explorer";
    seed: "saved-route" | "followed-link" | "direct-entry";
    stations: PathTraceStation[];
    transitions: PathTraceTransition[];
  };
  selectedExplanation: { kind: "active-trace" } | { kind: "saved-route"; routeId: string };
  savedRoutes: Array<{
    id: string;
    targetMatch: "exact-page" | "note-generic" | "connected-note";
    cycleQualified: boolean;
    truncated: boolean;
    stations: PathTraceStation[];
    transitions: PathTraceTransition[];
  }>;
  savedRouteCandidateCount: number;
  alternativesTruncated: boolean;
  stationCount: number;
  transitionCount: number;
};

type PathTraceStation = {
  occurrenceId: string; // unique only inside this explanation
  canonicalId: string; // stable project-scoped destination identity
  kind: "note" | "file" | "folder";
  label: string;
  pageId?: string;
  pageLabel?: string;
  current: boolean;
  cycleRevisit?: boolean; // saved-route previews only; never true in activeTrace
  unavailable?: boolean;
  location: Array<{ id: string; label: string }>;
};

type PathTraceTransition = {
  id: string;
  fromOccurrenceId: string;
  toOccurrenceId: string;
  mode: "saved-link" | "filesystem";
  action: "followed-link" | "opened-from-folder" | "direct-open";
  label?: string;
  sourceKind?: string;
  targetKind?: string;
  viaLinkIds?: string[];
  railFrom: "saved" | "location";
  railTo: "saved" | "location";
};
```

Stable canonical IDs—not occurrence IDs, labels, page titles, or folder paths—control active-trace deduplication. Page changes update `pageId`/`pageLabel` on the existing note station. A cycle-qualified saved-route preview may repeat a canonical ID only by using a distinct occurrence ID and the visible `cycleRevisit` qualifier. The existing 64-step graph safety limit counts returned station occurrences; grouped parallel link IDs do not increase it.

## 9. Explicit non-goals for this artifact

- No production state migration or per-project trace persistence.
- No changes to `linkedNotePathsFor` or graph search limits.
- No attempt to reuse the legacy `linkTrace` array as the new model.
- No dashboard station, global visit log, archived journeys, repeated occurrence history, or forked journey stacks.
- No generated-image labels, numbering, proportions, duplicated controls, or speculative actions are treated as requirements.
