import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import {
  backlinksFor, commitHistory, createEmptyNote, createFolder, createHistory, duplicatePage,
  getFolderName, migrateLegacyWorkspace, moveFile, moveFolder, moveNote, redoHistory, renameFile,
  reorderPage, restoreTrashItem, trashFile, trashFolder, trashPage, undoHistory,
} from "../app/workspace-model";

describe("workspace model", () => {
  it("preserves stable identities while moving notes between folders", () => {
    const withFolder = createFolder(starterWorkspace, "Projects");
    const folder = withFolder.folders.find((item) => item.name === "Projects")!;
    const moved = moveNote(withFolder, "systems-note", folder.id);
    expect(moved.notes.find((note) => note.id === "systems-note")?.folderId).toBe(folder.id);
    expect(moved.notes.find((note) => note.id === "systems-note")?.pages[0].id).toBe("systems-1");
  });

  it("duplicates pages with fresh object identities and reorders them", () => {
    const note = starterWorkspace.notes[0];
    const duplicated = duplicatePage(note, "systems-1");
    expect(duplicated.page).toBeDefined();
    expect(duplicated.page?.id).not.toBe("systems-1");
    expect(duplicated.page?.blocks[0].id).not.toBe(note.pages[0].blocks[0].id);
    const reordered = reorderPage(duplicated.note, duplicated.page!.id, 0);
    expect(reordered.pages[0].id).toBe(duplicated.page!.id);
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
    const migrated = migrateLegacyWorkspace({ notes: [{ id: "n1", title: "Legacy", folder: "Inbox", pages: [{ id: "p1", title: "Page", blocks: [{ id: "b1", content: "Hello\nworld" }] }] }], links: [] });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.notes[0].pages[0].blocks[0].html).toContain("Hello");
    expect(migrated.folders.some((folder) => folder.name === "Inbox")).toBe(true);
  });
});
