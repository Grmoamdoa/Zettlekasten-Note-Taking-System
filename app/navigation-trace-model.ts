import {
  folderPath,
  linkedNotePathsFor,
  LinkedNotePath,
  LinkedNotePathsResult,
  LinkedNotePathStep,
  Note,
  Page,
  WorkspaceDocument,
  WorkspaceFile,
  FolderRecord,
} from "./workspace-model";

export type TraceStationKind = "note" | "folder" | "file";
export type TraceMode = "saved-link" | "filesystem";
export type TraceAction = "followed-link" | "opened-from-folder" | "direct-open" | "seeded";
export type TraceRail = "location" | "saved";

export type TraceStation = {
  occurrenceId: string;
  canonicalId: string;
  kind: TraceStationKind;
  label: string;
  pageId?: string;
  pageLabel?: string;
  location: FolderRecord[];
  current?: boolean;
  unavailable?: boolean;
  cycleRevisit?: boolean;
  viaLinkIds?: string[];
  viaSourceKind?: string;
  viaTargetKind?: string;
};

export type TraceTransition = {
  id: string;
  fromOccurrenceId: string;
  toOccurrenceId: string;
  mode: TraceMode;
  action: TraceAction;
  label?: string;
  viaLinkIds?: string[];
  sourceKind?: string;
  targetKind?: string;
  railFrom: TraceRail;
  railTo: TraceRail;
};

export type ActiveProjectTrace = {
  projectId: string;
  cursor: number;
  seed: "saved-route" | "followed-link" | "direct-entry";
  stations: TraceStation[];
  transitions: TraceTransition[];
};

export type TraceNavigation = {
  canonicalId: string;
  kind: TraceStationKind;
  label: string;
  pageId?: string;
  pageLabel?: string;
  location: FolderRecord[];
  mode: TraceMode;
  action: TraceAction;
  labelForTransition?: string;
  viaLinkIds?: string[];
  sourceKind?: string;
  targetKind?: string;
  railFrom?: TraceRail;
  railTo?: TraceRail;
};

const canonical = (kind: TraceStationKind, id: string) => `${kind}:${id}`;

export const stationForNote = (workspace: WorkspaceDocument, note: Note, page: Page, current = false): TraceStation => ({
  occurrenceId: canonical("note", note.id),
  canonicalId: canonical("note", note.id),
  kind: "note",
  label: note.title,
  pageId: page.id,
  pageLabel: page.title,
  location: folderPath(workspace, note.folderId),
  current,
});

export const stationForFolder = (workspace: WorkspaceDocument, folder: FolderRecord, current = false): TraceStation => ({
  occurrenceId: canonical("folder", folder.id),
  canonicalId: canonical("folder", folder.id),
  kind: "folder",
  label: folder.name,
  pageLabel: "Folder",
  location: folderPath(workspace, folder.id),
  current,
});

export const stationForFile = (workspace: WorkspaceDocument, file: WorkspaceFile, current = false): TraceStation => ({
  occurrenceId: canonical("file", file.id),
  canonicalId: canonical("file", file.id),
  kind: "file",
  label: file.name,
  pageLabel: file.mime === "application/pdf" ? "PDF" : "File",
  location: folderPath(workspace, file.folderId),
  current,
});

export const traceNavigationForFile = (workspace: WorkspaceDocument, file: WorkspaceFile): TraceNavigation => ({
  canonicalId: canonical("file", file.id),
  kind: "file",
  label: file.name,
  pageLabel: file.mime === "application/pdf" ? "PDF" : "File",
  location: folderPath(workspace, file.folderId),
  mode: "filesystem",
  action: "opened-from-folder",
  labelForTransition: "Opened in folder",
  sourceKind: "folder",
  targetKind: "file",
});

const transitionId = (from: TraceStation, to: TraceStation, navigation: TraceNavigation) => [
  "trace-transition",
  from.occurrenceId,
  to.occurrenceId,
  navigation.mode,
  navigation.action,
  ...(navigation.viaLinkIds ?? []),
].map((part) => encodeURIComponent(part)).join(":");

const rootRail = (station: TraceStation): TraceRail => station.kind === "note" ? "saved" : "location";
const targetRail = (navigation: TraceNavigation): TraceRail => navigation.railTo ?? (
  navigation.kind === "note" || (navigation.mode === "saved-link" && navigation.kind !== "folder")
    ? "saved"
    : "location"
);

const transitionFrom = (from: TraceStation, to: TraceStation, navigation: TraceNavigation, railFrom: TraceRail): TraceTransition => ({
  id: transitionId(from, to, navigation),
  fromOccurrenceId: from.occurrenceId,
  toOccurrenceId: to.occurrenceId,
  mode: navigation.mode,
  action: navigation.action,
  label: navigation.labelForTransition,
  viaLinkIds: navigation.viaLinkIds,
  sourceKind: navigation.sourceKind,
  targetKind: navigation.targetKind,
  railFrom,
  railTo: targetRail(navigation),
});

const applyCurrent = (stations: TraceStation[], cursor: number) => stations.map((station, index) => ({ ...station, current: index === cursor }));

export function appendProjectTrace(trace: ActiveProjectTrace | undefined, navigation: TraceNavigation, projectId: string): ActiveProjectTrace {
  const destination: TraceStation = {
    occurrenceId: navigation.canonicalId,
    canonicalId: navigation.canonicalId,
    kind: navigation.kind,
    label: navigation.label,
    pageId: navigation.pageId,
    pageLabel: navigation.pageLabel,
    location: navigation.location,
    current: true,
    viaLinkIds: navigation.viaLinkIds,
    viaSourceKind: navigation.sourceKind,
    viaTargetKind: navigation.targetKind,
  };
  if (!trace || trace.projectId !== projectId || trace.stations.length === 0) {
    return { projectId, cursor: 0, seed: navigation.mode === "saved-link" ? "followed-link" : "direct-entry", stations: [destination], transitions: [] };
  }
  const prefix = trace.stations.slice(0, trace.cursor + 1);
  const existingIndex = prefix.findIndex((station) => station.canonicalId === destination.canonicalId);
  if (existingIndex >= 0) {
    const updated = prefix.slice(0, existingIndex + 1).map((station, index) => index === existingIndex ? { ...station, ...destination, current: true } : station);
    return { ...trace, cursor: existingIndex, stations: applyCurrent(updated, existingIndex), transitions: trace.transitions.slice(0, existingIndex) };
  }
  const from = prefix.at(-1)!;
  const transitions = trace.transitions.slice(0, prefix.length - 1);
  const nextStations = [...prefix, destination];
  const railFrom = navigation.railFrom ?? transitions.at(-1)?.railTo ?? rootRail(from);
  return { ...trace, cursor: nextStations.length - 1, seed: navigation.mode === "saved-link" ? "followed-link" : trace.seed, stations: applyCurrent(nextStations, nextStations.length - 1), transitions: [...transitions, transitionFrom(from, destination, navigation, railFrom)] };
}

export function seedTraceFromSavedPath(workspace: WorkspaceDocument, projectId: string, targetNote: Note, targetPage: Page): ActiveProjectTrace {
  const paths = linkedNotePathsFor(workspace, targetNote.id, targetPage.id);
  const steps = paths.primary.steps;
  if (steps.length <= 1) return { projectId, cursor: 0, seed: "direct-entry", stations: [stationForNote(workspace, targetNote, targetPage, true)], transitions: [] };
  const stations = steps.map((step, index) => {
    const note = workspace.notes.find((candidate) => candidate.id === step.noteId);
    const page = note?.pages.find((candidate) => candidate.id === step.pageId) ?? note?.pages[0];
    if (!note || !page) return { occurrenceId: canonical("note", step.noteId), canonicalId: canonical("note", step.noteId), kind: "note" as const, label: "Unavailable item", pageId: step.pageId, pageLabel: "Page unavailable", location: [], unavailable: true, current: index === steps.length - 1 };
    return { ...stationForNote(workspace, note, page), current: index === steps.length - 1, viaLinkIds: step.viaLinkIds, viaSourceKind: step.viaSourceKind, viaTargetKind: step.viaTargetKind, cycleRevisit: step.repeated };
  });
  const transitions = stations.slice(1).map((station, index) => {
    const step = steps[index + 1];
    const link = step.viaLinkId ? workspace.links.find((candidate) => candidate.id === step.viaLinkId) : undefined;
    return { id: ["trace-seed", stations[index].occurrenceId, station.occurrenceId, ...(step.viaLinkIds ?? [])].map((part) => encodeURIComponent(part)).join(":"), fromOccurrenceId: stations[index].occurrenceId, toOccurrenceId: station.occurrenceId, mode: "saved-link" as const, action: "seeded" as const, label: link?.label ? `via “${link.label}”` : "Saved connection", viaLinkIds: step.viaLinkIds, sourceKind: step.viaSourceKind, targetKind: step.viaTargetKind, railFrom: "saved" as const, railTo: "saved" as const };
  });
  return { projectId, cursor: stations.length - 1, seed: "saved-route", stations, transitions };
}

export function routeFromSavedPath(workspace: WorkspaceDocument, path: LinkedNotePath, targetNoteId: string, targetPageId?: string): { stations: TraceStation[]; transitions: TraceTransition[] } {
  // The endpoint is occurrence-qualified by the saved path itself. Keep the
  // entry-page arguments for callers that already have them, but do not let an
  // exact-page mismatch create a second or missing current station.
  void targetNoteId;
  void targetPageId;
  const stations = path.steps.map((step: LinkedNotePathStep, index) => {
    const note = workspace.notes.find((candidate) => candidate.id === step.noteId);
    const page = note?.pages.find((candidate) => candidate.id === step.pageId) ?? note?.pages[0];
    const isTarget = index === path.steps.length - 1;
    if (!note || !page) return { occurrenceId: `${canonical("note", step.noteId)}:${step.occurrence}`, canonicalId: canonical("note", step.noteId), kind: "note" as const, label: "Unavailable item", pageId: step.pageId, pageLabel: "Page unavailable", location: [], unavailable: true, current: isTarget, cycleRevisit: step.repeated };
    return { ...stationForNote(workspace, note, page, isTarget), occurrenceId: `${canonical("note", note.id)}:${step.occurrence}`, cycleRevisit: step.repeated, viaLinkIds: step.viaLinkIds, viaSourceKind: step.viaSourceKind, viaTargetKind: step.viaTargetKind };
  });
  const transitions = stations.slice(1).map((station, index) => {
    const step = path.steps[index + 1];
    const link = step.viaLinkId ? workspace.links.find((candidate) => candidate.id === step.viaLinkId) : undefined;
    return { id: ["saved-route", path.id, stations[index].occurrenceId, station.occurrenceId, ...(step.viaLinkIds ?? [])].map((part) => encodeURIComponent(part)).join(":"), fromOccurrenceId: stations[index].occurrenceId, toOccurrenceId: station.occurrenceId, mode: "saved-link" as const, action: "followed-link" as const, label: link?.label ? `via “${link.label}”` : "Saved connection", viaLinkIds: step.viaLinkIds, sourceKind: step.viaSourceKind, targetKind: step.viaTargetKind, railFrom: "saved" as const, railTo: "saved" as const };
  });
  return { stations, transitions };
}

/** Refresh trace snapshots after authored items are renamed, moved, or removed. */
export function repairProjectTrace(workspace: WorkspaceDocument, trace: ActiveProjectTrace): ActiveProjectTrace {
  const stations = trace.stations.map((station) => {
    const id = station.canonicalId.replace(/^(note|folder|file):/, "");
    if (station.kind === "note") {
      const note = workspace.notes.find((candidate) => candidate.id === id);
      const page = note?.pages.find((candidate) => candidate.id === station.pageId);
      if (!note || !page) return { ...station, label: note?.title ?? station.label, location: note ? folderPath(workspace, note.folderId) : [], unavailable: true };
      return { ...stationForNote(workspace, note, page), occurrenceId: station.occurrenceId, canonicalId: station.canonicalId, current: station.current, cycleRevisit: station.cycleRevisit, viaLinkIds: station.viaLinkIds, viaSourceKind: station.viaSourceKind, viaTargetKind: station.viaTargetKind };
    }
    if (station.kind === "folder") {
      const folder = workspace.folders.find((candidate) => candidate.id === id);
      return folder
        ? { ...stationForFolder(workspace, folder), occurrenceId: station.occurrenceId, canonicalId: station.canonicalId, current: station.current, cycleRevisit: station.cycleRevisit, viaLinkIds: station.viaLinkIds, viaSourceKind: station.viaSourceKind, viaTargetKind: station.viaTargetKind }
        : { ...station, location: [], unavailable: true };
    }
    const file = workspace.files.find((candidate) => candidate.id === id);
    return file
      ? { ...stationForFile(workspace, file), occurrenceId: station.occurrenceId, canonicalId: station.canonicalId, current: station.current, cycleRevisit: station.cycleRevisit, viaLinkIds: station.viaLinkIds, viaSourceKind: station.viaSourceKind, viaTargetKind: station.viaTargetKind }
      : { ...station, location: [], unavailable: true };
  });
  const cursor = Math.max(0, Math.min(trace.cursor, Math.max(0, stations.length - 1)));
  return { ...trace, cursor, stations: applyCurrent(stations, cursor) };
}

export const savedPathsFor = (workspace: WorkspaceDocument, noteId: string, pageId: string): LinkedNotePathsResult => linkedNotePathsFor(workspace, noteId, pageId);
