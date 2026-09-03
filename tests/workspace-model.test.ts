import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import {
  addNotebookTemplate, applyNotebookTemplate, expandNotebookTemplatePages, backlinksFor, commitHistory, createEmptyNote, createFolder, createPage,
  createHistory, createNoteInWorkspace, deriveLinkedNoteTitle, directOutgoingFor, duplicatePage, ensureWorkspaceDefaults, getDefaultFolderId,
  assignUnassignedNoteOrigins, getFolderName, isWorkspaceDocument, linkedNotePathFor, linkedNotePathsFor, linkedNotesAwaitingContent, migrateLegacyWorkspace, migrateWorkspaceV3, mostActiveNote, moveFile, moveFolder, moveNote, moveWorkspaceItems, nameLinkedNote, newestNotebookTemplates, normalizeNoteTitle, normalizeWebLink, noteActivity, recordNoteEditSession, recordNoteOpen, redoHistory, renameFile,
  renamePage, reorderPage, renumberOrdinalPageTitles, restoreTrashItem, trashFile, trashFolder, trashPage, trashWorkspaceItems, undoHistory,
  unlinkWorkspaceLink, unwrapInlineLink, outgoingFor, validateWorkspaceMove, webLinkLabel, WORKSPACE_SCHEMA_VERSION,
} from "../app/workspace-model";
import { axisAlignedBounds, filterWrapExclusionsByTextPixels, rectangularTextWrapExclusions } from "../app/text-layout";
import { polylineIntersectsPolygon } from "../app/geometry";
import { applyTemplateLayout, createTemplateField, saveTemplateLayout } from "../app/template-layout-model";

describe("workspace model", () => {
  it("tracks note visits and one edit count per application session", () => {
    const original = structuredClone(starterWorkspace.notes.find((note) => note.id === "source-note")!);
    const opened = recordNoteOpen(recordNoteOpen(original, "2026-08-10T00:00:00.000Z"), "2026-08-10T00:05:00.000Z");
    const editedOnce = recordNoteEditSession(opened, "session-a", "2026-08-10T00:06:00.000Z");
    const sameSession = recordNoteEditSession(editedOnce, "session-a", "2026-08-10T00:07:00.000Z");
    const nextSession = recordNoteEditSession(sameSession, "session-b", "2026-08-10T01:00:00.000Z");

    expect(noteActivity(nextSession)).toMatchObject({ openCount: 2, editSessionCount: 2, lastEditSessionId: "session-b" });
    expect(sameSession).toBe(editedOnce);
  });

  it("normalizes missing legacy activity without changing note identities", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes.forEach((note) => { delete note.activity; });

    const normalized = ensureWorkspaceDefaults(workspace);

    expect(normalized.notes.map((note) => note.id)).toEqual(workspace.notes.map((note) => note.id));
    expect(normalized.notes.every((note) => noteActivity(note).openCount === 0 && noteActivity(note).editSessionCount === 0)).toBe(true);
  });

  it("defaults legacy and newly created notes to the single-page notebook view", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes.forEach((note) => { delete note.continuousPageScroll; });

    const normalized = ensureWorkspaceDefaults(workspace);

    expect(normalized.notes.every((note) => note.continuousPageScroll === false)).toBe(true);
    expect(createEmptyNote("folder-new-notes").continuousPageScroll).toBe(false);
  });

  it("selects the highest-scoring active note while excluding the continuation note", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes = workspace.notes.map((note) => note.id === "source-note"
      ? { ...note, activity: { openCount: 8, editSessionCount: 2, lastOpenedAt: "2026-08-10T00:00:00.000Z" } }
      : note.id === "capture-note"
        ? { ...note, activity: { openCount: 2, editSessionCount: 4, lastEditedAt: "2026-08-10T01:00:00.000Z" } }
        : note);

    expect(mostActiveNote(workspace)?.id).toBe("capture-note");
    expect(mostActiveNote(workspace, "capture-note")?.id).toBe("source-note");
  });

  it("uses a linked note phrase as its first page name and keeps property renames aligned with the header", () => {
    const note = createEmptyNote("folder-new-notes", "A useful backlink phrase");
    expect(note.pages[0].title).toBe("A useful backlink phrase");
    expect(note.pages[0].blocks.find((block) => block.kind === "title")?.html).toBe("<div>A useful backlink phrase</div>");

    const renamed = renamePage(note.pages[0], "User-chosen <page> name");
    expect(renamed.title).toBe("User-chosen <page> name");
    expect(renamed.blocks.find((block) => block.kind === "title")?.html).toBe("<div>User-chosen &lt;page&gt; name</div>");
  });

  it("names an untouched link-created note and first page from the linked phrase", () => {
    const scaffold = createEmptyNote("folder-new-notes", "Untitled note", "notebook", "plain", "Page 1");
    const linked = nameLinkedNote(scaffold, "A useful backlink phrase");
    expect(linked.title).toBe("A useful backlink phrase");
    expect(linked.pages[0].title).toBe("A useful backlink phrase");
    expect(linked.pages[0].blocks.find((block) => block.kind === "title")?.html).toBe("<div>A useful backlink phrase</div>");

    const manuallyNamed = { ...scaffold, title: "Already named by the user" };
    expect(nameLinkedNote(manuallyNamed, "A different link phrase")).toBe(manuallyNamed);
  });

  it("retains ordered and unordered list markup in text block data", () => {
    const workspace = structuredClone(starterWorkspace);
    const html = '<ul><li>Capture</li><li>Connect</li></ul><ol><li>Review</li></ol>';
    workspace.notes[0].pages[0].blocks[1].html = html;

    const normalized = ensureWorkspaceDefaults(workspace);

    expect(normalized.notes[0].pages[0].blocks[1].html).toBe(html);
  });

  it("normalizes only safe web destinations for durable external links", () => {
    expect(normalizeWebLink("openai.com/research?sort=new#models")).toBe("https://openai.com/research?sort=new#models");
    expect(normalizeWebLink("HTTP://Example.com:8080/guide")).toBe("http://example.com:8080/guide");
    expect(normalizeWebLink("localhost:3000/notes")).toBe("https://localhost:3000/notes");
    for (const unsafe of ["javascript:alert(1)", "data:text/html,hi", "file:///private/notes", "mailto:test@example.com", "http:example.com", "a.b:unsafe", "https://user:pass@example.com", "not a url"]) {
      expect(normalizeWebLink(unsafe)).toBeNull();
    }
    expect(webLinkLabel("https://openai.com/research")).toBe("openai.com/research");
  });

  it("preserves stable identities while moving notes between folders", () => {
    const withFolder = createFolder(starterWorkspace, "Projects");
    const folder = withFolder.folders.find((item) => item.name === "Projects")!;
    const moved = moveNote(withFolder, "systems-note", folder.id);
    expect(moved.notes.find((note) => note.id === "systems-note")?.folderId).toBe(folder.id);
    expect(moved.notes.find((note) => note.id === "systems-note")?.pages[0].id).toBe("systems-1");
  });

  it("duplicates only the page layout immediately after its source", () => {
    const note = structuredClone(starterWorkspace.notes[0]);
    note.pages[0].backgroundAssetId = "paper-template";
    note.pages[0].backgroundMime = "application/pdf";
    note.pages[0].backgroundPageNumber = 3;
    note.pages[0].notebookTemplateId = "template-paper";
    note.pages[0].templateContentReset = true;
    note.pages[0].wrapTextAroundImages = true;
    note.pages[0].blocks[1].fontFamily = "Georgia";
    note.pages[0].blocks[1].fontSize = 32;
    note.pages[0].blocks[1].lineHeight = 2.15;
    note.pages[0].blocks.push({ id: "shape-1", type: "shape", kind: "callout", html: "<div>Do not copy</div>", x: 10, y: 20, width: 30, height: 40, rotation: 5 });
    note.pages[0].strokes.push({ id: "stroke-1", color: "#000", size: 2, points: [{ x: 1, y: 2 }], rotation: 0 });
    note.pages[0].attachments.push({ id: "attachment-1", assetId: "asset-1", name: "source.pdf", mime: "application/pdf", size: 10, x: 12, y: 14, width: 100, height: 120, rotation: 0 });
    const duplicated = duplicatePage(note, "systems-1");
    expect(duplicated.page).toBeDefined();
    expect(duplicated.page?.id).not.toBe("systems-1");
    expect(duplicated.note.pages[1].id).toBe(duplicated.page?.id);
    expect(duplicated.page?.title).toBe("Page 2");
    expect(duplicated.note.pages[0].title).toBe("Working premise");
    expect(duplicated.page?.blocks).toHaveLength(4);
    expect(duplicated.page?.blocks[0].html).toBe(note.pages[0].blocks[0].html);
    expect(duplicated.page?.blocks.slice(1).every((block) => block.html === "<div><br></div>")).toBe(true);
    expect(duplicated.page?.blocks[1]).toMatchObject({ x: 82, y: 165, width: 650, height: 150, rotation: 0, fontFamily: "Georgia", fontSize: 32, lineHeight: 2.15 });
    expect(duplicated.page?.blocks.map((block) => block.id)).not.toEqual(note.pages[0].blocks.filter((block) => block.type === "text").map((block) => block.id));
    expect(duplicated.page).toMatchObject({
      template: "ruled",
      backgroundAssetId: "paper-template",
      backgroundMime: "application/pdf",
      backgroundPageNumber: 3,
      notebookTemplateId: "template-paper",
      templateContentReset: true,
      wrapTextAroundImages: true,
      strokes: [],
      attachments: [],
      regions: [],
    });
    expect(duplicated.note.pages.slice(2).map((page) => page.title)).toEqual(["Interaction model", "Open questions"]);
    expect(note.pages[0].blocks.at(-1)?.id).toBe("shape-1");
    const reordered = reorderPage(duplicated.note, duplicated.page!.id, 0);
    expect(reordered.pages[0].id).toBe(duplicated.page!.id);

    const sequentialNote = structuredClone(note);
    sequentialNote.pages.forEach((page, index) => { page.title = `Page ${index + 1}`; });
    const sequentialDuplicate = duplicatePage(sequentialNote, "systems-1");
    expect(sequentialDuplicate.note.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Page 3", "Page 4"]);

    sequentialNote.pages[2].title = "Page 99";
    const ordinalNumberedDuplicate = duplicatePage(sequentialNote, "systems-1");
    expect(ordinalNumberedDuplicate.note.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Page 3", "Page 4"]);
  });

  it("keeps ordinal page titles sequential through create, move, delete, and restore", () => {
    const note = structuredClone(starterWorkspace.notes[0]);
    note.pages.forEach((page, index) => { page.title = `Page ${index + 1}`; });
    note.pages[1].title = "Read this first";

    const created = createPage(note, "plain");
    expect(created.note.pages.map((page) => page.title)).toEqual(["Page 1", "Read this first", "Page 3", "Page 4"]);

    const duplicated = duplicatePage(created.note, created.note.pages[0].id);
    expect(duplicated.note.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Read this first", "Page 4", "Page 5"]);

    const moved = reorderPage(duplicated.note, duplicated.note.pages[4].id, 1);
    expect(moved.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Page 3", "Read this first", "Page 5"]);

    const workspace = { ...structuredClone(starterWorkspace), notes: structuredClone(starterWorkspace.notes).map((candidate) => candidate.id === note.id ? moved : candidate) };
    const pageToDelete = moved.pages[2];
    const trashed = trashPage(workspace, note.id, pageToDelete.id);
    expect(trashed.notes.find((candidate) => candidate.id === note.id)?.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Read this first", "Page 4"]);

    const restored = restoreTrashItem(trashed, trashed.trash.at(-1)!.id);
    expect(restored.notes.find((candidate) => candidate.id === note.id)?.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Page 3", "Read this first", "Page 5"]);
  });

  it("creates a fresh page without copying an imported page surface", () => {
    const note = structuredClone(starterWorkspace.notes[0]);
    const source = note.pages[0];
    source.backgroundAssetId = "paper-template";
    source.backgroundMime = "application/pdf";
    source.backgroundPageNumber = 3;
    source.notebookTemplateId = "template-paper";
    source.templateContentReset = true;
    source.attachments.push({ id: "attachment-1", assetId: "asset-1", name: "source.pdf", mime: "application/pdf", size: 10, x: 12, y: 14, width: 100, height: 120, rotation: 0 });

    const created = createPage(note, source.template).page;

    expect(created).toMatchObject({ template: source.template, title: "Page 4" });
    expect(created.wrapTextAroundImages).toBe(false);
    expect(created.blocks).toHaveLength(1);
    expect(created.attachments).toEqual([]);
    expect(created.backgroundAssetId).toBeUndefined();
    expect(created.backgroundMime).toBeUndefined();
    expect(created.backgroundPageNumber).toBeUndefined();
    expect(created.notebookTemplateId).toBeUndefined();
    expect(created.templateContentReset).toBeUndefined();
  });

  it("renumbers bare ordinal labels while leaving custom page names untouched", () => {
    const pages = structuredClone(starterWorkspace.notes[0].pages);
    pages[0].title = "99";
    pages[1].title = "Page 88";
    pages[2].title = "Page 3 — research notes";

    const renumbered = renumberOrdinalPageTitles(pages);
    expect(renumbered.map((page) => page.title)).toEqual(["1", "Page 2", "Page 3 — research notes"]);
    expect(renumbered[2].title).toBe(pages[2].title);
  });

  it("duplicates layout fields with fresh block IDs while retaining their durable provenance mapping", () => {
    const saved = saveTemplateLayout(structuredClone(starterWorkspace), {
      name: "Duplicated ruled field",
      target: { kind: "built-in", template: "ruled" },
      instantiateOnNewPage: false,
      pages: [{ sourcePage: "all", guides: [], fields: [createTemplateField({ id: "answer", name: "Answer", rect: { x: 90, y: 160, width: 280, height: 44 }, color: "#345678" })] }],
    });
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, ["systems-1"]).workspace;
    const original = applied.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "answer")!;
    const duplicate = duplicatePage(applied.notes[0], "systems-1").page!;
    const copied = duplicate.blocks.find((block) => block.templateField?.fieldId === "answer")!;

    expect(copied.id).not.toBe(original.id);
    expect(copied.html).toBe("<div><br></div>");
    expect(copied.templateField).toEqual(original.templateField);
    expect(copied).toMatchObject({ x: 90, y: 160, width: 280, height: 44, color: "#345678" });
  });

  it("treats layout save, apply, revision, and synchronized revision as atomic undo/redo history states", () => {
    const base = structuredClone(starterWorkspace);
    const draft = {
      name: "History layout",
      target: { kind: "built-in" as const, template: "ruled" as const },
      instantiateOnNewPage: false,
      pages: [{ sourcePage: "all" as const, guides: [], fields: [createTemplateField({ id: "history-field", name: "History field", rect: { x: 90, y: 160, width: 260, height: 42 }, color: "#222222" })] }],
    };
    const saved = saveTemplateLayout(base, draft);
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, ["systems-1"]).workspace;
    const revised = saveTemplateLayout(applied, {
      ...saved.layout,
      pages: [{ ...saved.layout.pages[0], fields: [{ ...saved.layout.pages[0].fields[0], rect: { x: 140, y: 180, width: 300, height: 48 }, color: "#884422" }] }],
    });
    const synchronized = applyTemplateLayout(revised.workspace, revised.layout.id, ["systems-1"]).workspace;
    let history = createHistory(base);
    history = commitHistory(history, saved.workspace);
    history = commitHistory(history, applied);
    history = commitHistory(history, revised.workspace);
    history = commitHistory(history, synchronized);

    const finalBlock = history.present.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "history-field")!;
    expect(finalBlock).toMatchObject({ x: 140, y: 180, width: 300, height: 48, color: "#884422", templateField: { layoutVersion: 2 } });
    history = undoHistory(history);
    expect(history.present.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "history-field")).toMatchObject({ x: 90, y: 160, templateField: { layoutVersion: 1 } });
    history = undoHistory(history);
    expect(history.present.templateLayouts[0]).toMatchObject({ version: 1, pages: [{ fields: [expect.objectContaining({ rect: { x: 90, y: 160, width: 260, height: 42 } })] }] });
    history = undoHistory(history);
    expect(history.present.notes[0].pages[0].blocks.some((block) => block.templateField?.fieldId === "history-field")).toBe(false);
    history = undoHistory(history);
    expect(history.present.templateLayouts).toHaveLength(0);
    history = redoHistory(redoHistory(redoHistory(redoHistory(history))));
    expect(history.present.notes[0].pages[0].blocks.find((block) => block.templateField?.fieldId === "history-field")).toMatchObject({ x: 140, y: 180, templateField: { layoutVersion: 2 } });
  });

  it("marks deleted page links broken and repairs them on restore", () => {
    const trashed = trashPage(starterWorkspace, "systems-note", "systems-1");
    expect(trashed.links.find((link) => link.id === "link-1")?.broken).toBe(true);
    const restored = restoreTrashItem(trashed, trashed.trash[0].id);
    expect(restored.notes[0].pages.some((page) => page.id === "systems-1")).toBe(true);
    expect(restored.links.find((link) => link.id === "link-1")?.broken).toBe(false);
  });

  it("derives exact backlinks from the authoritative link table", () => {
    const links = backlinksFor(starterWorkspace, { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" });
    expect(links.map((link) => link.id)).toContain("link-1");
  });

  it("derives a complete link path independently of visit history", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "source-to-leaf",
      source: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
      target: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
      label: "Quick capture",
      context: "Path test",
      createdAt: "2026-07-11T00:00:00.000Z",
    });

    expect(linkedNotePathFor(workspace, "capture-note", "capture-1").map(({ noteId, pageId, viaLinkId }) => ({ noteId, pageId, viaLinkId }))).toEqual([
      { noteId: "systems-note", pageId: "systems-1", viaLinkId: undefined },
      { noteId: "source-note", pageId: "source-1", viaLinkId: "link-1" },
      { noteId: "capture-note", pageId: "capture-1", viaLinkId: "source-to-leaf" },
    ]);
  });

  it("chooses a stable context-rich route and cuts broken links and cycles", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push(
      {
        id: "source-to-capture",
        source: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
        target: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        label: "Quick capture",
        context: "Long route",
        createdAt: "2026-07-11T00:00:00.000Z",
      },
      {
        id: "cycle-back",
        source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        target: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" },
        label: "System",
        context: "Cycle",
        createdAt: "2026-07-12T00:00:00.000Z",
      },
      {
        id: "broken-shortcut",
        source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" },
        target: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        label: "Broken shortcut",
        context: "Ignored",
        createdAt: "2026-07-08T00:00:00.000Z",
        broken: true,
      },
    );

    const path = linkedNotePathFor(workspace, "capture-note", "capture-1");
    expect(path.map((step) => step.noteId)).toEqual(["systems-note", "source-note", "capture-note"]);
    expect(new Set(path.map((step) => step.noteId)).size).toBe(path.length);
    expect(path.map((step) => step.viaLinkId)).not.toContain("broken-shortcut");
    const paths = linkedNotePathsFor(workspace, "capture-note", "capture-1");
    expect(paths.primary.cycleCut).toBe(true);
    expect(paths.alternatives.some((candidate) => candidate.repeatedNoteIds.length > 0 && candidate.steps.some((step) => step.repeated))).toBe(true);
  });

  it("returns alternate routes and groups parallel links without inventing ancestry", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push(
      {
        id: "capture-to-source-direct-a",
        source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
        label: "Source",
        context: "Direct route A",
        createdAt: "2026-07-11T00:00:00.000Z",
      },
      {
        id: "capture-to-source-direct-b",
        source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
        target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
        label: "Source again",
        context: "Direct route B",
        createdAt: "2026-07-12T00:00:00.000Z",
      },
    );

    const result = linkedNotePathsFor(workspace, "source-note", "source-1");
    expect(result.candidateCount).toBe(2);
    expect(result.primary.steps.map((step) => step.noteId)).toEqual(["capture-note", "systems-note", "source-note"]);
    expect(result.alternatives[0].steps.map((step) => step.noteId)).toEqual(["capture-note", "source-note"]);
    expect(result.alternatives[0].steps.at(-1)?.viaLinkIds).toEqual(["capture-to-source-direct-a", "capture-to-source-direct-b"]);
    expect(result.alternatives[0].steps).not.toContainEqual(expect.objectContaining({ noteId: "systems-note" }));
  });

  it("resolves an owned file endpoint into its notebook path and ignores standalone files", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.files = [
      { id: "owned-file", folderId: "folder-sources", assetId: "asset-owned", name: "owned.png", mime: "image/png", size: 42, updatedAt: "2026-07-10T00:00:00.000Z", noteId: "source-note", pageId: "source-1" },
      { id: "standalone-file", folderId: "folder-sources", assetId: "asset-alone", name: "alone.png", mime: "image/png", size: 42, updatedAt: "2026-07-10T00:00:00.000Z" },
    ];
    workspace.links = [
      { id: "to-owned-file", source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" }, target: { kind: "file", id: "owned-file" }, label: "Owned", context: "Owned file route", createdAt: "2026-07-10T00:00:00.000Z" },
      { id: "to-standalone-file", source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "file", id: "standalone-file" }, label: "Standalone", context: "No note owner", createdAt: "2026-07-10T00:00:00.000Z" },
    ];

    const result = linkedNotePathsFor(workspace, "source-note", "source-1");
    expect(result.primary.steps.map((step) => step.noteId)).toEqual(["capture-note", "source-note"]);
    expect(result.primary.targetMatch).toBe("exact-page");
    expect(result.primary.steps.at(-1)).toMatchObject({ viaLinkId: "to-owned-file", viaTargetKind: "file" });
    expect(result.primary.steps.map((step) => step.viaLinkId)).not.toContain("to-standalone-file");
  });

  it("prefers a connection to the active page over a longer chain to another page", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "capture-to-source-page-two",
      source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" },
      target: { kind: "page", id: "source-2", noteId: "source-note", pageId: "source-2" },
      label: "PDF excerpts",
      context: "Exact page route",
      createdAt: "2026-07-14T00:00:00.000Z",
    });
    workspace.links.push({
      id: "generic-source-note-route",
      source: { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "note", id: "source-note", noteId: "source-note" },
      label: "Source note",
      context: "Generic note route",
      createdAt: "2026-07-15T00:00:00.000Z",
    });

    expect(linkedNotePathFor(workspace, "source-note", "source-2").map((step) => step.noteId)).toEqual(["capture-note", "source-note"]);
    expect(linkedNotePathFor(workspace, "source-note", "source-2").at(-1)).toMatchObject({ pageId: "source-2", viaLinkId: "capture-to-source-page-two" });
    const result = linkedNotePathsFor(workspace, "source-note", "source-2");
    expect(result.primary.targetMatch).toBe("exact-page");
    expect(result.alternatives.some((path) => path.targetMatch === "note-generic")).toBe(true);
  });

  it("keeps page connections complete across descendant sources and broken targets", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "broken-stroke-link",
      source: { kind: "stroke", id: "stroke-source", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "page", id: "missing-page", noteId: "missing-note", pageId: "missing-page" },
      label: "Missing destination",
      context: "Broken test",
      createdAt: "2026-07-13T00:00:00.000Z",
      broken: true,
      selection: { kind: "stroke-polygon", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] },
    });
    const pageLinks = outgoingFor(workspace, { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" });
    expect(pageLinks.map((link) => link.id)).toEqual(expect.arrayContaining(["link-1", "broken-stroke-link"]));
  });

  it("keeps direct note connections separate from links authored on its pages", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "direct-note-link",
      source: { kind: "note", id: "systems-note", noteId: "systems-note" },
      target: { kind: "note", id: "source-note", noteId: "source-note" },
      label: "Source material & excerpts",
      context: "Linked from A system for connected thought",
      createdAt: "2026-07-13T00:00:00.000Z",
    });
    expect(directOutgoingFor(workspace, { kind: "note", id: "systems-note", noteId: "systems-note" }).map((link) => link.id)).toEqual(["direct-note-link"]);
    expect(outgoingFor(workspace, { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" }).map((link) => link.id)).not.toContain("direct-note-link");
  });

  it("unlinks inline content without deleting its text or other page material", () => {
    const unlinked = unlinkWorkspaceLink(starterWorkspace, "link-1");
    const html = unlinked.notes.find((note) => note.id === "systems-note")!.pages[0].blocks.find((block) => block.id === "block-4")!.html;
    expect(unlinked.links.some((link) => link.id === "link-1")).toBe(false);
    expect(html).toContain("References preserve the surrounding network.");
    expect(html).not.toContain("data-source-id=\"starter-span-1\"");
    expect(unwrapInlineLink("<div><a data-source-id='source.with+symbols'><strong>Keep me</strong></a></div>", "source.with+symbols")).toBe("<div><strong>Keep me</strong></div>");
    expect(unlinkWorkspaceLink(starterWorkspace, "missing-link")).toBe(starterWorkspace);
  });

  it("accepts durable character ranges on precise text links", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.links.push({
      id: "precise-text-link",
      source: { kind: "text", id: "span-precise", noteId: "systems-note", pageId: "systems-1" },
      target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" },
      label: "Source",
      context: "Lassoed text",
      createdAt: "2026-07-13T00:00:00.000Z",
      selection: { kind: "text-range", blockId: "block-2", start: 4, end: 15 },
    });

    expect(isWorkspaceDocument(workspace)).toBe(true);
    expect(workspace.links.at(-1)?.selection).toEqual({ kind: "text-range", blockId: "block-2", start: 4, end: 15 });
  });

  it("removes only a legacy link region when unlinking", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].pages[0].regions.push({ id: "region-link", linkId: "region-record", label: "Region", x: 10, y: 10, width: 20, height: 20, rotation: 0 });
    workspace.links.push({ id: "region-record", source: { kind: "region", id: "region-link", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" }, label: "Source", context: "Region", createdAt: "2026-07-13T00:00:00.000Z" });
    const unlinked = unlinkWorkspaceLink(workspace, "region-record");
    expect(unlinked.notes[0].pages[0].regions.some((region) => region.id === "region-link")).toBe(false);
    expect(unlinked.notes[0].pages[0].blocks).toHaveLength(workspace.notes[0].pages[0].blocks.length);
  });

  it("finds only non-broken linked note targets that still await authored content", () => {
    const scaffold = createEmptyNote("folder-new-notes", "Scaffold target");
    scaffold.id = "awaiting-scaffold";
    const titleOnly = createEmptyNote("folder-new-notes", "Title only target");
    titleOnly.id = "awaiting-title";
    titleOnly.pages[0].blocks = titleOnly.pages[0].blocks.filter((block) => block.kind === "title");
    const substantive = createEmptyNote("folder-new-notes", "Written target");
    substantive.id = "written-target";
    substantive.pages[0].blocks[1].html = "<div>A real paragraph.</div>";
    const drawing = createEmptyNote("folder-new-notes", "Drawing target");
    drawing.id = "drawing-target";
    drawing.pages[0].strokes.push({ id: "stroke", color: "#000", size: 2, points: [{ x: 1, y: 1 }], rotation: 0 });
    const brokenOnly = createEmptyNote("folder-new-notes", "Broken target");
    brokenOnly.id = "broken-target";
    const source = { kind: "note" as const, id: "systems-note", noteId: "systems-note" };
    const workspace = {
      ...starterWorkspace,
      notes: [titleOnly, scaffold, substantive, drawing, brokenOnly, ...starterWorkspace.notes],
      links: [
        { id: "title-link", source, target: { kind: "note" as const, id: titleOnly.id }, label: titleOnly.title, context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
        { id: "scaffold-page-link", source, target: { kind: "page" as const, id: scaffold.pages[0].id, noteId: scaffold.id, pageId: scaffold.pages[0].id }, label: scaffold.title, context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
        { id: "scaffold-duplicate", source, target: { kind: "note" as const, id: scaffold.id }, label: scaffold.title, context: "Duplicate", createdAt: "2026-07-13T00:00:01.000Z" },
        { id: "written-link", source, target: { kind: "note" as const, id: substantive.id }, label: substantive.title, context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
        { id: "drawing-link", source, target: { kind: "note" as const, id: drawing.id }, label: drawing.title, context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
        { id: "broken-link", source, target: { kind: "note" as const, id: brokenOnly.id }, label: brokenOnly.title, context: "Test", createdAt: "2026-07-13T00:00:00.000Z", broken: true },
        { id: "missing-link", source, target: { kind: "note" as const, id: "missing-note" }, label: "Missing", context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
        { id: "file-link", source, target: { kind: "file" as const, id: "missing-file" }, label: "File", context: "Test", createdAt: "2026-07-13T00:00:00.000Z" },
      ],
    };

    expect(linkedNotesAwaitingContent(workspace).map((note) => note.id)).toEqual([titleOnly.id, scaffold.id]);
  });

  it("supports bounded undo and redo", () => {
    const initial = createHistory(starterWorkspace);
    const extraNote = createEmptyNote("folder-new-notes", "Second note");
    const next = { ...starterWorkspace, notes: [...starterWorkspace.notes, extraNote] };
    const committed = commitHistory(initial, next);
    expect(undoHistory(committed).present.notes).toHaveLength(starterWorkspace.notes.length);
    expect(redoHistory(undoHistory(committed)).present.notes).toHaveLength(starterWorkspace.notes.length + 1);
  });

  it("sets a note surface and first-page template only at creation", () => {
    const note = createEmptyNote("folder-new-notes", "Spatial note", "canvas", "dots");
    expect(note.mode).toBe("canvas");
    expect(note.pages[0].template).toBe("dots");
  });

  it("moves folders and files without changing their stable link identities", () => {
    const file = { id: "file-1", folderId: "folder-sources", assetId: "asset-1", name: "source.pdf", mime: "application/pdf", size: 42, updatedAt: "2026-07-10T00:00:00.000Z", noteId: "source-note", pageId: "source-1", attachmentId: "attachment-1" };
    const linked = { ...starterWorkspace, files: [file], links: [...starterWorkspace.links, { id: "file-link", source: { kind: "page" as const, id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "file" as const, id: file.id }, label: file.name, context: "File link", createdAt: "2026-07-10T00:00:00.000Z" }] };
    const movedFolder = moveFolder(linked, "folder-sources", "folder-ideas");
    expect(getFolderName(movedFolder, "folder-sources")).toBe("Ideas / Sources");
    const movedFile = moveFile(movedFolder, file.id, "folder-new-notes");
    const renamed = renameFile(movedFile, file.id, "renamed.pdf");
    expect(renamed.files[0]).toMatchObject({ id: file.id, folderId: "folder-new-notes", name: "renamed.pdf" });
    expect(renamed.links.find((link) => link.id === "file-link")?.label).toBe("renamed.pdf");
    expect(renamed.links.find((link) => link.id === "file-link")?.broken).toBeFalsy();
  });

  it("retains a PDF page citation when its destination file is renamed", () => {
    const file = { id: "file-pdf", folderId: "folder-sources", assetId: "asset-pdf", name: "source.pdf", mime: "application/pdf", size: 42, updatedAt: "2026-07-10T00:00:00.000Z" };
    const linked = { ...starterWorkspace, files: [file], links: [...starterWorkspace.links, { id: "pdf-page-link", source: { kind: "page" as const, id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "file" as const, id: file.id, pdfPage: 37 }, label: "source.pdf · Page 37", context: "PDF citation", createdAt: "2026-07-10T00:00:00.000Z" }] };

    const renamed = renameFile(linked, file.id, "renamed.pdf");

    expect(renamed.links.find((link) => link.id === "pdf-page-link")).toMatchObject({
      label: "renamed.pdf · Page 37",
      target: { id: file.id, pdfPage: 37 },
    });
  });

  it("trashes and restores files and complete folder subtrees with their links", () => {
    const file = { id: "file-1", folderId: "folder-knowledge", assetId: "asset-1", name: "diagram.png", mime: "image/png", size: 42, updatedAt: "2026-07-10T00:00:00.000Z", noteId: "systems-note", pageId: "systems-1", attachmentId: "attachment-1" };
    const linked = { ...starterWorkspace, files: [file], links: [...starterWorkspace.links, { id: "file-link", source: { kind: "page" as const, id: "capture-1", noteId: "capture-note", pageId: "capture-1" }, target: { kind: "file" as const, id: file.id }, label: file.name, context: "File link", createdAt: "2026-07-10T00:00:00.000Z" }] };
    const fileTrashed = trashFile(linked, file.id);
    expect(fileTrashed.links.find((link) => link.id === "file-link")?.broken).toBe(true);
    const fileRestored = restoreTrashItem(fileTrashed, fileTrashed.trash.at(-1)!.id);
    expect(fileRestored.files.some((item) => item.id === file.id)).toBe(true);
    expect(fileRestored.links.find((link) => link.id === "file-link")?.broken).toBe(false);

    const folderTrashed = trashFolder(linked, "folder-ideas");
    expect(folderTrashed.folders.some((folder) => folder.id === "folder-knowledge")).toBe(false);
    expect(folderTrashed.files.some((item) => item.id === file.id)).toBe(false);
    const folderRestored = restoreTrashItem(folderTrashed, folderTrashed.trash.at(-1)!.id);
    expect(folderRestored.folders.some((folder) => folder.id === "folder-knowledge")).toBe(true);
    expect(folderRestored.files.some((item) => item.id === file.id)).toBe(true);
  });

  it("trashes every item in an explorer multi-selection", () => {
    const files = [
      { id: "file-a", folderId: "folder-sources", assetId: "asset-a", name: "a.txt", mime: "text/plain", size: 12, updatedAt: "2026-07-10T00:00:00.000Z" },
      { id: "file-b", folderId: "folder-sources", assetId: "asset-b", name: "b.txt", mime: "text/plain", size: 24, updatedAt: "2026-07-10T00:00:00.000Z" },
    ];
    const selected = trashWorkspaceItems({ ...structuredClone(starterWorkspace), files }, [
      { kind: "file", id: "file-a" },
      { kind: "file", id: "file-b" },
    ]);

    expect(selected.files).toEqual([]);
    expect(selected.trash.filter((item) => item.kind === "file").map((item) => (item.data as typeof files[number]).id)).toEqual(["file-a", "file-b"]);
  });

  it("migrates legacy notes and plain text into the current workspace schema", () => {
    const migrated = migrateLegacyWorkspace({ notes: [{ id: "n1", title: "Legacy", folder: "Inbox", pages: [{ id: "p1", title: "Page", blocks: [{ id: "b1", content: "Hello\nworld", lineHeight: 1.8 }] }] }], links: [] });
    expect(migrated.schemaVersion).toBe(WORKSPACE_SCHEMA_VERSION);
    expect(migrated.notes[0].pages[0].blocks[0].html).toContain("Hello");
    expect(migrated.notes[0].pages[0].blocks[0].lineHeight).toBe(1.8);
    expect(migrated.notes[0].pages[0].wrapTextAroundImages).toBe(false);
    expect(migrated.notes[0].continuousPageScroll).toBe(false);
    expect(migrated.folders.some((folder) => folder.name === "Inbox")).toBe(true);
  });

  it("assigns the earliest valid inbound link once and tombstones it after unlink", () => {
    const workspace = structuredClone(starterWorkspace);
    const target = workspace.notes.find((note) => note.id === "source-note")!;
    delete target.originLinkId;
    workspace.links.push({ id: "later-source", source: { kind: "page", id: "capture-1", noteId: "capture-note", pageId: "capture-1" }, target: { kind: "page", id: "source-1", noteId: "source-note", pageId: "source-1" }, label: "Later", context: "", createdAt: "2026-07-12T00:00:00.000Z" });
    const assigned = assignUnassignedNoteOrigins(workspace);
    expect(assigned.notes.find((note) => note.id === "source-note")?.originLinkId).toBe("link-1");
    const unlinked = unlinkWorkspaceLink(assigned, "link-1");
    expect(unlinked.notes.find((note) => note.id === "source-note")?.originLinkId).toBeNull();
    expect(assignUnassignedNoteOrigins(unlinked).notes.find((note) => note.id === "source-note")?.originLinkId).toBeNull();

    const v3 = structuredClone(workspace) as unknown as { schemaVersion: number; notes: typeof workspace.notes; links: typeof workspace.links };
    v3.schemaVersion = 3;
    delete v3.notes.find((note) => note.id === "source-note")!.originLinkId;
    expect(migrateWorkspaceV3(v3).notes.find((note) => note.id === "source-note")?.originLinkId).toBe("link-1");
  });

  it("keeps legacy Inbox content while new workspaces start without an Inbox", () => {
    expect(starterWorkspace.folders.some((folder) => folder.name === "Inbox")).toBe(false);
    expect(starterWorkspace.notes.find((note) => note.id === "capture-note")?.folderId).toBe("folder-new-notes");

    const migrated = migrateLegacyWorkspace({ notes: [{ id: "legacy-inbox", title: "Keep me", folder: "Inbox", pages: [] }], links: [] });
    expect(migrated.notes.find((note) => note.id === "legacy-inbox")?.folderId).toBe(migrated.folders.find((folder) => folder.name === "Inbox")?.id);
  });

  it("adds durable default folders without replacing matching old identities", () => {
    const oldNewNotesId = "user-folder-new-notes";
    const oldWorkspace = {
      ...starterWorkspace,
      folders: [
        { id: oldNewNotesId, name: "New Notes", parentId: null, order: 0 },
        ...starterWorkspace.folders.filter((folder) => !folder.systemRole),
      ],
      notebookTemplates: undefined,
    };
    const normalized = ensureWorkspaceDefaults(oldWorkspace as unknown as typeof starterWorkspace);
    expect(getDefaultFolderId(normalized, "new-notes")).toBe(oldNewNotesId);
    expect(normalized.folders.find((folder) => folder.id === oldNewNotesId)?.systemRole).toBe("new-notes");
    expect(normalized.folders.filter((folder) => folder.systemRole === "imported-material")).toHaveLength(1);
    expect(normalized.notebookTemplates).toEqual([]);
  });

  it("creates notes in New Notes by default and honors an explicit existing folder", () => {
    const defaultResult = createNoteInWorkspace(starterWorkspace, { title: "Default destination" });
    expect(defaultResult.note.folderId).toBe(getDefaultFolderId(starterWorkspace, "new-notes"));
    expect(defaultResult.workspace.notes[0].id).toBe(defaultResult.note.id);

    const explicitResult = createNoteInWorkspace(starterWorkspace, { folderId: "folder-research" });
    expect(explicitResult.note.folderId).toBe("folder-research");
  });

  it("keeps imported notebook templates newest first and sequences PDF backgrounds", () => {
    const workspaceWithFiles = { ...starterWorkspace, files: [{
      id: "file-old", folderId: "folder-research", assetId: "asset-old", name: "old.png", mime: "image/png",
      size: 10, updatedAt: "2026-07-10T00:00:00.000Z",
    }] };
    const older = addNotebookTemplate(workspaceWithFiles, {
      assetId: "asset-old", fileId: "file-old", name: "old.png", mime: "image/png",
      createdAt: "2026-07-10T00:00:00.000Z",
    });
    const newer = addNotebookTemplate(older.workspace, {
      assetId: "asset-pdf", fileId: "file-pdf", name: "planner.pdf", mime: "application/pdf",
      pageCount: 3, createdAt: "2026-07-12T00:00:00.000Z",
    });
    expect(newestNotebookTemplates(newer.workspace).map((template) => template.name)).toEqual(["planner.pdf", "old.png"]);
    expect(older.workspace.files[0].folderId).toBe(getDefaultFolderId(starterWorkspace, "imported-material"));

    const note = createEmptyNote("folder-new-notes", "Planner");
    note.pages[0].strokes.push({ id: "stroke-existing", color: "#000", size: 2, points: [{ x: 1, y: 1 }], rotation: 0 });
    note.pages[0].regions.push({ id: "region-existing", linkId: "link-existing", label: "Existing region", x: 1, y: 1, width: 10, height: 10, rotation: 0 });
    note.pages[0].attachments.push({ id: "attachment-existing", assetId: "asset-existing", name: "existing.png", mime: "image/png", size: 10, x: 1, y: 1, width: 10, height: 10, rotation: 0 });
    const applied = applyNotebookTemplate(note, newer.template, note.pages[0].id);
    expect(applied.pages).toHaveLength(3);
    expect(applied.pages.map((page) => page.backgroundPageNumber)).toEqual([1, 2, 3]);
    expect(applied.pages.every((page) => page.backgroundAssetId === "asset-pdf")).toBe(true);
    expect(applied.pages.every((page) => page.notebookTemplateId === newer.template.id)).toBe(true);
    expect(applied.pages.every((page) => page.blocks.length === 0)).toBe(true);
    expect(applied.pages.every((page) => page.strokes.length === 0)).toBe(true);
    expect(applied.pages.every((page) => page.regions.length === 0)).toBe(true);
    expect(applied.pages.every((page) => page.attachments.length === 0)).toBe(true);
    expect(applied.pages.every((page) => page.templateContentReset)).toBe(true);
  });

  it("expands a provisional PDF without clearing source page one or creating starter blocks", () => {
    const added = addNotebookTemplate(starterWorkspace, { assetId: "asset-provisional", fileId: "file-provisional", name: "provisional.pdf", mime: "application/pdf", pageCount: 1 });
    const installed = applyNotebookTemplate(structuredClone(starterWorkspace.notes[0]), added.template, "systems-1");
    const first = installed.pages[0];
    first.blocks.push({ id: "authored", type: "text", kind: "body", html: "<div>Keep this answer</div>", x: 80, y: 160, width: 300, height: 44, rotation: 0 });
    first.strokes.push({ id: "ink", color: "#222", size: 2, points: [{ x: 1, y: 1 }], rotation: 0 });
    const expanded = expandNotebookTemplatePages(installed, { ...added.template, pageCount: 3 }, first.id);
    expect(expanded.note.pages[0].blocks).toContainEqual(expect.objectContaining({ id: "authored", html: "<div>Keep this answer</div>" }));
    expect(expanded.note.pages[0].strokes).toContainEqual(expect.objectContaining({ id: "ink" }));
    expect(expanded.note.pages.slice(1, 3).map((page) => page.backgroundPageNumber)).toEqual([2, 3]);
    expect(expanded.note.pages.slice(1, 3).every((page) => page.blocks.length === 0 && page.strokes.length === 0 && page.regions.length === 0 && page.attachments.length === 0)).toBe(true);
  });

  it("does not trash durable default folders", () => {
    const folderId = getDefaultFolderId(starterWorkspace, "imported-material");
    expect(trashFolder(starterWorkspace, folderId)).toBe(starterWorkspace);
  });

  it("derives concise safe linked-note titles with an honest fallback", () => {
    expect(deriveLinkedNoteTitle("  A\n useful\tlinked phrase  ")).toBe("A useful linked phrase");
    expect(deriveLinkedNoteTitle("bad/path:* title?")).toBe("bad path title");
    expect(deriveLinkedNoteTitle(" \u0000 \n ")).toBe("Untitled note");
    expect(deriveLinkedNoteTitle("A deliberately long linked selection that should finish at a readable word boundary instead of splitting a word")).toMatch(/^A deliberately long linked selection.+…$/);
  });

  it("normalizes durable note titles without discarding legitimate fallback labels", () => {
    expect(normalizeNoteTitle("  Research\n  synthesis  ")).toBe("Research synthesis");
    expect(normalizeNoteTitle("Untitled note")).toBe("Untitled note");
    expect(createEmptyNote("folder-new-notes", "  Named\t note ").title).toBe("Named note");

    const workspace = structuredClone(starterWorkspace);
    workspace.notes[0].title = "  Durable\n title  ";
    workspace.notes[1].title = "";
    const normalized = ensureWorkspaceDefaults(workspace);
    expect(normalized.notes[0].title).toBe("Durable title");
    expect(normalized.notes[1].title).toBe("Untitled note");
  });

  it("moves a validated selection atomically and rejects cycles or system-folder sources", () => {
    const workspace = structuredClone(starterWorkspace);
    workspace.files = [
      { id: "move-file-a", folderId: "folder-imported-material", assetId: "asset-a", name: "a.pdf", mime: "application/pdf", size: 1, updatedAt: "2026-07-10T00:00:00.000Z" },
      { id: "move-file-b", folderId: "folder-imported-material", assetId: "asset-b", name: "b.png", mime: "image/png", size: 1, updatedAt: "2026-07-10T00:00:00.000Z" },
    ];
    const refs = [{ kind: "file" as const, id: "move-file-a" }, { kind: "file" as const, id: "move-file-b" }];
    const moved = moveWorkspaceItems(workspace, refs, "folder-new-notes");
    expect(moved.files.map((file) => file.folderId)).toEqual(["folder-new-notes", "folder-new-notes"]);
    expect(moved.links).toEqual(workspace.links);
    expect(undoHistory(commitHistory(createHistory(workspace), moved)).present.files.map((file) => file.folderId)).toEqual(["folder-imported-material", "folder-imported-material"]);

    const cycle = validateWorkspaceMove(workspace, [{ kind: "folder", id: "folder-ideas" }], "folder-knowledge");
    expect(cycle).toMatchObject({ valid: false });
    expect(moveWorkspaceItems(workspace, [{ kind: "folder", id: "folder-ideas" }], "folder-knowledge")).toBe(workspace);
    expect(validateWorkspaceMove(workspace, [{ kind: "folder", id: "folder-new-notes" }], "folder-ideas")).toMatchObject({ valid: false });
    expect(validateWorkspaceMove(workspace, [{ kind: "folder", id: "folder-ideas" }, { kind: "note", id: "systems-note" }], "folder-research")).toMatchObject({ valid: false });
  });

  it("computes mode-independent rectangular text wrapping from real geometry", () => {
    const page = structuredClone(starterWorkspace.notes[0].pages[0]);
    const block = { ...page.blocks[0], x: 0, y: 0, width: 400, height: 300, rotation: 0 };
    page.blocks = [block];
    page.attachments = [{ id: "overlap", assetId: "asset", name: "image", mime: "image/png", size: 1, x: 20, y: 60, width: 120, height: 100, rotation: 0 }];
    expect(rectangularTextWrapExclusions(page, block)).toEqual([{ side: "left", width: 133, top: 39, height: 116 }]);
    const rotated = axisAlignedBounds({ x: 100, y: 100, width: 80, height: 40, rotation: 90 });
    expect(rotated.x).toBeCloseTo(120); expect(rotated.y).toBeCloseTo(80); expect(rotated.width).toBeCloseTo(40); expect(rotated.height).toBeCloseTo(80);
    page.attachments[0].x = 500;
    expect(rectangularTextWrapExclusions(page, block)).toEqual([]);

    const shortBlock = { ...block, height: 100 };
    page.attachments[0].x = 20;
    expect(rectangularTextWrapExclusions(page, shortBlock)).toEqual([{ side: "left", width: 133, top: 39, height: 116 }]);
  });

  it("uses per-side block padding from the editor content-box origin", () => {
    const page = structuredClone(starterWorkspace.notes[0].pages[0]);
    const block = {
      ...page.blocks[0], x: 0, y: 0, width: 400, height: 300, rotation: 0,
      padding: { top: 20, right: 30, bottom: 40, left: 25 },
    };
    page.blocks = [block];
    page.attachments = [{ id: "padded-overlap", assetId: "asset", name: "image", mime: "image/png", size: 1, x: 20, y: 60, width: 120, height: 100, rotation: 0 }];

    expect(rectangularTextWrapExclusions(page, block)).toEqual([{ side: "left", width: 118, top: 27, height: 116 }]);
  });

  it("uses only image MIME attachments as wrap obstacles", () => {
    const page = structuredClone(starterWorkspace.notes[0].pages[0]);
    const block = { ...page.blocks[0], id: "wrap-target", x: 0, y: 0, width: 400, height: 300, rotation: 0 };
    const empty = { ...block, id: "empty-obstacle", html: "<div><br></div>", x: 20, y: 60, width: 120, height: 100 };
    const whitespace = { ...block, id: "whitespace-obstacle", html: "   ", x: 20, y: 60, width: 120, height: 100 };
    const visibleShape = { ...block, id: "visible-shape", type: "shape" as const, kind: "shape" as const, html: "<div>Visible shape</div>", x: 20, y: 60, width: 120, height: 100 };
    page.blocks = [block, empty, whitespace, visibleShape];
    page.attachments = [
      { id: "pdf-obstacle", assetId: "pdf", name: "source.pdf", mime: "application/pdf", size: 1, x: 20, y: 60, width: 120, height: 100, rotation: 0 },
      { id: "image-obstacle", assetId: "image", name: "source.png", mime: "image/png", size: 1, x: 20, y: 60, width: 120, height: 100, rotation: 0 },
    ];
    page.regions = [{ id: "region-obstacle", linkId: "link", label: "Region", x: 20, y: 60, width: 120, height: 100, rotation: 0 }];
    page.strokes = [{ id: "stroke-obstacle", color: "#000", size: 2, points: [{ x: 20, y: 60 }, { x: 140, y: 160 }], rotation: 0 }];
    page.backgroundAssetId = "template-image";
    page.backgroundMime = "image/png";

    expect(rectangularTextWrapExclusions(page, block)).toEqual([{ side: "left", width: 133, top: 39, height: 116 }]);
  });

  it("chooses the widest readable side and blocks the image slice when neither side is viable", () => {
    const page = structuredClone(starterWorkspace.notes[0].pages[0]);
    const block = { ...page.blocks[0], id: "wrap-target", x: 0, y: 0, width: 400, height: 360, rotation: 0 };
    page.blocks = [block];
    page.attachments = [{ id: "side-image", assetId: "side", name: "side.png", mime: "image/png", size: 1, x: 250, y: 60, width: 80, height: 100, rotation: 0 }];
    expect(rectangularTextWrapExclusions(page, block)).toEqual([expect.objectContaining({ side: "right" })]);

    page.attachments[0] = { ...page.attachments[0], x: 130, width: 210 };
    expect(rectangularTextWrapExclusions(page, block)).toEqual([expect.objectContaining({ side: "left", width: 370 })]);
  });

  it("detects freehand strokes that enter or cross a link lasso", () => {
    const lasso = [{ x: 40, y: 40 }, { x: 80, y: 40 }, { x: 80, y: 80 }, { x: 40, y: 80 }];
    expect(polylineIntersectsPolygon([{ x: 55, y: 55 }], lasso)).toBe(true);
    expect(polylineIntersectsPolygon([{ x: 10, y: 60 }, { x: 110, y: 60 }], lasso)).toBe(true);
    expect(polylineIntersectsPolygon([{ x: 10, y: 10 }, { x: 30, y: 30 }], lasso)).toBe(false);
  });

  it("wraps only when an overlap reaches rendered text pixels", () => {
    const exclusions = [
      { side: "left" as const, width: 120, top: 30, height: 60 },
      { side: "right" as const, width: 90, top: 120, height: 40 },
    ];
    const pixels = [{ left: 130, top: 40, right: 220, bottom: 58 }, { left: 330, top: 126, right: 390, bottom: 145 }];
    expect(filterWrapExclusionsByTextPixels(exclusions, pixels, 400)).toEqual([exclusions[1]]);
  });
});
