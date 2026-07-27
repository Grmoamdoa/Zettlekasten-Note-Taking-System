import { describe, expect, it } from "vitest";
import { starterWorkspace } from "../app/starter-workspace";
import {
  appendProjectTrace,
  repairProjectTrace,
  routeFromSavedPath,
  seedTraceFromOrigin,
  stationForFile,
  stationForFolder,
  stationForNote,
  traceNavigationForFile,
  TraceNavigation,
  updateCurrentTraceStation,
} from "../app/navigation-trace-model";
import { moveNote, renameFolder, renameNote } from "../app/workspace-model";

const noteNavigation = (noteId: string, pageId: string, mode: TraceNavigation["mode"], action: TraceNavigation["action"]): TraceNavigation => {
  const note = starterWorkspace.notes.find((candidate) => candidate.id === noteId)!;
  const page = note.pages.find((candidate) => candidate.id === pageId)!;
  return {
    canonicalId: `note:${note.id}`,
    kind: "note",
    label: note.title,
    pageId: page.id,
    pageLabel: page.title,
    pageOrdinal: note.pages.findIndex((candidate) => candidate.id === page.id) + 1,
    location: [],
    mode,
    action,
  };
};

describe("active project navigation trace", () => {
  it("keeps followed context, truncates only its forward branch, and updates same-note pages in place", () => {
    const workspace = structuredClone(starterWorkspace);
    const systems = workspace.notes.find((note) => note.id === "systems-note")!;
    const source = workspace.notes.find((note) => note.id === "source-note")!;
    const capture = workspace.notes.find((note) => note.id === "capture-note")!;
    let trace = appendProjectTrace(undefined, noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open"), workspace.id);
    trace = appendProjectTrace(trace, noteNavigation(source.id, source.pages[0].id, "filesystem", "opened-from-folder"), workspace.id);
    trace = appendProjectTrace(trace, noteNavigation(capture.id, capture.pages[0].id, "saved-link", "followed-link"), workspace.id);

    expect(trace.stations.map((station) => station.canonicalId)).toEqual(["note:systems-note", "note:source-note", "note:capture-note"]);
    expect(trace.transitions.map((transition) => transition.mode)).toEqual(["filesystem", "saved-link"]);

    const authoredSource = { ...noteNavigation(source.id, source.pages[0].id, "saved-link", "followed-link"), viaLinkIds: ["stable-authored-link"], labelForTransition: "Stable authored edge" };
    const firstReconstruction = appendProjectTrace(appendProjectTrace(undefined, noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open"), workspace.id), authoredSource, workspace.id);
    const secondReconstruction = appendProjectTrace(appendProjectTrace(undefined, noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open"), workspace.id), authoredSource, workspace.id);
    const alternateLinkReconstruction = appendProjectTrace(appendProjectTrace(undefined, noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open"), workspace.id), { ...authoredSource, viaLinkIds: ["different-authored-link"] }, workspace.id);
    expect(firstReconstruction.transitions[0].id).toBe(secondReconstruction.transitions[0].id);
    expect(alternateLinkReconstruction.transitions[0].id).not.toBe(firstReconstruction.transitions[0].id);

    trace = { ...trace, cursor: 1, stations: trace.stations.map((station, index) => ({ ...station, current: index === 1 })) };
    trace = appendProjectTrace(trace, noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open"), workspace.id);
    expect(trace.stations.map((station) => station.canonicalId)).toEqual(["note:systems-note", "note:source-note", "note:systems-note"]);
    expect(trace.transitions).toHaveLength(2);
    expect(trace.cursor).toBe(2);

    const secondPage = systems.pages[1];
    trace = updateCurrentTraceStation(trace, noteNavigation(systems.id, secondPage.id, "filesystem", "direct-open"), workspace.id);
    expect(trace.stations).toHaveLength(3);
    expect(trace.stations.at(-1)).toMatchObject({ canonicalId: "note:systems-note", pageId: secondPage.id, pageOrdinal: 2, current: true });
  });

  it("resets a trace when the project changes and seeds direct entry from durable origin", () => {
    const workspace = structuredClone(starterWorkspace);
    const target = workspace.notes.find((note) => note.id === "source-note")!;
    const targetPage = target.pages[0];
    const seeded = seedTraceFromOrigin(workspace, workspace.id, target, targetPage);

    expect(seeded.projectId).toBe(workspace.id);
    expect(seeded.seed).toBe("origin");
    expect(seeded.cursor).toBe(seeded.stations.length - 1);
    expect(seeded.stations.at(-1)).toMatchObject({ canonicalId: "note:source-note", pageId: targetPage.id, pageOrdinal: 1, current: true });
    expect(seeded.transitions.every((transition) => transition.mode === "saved-link")).toBe(true);

    const otherProject = appendProjectTrace(seeded, noteNavigation("capture-note", "capture-1", "filesystem", "direct-open"), "other-project");
    expect(otherProject.projectId).toBe("other-project");
    expect(otherProject.stations).toHaveLength(1);
    expect(otherProject.stations[0].canonicalId).toBe("note:capture-note");
  });

  it("retains the source-page ordinal for earlier stops and the open-page ordinal for the current stop", () => {
    const workspace = structuredClone(starterWorkspace);
    const source = workspace.notes.find((note) => note.id === "source-note")!;
    const durable = seedTraceFromOrigin(workspace, workspace.id, source, source.pages[1]);
    expect(durable.stations.map((station) => station.pageOrdinal)).toEqual([1, 1, 2]);

    const systems = workspace.notes.find((note) => note.id === "systems-note")!;
    let contextual = appendProjectTrace(undefined, noteNavigation(systems.id, systems.pages[1].id, "filesystem", "direct-open"), workspace.id);
    contextual = appendProjectTrace(contextual, noteNavigation(source.id, source.pages[0].id, "saved-link", "followed-link"), workspace.id);
    expect(contextual.stations.map((station) => station.pageOrdinal)).toEqual([2, 1]);
  });

  it("keeps an origin unavailable when its link is repaired to a different target note", () => {
    const workspace = structuredClone(starterWorkspace);
    const target = workspace.notes.find((note) => note.id === "source-note")!;
    const origin = workspace.links.find((link) => link.id === target.originLinkId)!;
    origin.target = { kind: "page", id: "systems-1", noteId: "systems-note", pageId: "systems-1" };

    const trace = seedTraceFromOrigin(workspace, workspace.id, target, target.pages[0]);

    expect(trace.originUnavailable).toBe(true);
    expect(trace.stations.map((station) => station.canonicalId)).toEqual(["note:source-note"]);
  });

  it("keeps folder and file stations first-class with stable canonical IDs", () => {
    const workspace = structuredClone(starterWorkspace);
    const folder = workspace.folders.find((item) => item.name === "Research")!;
    const file = { id: "source-pdf", folderId: folder.id, assetId: "asset-source-pdf", name: "source.pdf", mime: "application/pdf", size: 1024, updatedAt: "2026-07-16T00:00:00.000Z" };
    const folderStation = stationForFolder(workspace, folder, true);
    const fileStation = stationForFile(workspace, file, true);
    expect(folderStation).toMatchObject({ canonicalId: `folder:${folder.id}`, occurrenceId: `folder:${folder.id}`, kind: "folder" });
    expect(fileStation).toMatchObject({ canonicalId: `file:${file.id}`, occurrenceId: `file:${file.id}`, kind: "file" });
    expect(stationForNote(workspace, workspace.notes[0], workspace.notes[0].pages[0]).canonicalId).toBe(`note:${workspace.notes[0].id}`);

    const directFile = appendProjectTrace(undefined, traceNavigationForFile(workspace, file), workspace.id);
    expect(directFile.stations).toMatchObject([{ canonicalId: "file:source-pdf", kind: "file", current: true }]);
    expect(directFile.transitions).toHaveLength(0);
  });

  it("preserves authored saved-link identity and derives rails from station kinds", () => {
    const workspace = structuredClone(starterWorkspace);
    const systems = workspace.notes.find((note) => note.id === "systems-note")!;
    const folder = workspace.folders.find((item) => item.id === "folder-sources")!;
    const file = { id: "source-file", folderId: folder.id, assetId: "asset-source-file", name: "Session handout.pdf", mime: "application/pdf", size: 10, updatedAt: "2026-07-16T00:00:00.000Z" };
    const note = noteNavigation(systems.id, systems.pages[0].id, "filesystem", "direct-open");
    let trace = appendProjectTrace(undefined, note, workspace.id);
    trace = appendProjectTrace(trace, { canonicalId: `folder:${folder.id}`, kind: "folder", label: folder.name, pageLabel: "Folder", location: [folder], mode: "saved-link", action: "followed-link", labelForTransition: "Research source", viaLinkIds: ["link-folder-authored"], sourceKind: "note", targetKind: "folder" }, workspace.id);
    expect(trace.transitions.at(-1)).toMatchObject({ viaLinkIds: ["link-folder-authored"], label: "Research source", railFrom: "saved", railTo: "location" });
    trace = appendProjectTrace(trace, { canonicalId: `file:${file.id}`, kind: "file", label: file.name, pageLabel: "PDF", location: [folder], mode: "saved-link", action: "followed-link", labelForTransition: "Session handout", viaLinkIds: ["link-file-authored"], sourceKind: "folder", targetKind: "file" }, workspace.id);
    expect(trace.transitions.at(-1)).toMatchObject({ viaLinkIds: ["link-file-authored"], label: "Session handout", railFrom: "location", railTo: "saved" });
    const file2 = { ...file, id: "source-file-2", name: "folder-open.txt" };
    trace = appendProjectTrace(trace, { canonicalId: `file:${file2.id}`, kind: "file", label: file2.name, pageLabel: "File", location: [folder], mode: "filesystem", action: "opened-from-folder", labelForTransition: "Opened in folder", sourceKind: "folder", targetKind: "file" }, workspace.id);
    expect(trace.transitions.at(-1)).toMatchObject({ railFrom: "saved", railTo: "location" });
    let folderRootTrace = appendProjectTrace(undefined, { canonicalId: `folder:${folder.id}`, kind: "folder", label: folder.name, pageLabel: "Folder", location: [folder], mode: "filesystem", action: "opened-from-folder" }, workspace.id);
    folderRootTrace = appendProjectTrace(folderRootTrace, { canonicalId: `file:${file2.id}`, kind: "file", label: file2.name, pageLabel: "File", location: [folder], mode: "filesystem", action: "opened-from-folder", labelForTransition: "Opened in folder", sourceKind: "folder", targetKind: "file" }, workspace.id);
    expect(folderRootTrace.transitions.at(-1)).toMatchObject({ railFrom: "location", railTo: "location" });
    let savedFileTrace = appendProjectTrace(undefined, note, workspace.id);
    savedFileTrace = appendProjectTrace(savedFileTrace, { canonicalId: `file:${file.id}`, kind: "file", label: file.name, pageLabel: "PDF", location: [folder], mode: "saved-link", action: "followed-link", labelForTransition: "Session handout", viaLinkIds: ["link-file-authored"], sourceKind: "note", targetKind: "file" }, workspace.id);
    expect(savedFileTrace.transitions.at(-1)).toMatchObject({ railFrom: "saved", railTo: "saved" });
    savedFileTrace = appendProjectTrace(savedFileTrace, { ...noteNavigation("source-note", "source-1", "saved-link", "followed-link"), labelForTransition: "Back to notes", viaLinkIds: ["link-note-authored"], sourceKind: "file", targetKind: "page" }, workspace.id);
    expect(savedFileTrace.transitions.at(-1)).toMatchObject({ viaLinkIds: ["link-note-authored"], label: "Back to notes", railFrom: "saved", railTo: "saved" });
  });

  it("maps a filesystem-opened final note to the saved rail without changing transition modes", () => {
    const workspace = structuredClone(starterWorkspace);
    const folder = workspace.folders.find((item) => item.id === "folder-sources")!;
    const source = workspace.notes.find((note) => note.id === "source-note")!;
    const finalNote = { ...structuredClone(source), id: "cragmaw-note", title: "Cragmaw tribe", folderId: folder.id, pages: [{ ...structuredClone(source.pages[0]), id: "cragmaw-page", title: "Page 1" }] };
    workspace.notes.push(finalNote);
    const savedNote = (noteId: string, pageId: string): TraceNavigation => ({ ...noteNavigation(noteId, pageId, "saved-link", "followed-link"), location: [folder] });
    let trace = appendProjectTrace(undefined, savedNote("systems-note", "systems-1"), workspace.id);
    trace = appendProjectTrace(trace, savedNote("capture-note", "capture-1"), workspace.id);
    trace = appendProjectTrace(trace, savedNote("source-note", "source-1"), workspace.id);
    trace = appendProjectTrace(trace, { canonicalId: `folder:${folder.id}`, kind: "folder", label: folder.name, pageLabel: "Folder", location: [folder], mode: "saved-link", action: "followed-link", labelForTransition: "days", viaLinkIds: ["days-folder"], sourceKind: "note", targetKind: "folder" }, workspace.id);
    trace = appendProjectTrace(trace, { canonicalId: "note:cragmaw-note", kind: "note", label: finalNote.title, pageId: "cragmaw-page", pageLabel: "Page 1", location: [folder], mode: "filesystem", action: "opened-from-folder", labelForTransition: "Opened in folder", sourceKind: "folder", targetKind: "page" }, workspace.id);

    expect(trace.transitions.map((transition) => transition.mode)).toEqual(["saved-link", "saved-link", "saved-link", "filesystem"]);
    expect(trace.transitions.map((transition) => `${transition.railFrom}->${transition.railTo}`)).toEqual(["saved->saved", "saved->saved", "saved->location", "location->saved"]);
    expect(trace.stations).toHaveLength(5);
    expect(trace.stations.at(-1)).toMatchObject({ canonicalId: "note:cragmaw-note", kind: "note", current: true });
  });

  it("repairs active station labels and locations after workspace mutations", () => {
    const workspace = structuredClone(starterWorkspace);
    const note = workspace.notes.find((candidate) => candidate.id === "systems-note")!;
    const folder = workspace.folders.find((candidate) => candidate.id === "folder-knowledge")!;
    const trace = appendProjectTrace(undefined, { ...noteNavigation(note.id, note.pages[0].id, "filesystem", "direct-open"), location: [folder] }, workspace.id);
    const renamed = renameNote(renameFolder(workspace, folder.id, "Renamed knowledge"), note.id, "Renamed systems");
    const repaired = repairProjectTrace(renamed, trace);
    expect(repaired.stations[0]).toMatchObject({ label: "Renamed systems" });
    expect(repaired.stations[0].location.at(-1)?.name).toBe("Renamed knowledge");
    const moved = moveNote(renamed, note.id, "folder-research");
    expect(repairProjectTrace(moved, repaired).stations[0].location.at(-1)?.id).toBe("folder-research");
    const deleted = { ...moved, notes: moved.notes.filter((candidate) => candidate.id !== note.id) };
    expect(repairProjectTrace(deleted, repaired).stations[0]).toMatchObject({ unavailable: true });
  });

  it("marks only the final cycle-qualified endpoint current", () => {
    const workspace = structuredClone(starterWorkspace);
    const target = workspace.notes.find((note) => note.id === "source-note")!;
    const cycle = { ...workspace.links[0], id: "cycle-link", source: { kind: "page" as const, id: "source-1", noteId: "source-note", pageId: "source-1" }, target: { kind: "page" as const, id: "systems-1", noteId: "systems-note", pageId: "systems-1" }, label: "Cycle back" };
    const paths = { ...workspace, links: [...workspace.links, cycle] };
    const path = { id: "cycle-preview", rootNoteId: "systems-note", targetMatch: "note-generic" as const, cycleCut: true, repeatedNoteIds: ["systems-note"], steps: [{ noteId: "systems-note", pageId: "systems-1", occurrence: 1, repeated: false }, { noteId: target.id, pageId: target.pages[0].id, occurrence: 1, repeated: false }, { noteId: "systems-note", pageId: "systems-1", occurrence: 2, repeated: true }] };
    const route = routeFromSavedPath(paths, path, "systems-note", "missing-page");
    expect(route.stations.filter((station) => station.current)).toHaveLength(1);
    expect(route.stations.at(-1)?.current).toBe(true);
  });
});
