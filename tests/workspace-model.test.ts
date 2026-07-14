import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import {
  addNotebookTemplate, applyNotebookTemplate, backlinksFor, commitHistory, createEmptyNote, createFolder,
  createHistory, createNoteInWorkspace, deriveLinkedNoteTitle, directOutgoingFor, duplicatePage, ensureWorkspaceDefaults, getDefaultFolderId,
  getFolderName, isWorkspaceDocument, linkedNotesAwaitingContent, migrateLegacyWorkspace, moveFile, moveFolder, moveNote, newestNotebookTemplates, redoHistory, renameFile,
  reorderPage, restoreTrashItem, trashFile, trashFolder, trashPage, undoHistory,
  unlinkWorkspaceLink, unwrapInlineLink, outgoingFor,
} from "../app/workspace-model";
import { axisAlignedBounds, filterWrapExclusionsByTextPixels, rectangularTextWrapExclusions } from "../app/text-layout";
import { polylineIntersectsPolygon } from "../app/geometry";

describe("workspace model", () => {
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
    note.pages[0].blocks[1].fontFamily = "Georgia";
    note.pages[0].blocks[1].fontSize = 32;
    note.pages[0].blocks[1].lineHeight = 1.8;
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
    expect(duplicated.page?.blocks[1]).toMatchObject({ x: 82, y: 165, width: 650, height: 150, rotation: 0, fontFamily: "Georgia", fontSize: 32, lineHeight: 1.8 });
    expect(duplicated.page?.blocks.map((block) => block.id)).not.toEqual(note.pages[0].blocks.filter((block) => block.type === "text").map((block) => block.id));
    expect(duplicated.page).toMatchObject({
      template: "ruled",
      backgroundAssetId: "paper-template",
      backgroundMime: "application/pdf",
      backgroundPageNumber: 3,
      notebookTemplateId: "template-paper",
      templateContentReset: true,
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
    const customNumberedDuplicate = duplicatePage(sequentialNote, "systems-1");
    expect(customNumberedDuplicate.note.pages.map((page) => page.title)).toEqual(["Page 1", "Page 2", "Page 3", "Page 99"]);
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
    const extraNote = createEmptyNote("folder-inbox", "Second note");
    const next = { ...starterWorkspace, notes: [...starterWorkspace.notes, extraNote] };
    const committed = commitHistory(initial, next);
    expect(undoHistory(committed).present.notes).toHaveLength(starterWorkspace.notes.length);
    expect(redoHistory(undoHistory(committed)).present.notes).toHaveLength(starterWorkspace.notes.length + 1);
  });

  it("sets a note surface and first-page template only at creation", () => {
    const note = createEmptyNote("folder-inbox", "Spatial note", "canvas", "dots");
    expect(note.mode).toBe("canvas");
    expect(note.pages[0].template).toBe("dots");
  });

  it("moves folders and files without changing their stable link identities", () => {
    const file = { id: "file-1", folderId: "folder-sources", assetId: "asset-1", name: "source.pdf", mime: "application/pdf", size: 42, updatedAt: "2026-07-10T00:00:00.000Z", noteId: "source-note", pageId: "source-1", attachmentId: "attachment-1" };
    const linked = { ...starterWorkspace, files: [file], links: [...starterWorkspace.links, { id: "file-link", source: { kind: "page" as const, id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, target: { kind: "file" as const, id: file.id }, label: file.name, context: "File link", createdAt: "2026-07-10T00:00:00.000Z" }] };
    const movedFolder = moveFolder(linked, "folder-sources", "folder-ideas");
    expect(getFolderName(movedFolder, "folder-sources")).toBe("Ideas / Sources");
    const movedFile = moveFile(movedFolder, file.id, "folder-inbox");
    const renamed = renameFile(movedFile, file.id, "renamed.pdf");
    expect(renamed.files[0]).toMatchObject({ id: file.id, folderId: "folder-inbox", name: "renamed.pdf" });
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

  it("migrates legacy notes and plain text into schema version 2", () => {
    const migrated = migrateLegacyWorkspace({ notes: [{ id: "n1", title: "Legacy", folder: "Inbox", pages: [{ id: "p1", title: "Page", blocks: [{ id: "b1", content: "Hello\nworld", lineHeight: 1.8 }] }] }], links: [] });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.notes[0].pages[0].blocks[0].html).toContain("Hello");
    expect(migrated.notes[0].pages[0].blocks[0].lineHeight).toBe(1.8);
    expect(migrated.folders.some((folder) => folder.name === "Inbox")).toBe(true);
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

  it("computes mode-independent rectangular text wrapping from real geometry", () => {
    const page = structuredClone(starterWorkspace.notes[0].pages[0]);
    const block = { ...page.blocks[0], x: 0, y: 0, width: 400, height: 300, rotation: 0 };
    page.blocks = [block];
    page.attachments = [{ id: "overlap", assetId: "asset", name: "image", mime: "image/png", size: 1, x: 20, y: 60, width: 120, height: 100, rotation: 0 }];
    expect(rectangularTextWrapExclusions(page, block)).toEqual([{ side: "left", width: 138, top: 52, height: 116 }]);
    const rotated = axisAlignedBounds({ x: 100, y: 100, width: 80, height: 40, rotation: 90 });
    expect(rotated.x).toBeCloseTo(120); expect(rotated.y).toBeCloseTo(80); expect(rotated.width).toBeCloseTo(40); expect(rotated.height).toBeCloseTo(80);
    page.attachments[0].x = 500;
    expect(rectangularTextWrapExclusions(page, block)).toEqual([]);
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
