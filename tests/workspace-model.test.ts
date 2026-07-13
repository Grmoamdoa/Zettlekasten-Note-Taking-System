import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import {
  backlinksFor, commitHistory, createEmptyNote, createFolder, createHistory, duplicatePage,
  migrateLegacyWorkspace, moveNote, redoHistory, reorderPage, restoreTrashItem, trashPage,
  undoHistory,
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

  it("migrates legacy notes and plain text into schema version 2", () => {
    const migrated = migrateLegacyWorkspace({ notes: [{ id: "n1", title: "Legacy", folder: "Inbox", pages: [{ id: "p1", title: "Page", blocks: [{ id: "b1", content: "Hello\nworld" }] }] }], links: [] });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.notes[0].pages[0].blocks[0].html).toContain("Hello");
    expect(migrated.folders.some((folder) => folder.name === "Inbox")).toBe(true);
  });
});
