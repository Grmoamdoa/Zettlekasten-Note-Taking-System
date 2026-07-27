import { WORKSPACE_SCHEMA_VERSION, WorkspaceDocument } from "./workspace-model";

export const starterWorkspace: WorkspaceDocument = {
  schemaVersion: WORKSPACE_SCHEMA_VERSION,
  id: "workspace-main",
  title: "My workspace",
  updatedAt: "2026-07-10T00:00:00.000Z",
  templateLayouts: [],
  folders: [
    { id: "folder-new-notes", name: "New Notes", parentId: null, order: 0, systemRole: "new-notes" },
    { id: "folder-imported-material", name: "Imported Material", parentId: null, order: 1, systemRole: "imported-material" },
    { id: "folder-ideas", name: "Ideas", parentId: null, order: 2 },
    { id: "folder-knowledge", name: "Knowledge systems", parentId: "folder-ideas", order: 3 },
    { id: "folder-research", name: "Research", parentId: null, order: 4 },
    { id: "folder-sources", name: "Sources", parentId: "folder-research", order: 5 },
  ],
  notes: [
    {
      id: "systems-note", title: "A system for connected thought", folderId: "folder-knowledge",
      originLinkId: "link-2",
      mode: "notebook", font: "Inter", lineHeight: 1.65, updatedAt: "2026-07-10T00:00:00.000Z",
      canvas: { panX: 20, panY: 35, zoom: 0.82 },
      pages: [
        {
          id: "systems-1", title: "Working premise", template: "ruled", strokes: [], attachments: [],
          regions: [],
          blocks: [
            { id: "block-1", type: "text", kind: "title", html: "<div>A system for connected thought</div>", x: 82, y: 72, width: 620, height: 70, rotation: 0 },
            { id: "block-2", type: "text", kind: "body", html: "<div>The useful unit is not the file—it is the idea. A paragraph, sketch, page region, or imported source can remain where it belongs while becoming an entrance into related material.</div>", x: 82, y: 165, width: 650, height: 150, rotation: 0 },
            { id: "block-3", type: "text", kind: "callout", html: "<div><strong>Design principle</strong></div><div>Keep the surface quiet. Complexity should emerge through use: create, select, link, follow, return.</div>", x: 82, y: 355, width: 650, height: 145, rotation: 0 },
            { id: "block-4", type: "text", kind: "body", html: "<div>Every destination remembers what points to it. Back and Forward preserve the journey; <a href=\"#\" class=\"inline-deep-link\" data-note-id=\"source-note\" data-page-id=\"source-1\" data-source-id=\"starter-span-1\">References preserve the surrounding network.</a></div>", x: 82, y: 560, width: 650, height: 150, rotation: 0 },
          ],
        },
        {
          id: "systems-2", title: "Interaction model", template: "dots", strokes: [], regions: [], attachments: [],
          blocks: [
            { id: "block-5", type: "text", kind: "title", html: "<div>Interaction model</div>", x: 82, y: 72, width: 620, height: 70, rotation: 0 },
            { id: "block-6", type: "text", kind: "body", html: "<div>Mouse and keyboard first. Select material, press <strong>⌘K</strong>, choose a destination, and keep thinking. The visual language stays familiar: <span style=\"color:#2468d6\"><u>blue means traversable</u></span>.</div>", x: 82, y: 175, width: 640, height: 170, rotation: 0 },
          ],
        },
        {
          id: "systems-3", title: "Open questions", template: "grid", strokes: [], regions: [], attachments: [],
          blocks: [
            { id: "block-7", type: "text", kind: "title", html: "<div>Open questions</div>", x: 82, y: 72, width: 620, height: 70, rotation: 0 },
            { id: "block-8", type: "text", kind: "body", html: "<div>• How visible should lasso regions remain?</div><div>• When should a linked excerpt update versus remain a snapshot?</div><div>• How much structure should templates be allowed to impose?</div>", x: 82, y: 175, width: 640, height: 210, rotation: 0 },
          ],
        },
      ],
    },
    {
      id: "source-note", title: "Source material & excerpts", folderId: "folder-sources",
      originLinkId: "link-1",
      mode: "notebook", font: "Source Serif 4", lineHeight: 1.7, updatedAt: "2026-07-09T23:48:00.000Z",
      canvas: { panX: 0, panY: 0, zoom: 0.82 },
      pages: [
        {
          id: "source-1", title: "Reading notes", template: "plain", strokes: [], regions: [], attachments: [],
          blocks: [
            { id: "source-block-1", type: "text", kind: "title", html: "<div>Source material &amp; excerpts</div>", x: 82, y: 72, width: 640, height: 70, rotation: 0 },
            { id: "source-block-2", type: "text", kind: "body", html: "<div>Imported documents can sit beside interpretation without losing their original context. A page, crop, or image region becomes addressable while the source remains intact.</div>", x: 82, y: 175, width: 640, height: 170, rotation: 0 },
          ],
        },
        { id: "source-2", title: "PDF excerpts", template: "plain", strokes: [], regions: [], attachments: [], blocks: [] },
      ],
    },
    {
      id: "capture-note", title: "Quick capture", folderId: "folder-new-notes", mode: "canvas", font: "Inter",
      lineHeight: 1.55, updatedAt: "2026-07-09T12:00:00.000Z", canvas: { panX: 120, panY: 110, zoom: 0.82 },
      pages: [{
        id: "capture-1", title: "Loose thoughts", template: "dots", strokes: [], regions: [], attachments: [],
        blocks: [
          { id: "capture-block-1", type: "shape", kind: "callout", html: "<div>Start anywhere. Organize when the connection becomes useful.</div>", x: 120, y: 145, width: 390, height: 150, rotation: -2 },
          { id: "capture-block-2", type: "text", kind: "body", html: "<div>What would make returning to this idea effortless?</div>", x: 685, y: 420, width: 360, height: 130, rotation: 3 },
        ],
      }],
    },
  ],
  files: [],
  notebookTemplates: [],
  links: [
    {
      id: "link-1", source: { kind: "text", id: "starter-span-1", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
      label: "Source material", context: "Linked text on Working premise", createdAt: "2026-07-10T00:00:00.000Z",
    },
    {
      id: "link-2", source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
      target: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" },
      label: "Connected thought", context: "Linked from Quick capture", createdAt: "2026-07-09T12:00:00.000Z",
    },
  ],
  trash: [],
};
