import type { WorkspaceDocument } from "./workspace-model";

export const WORKSPACE_LOCATION_STORAGE_KEY = "lattice:last-workspace-location";

export type PersistedWorkspaceLocation =
  | { kind: "dashboard" }
  | { kind: "references" }
  | { kind: "directory"; folderId: string | null; scope: "all" | "folders" | "notes" | "files" | "recent" | "trash"; view: "icons" | "list"; sort: "name" | "updated" }
  | { kind: "note"; noteId: string; pageId: string; rightOpen: boolean; inspectorTab: "references" | "properties" };

type StoredWorkspaceLocation = {
  version: 1;
  workspaceId: string;
  location: PersistedWorkspaceLocation;
};

const explorerScopes = new Set(["all", "folders", "notes", "files", "recent", "trash"]);

const storageForLocation = (storage?: Storage | null) => storage ?? (typeof window === "undefined" ? null : window.localStorage);

export function readWorkspaceLocation(workspace: WorkspaceDocument, storage?: Storage | null): PersistedWorkspaceLocation | undefined {
  try {
    const raw = storageForLocation(storage)?.getItem(WORKSPACE_LOCATION_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<StoredWorkspaceLocation>;
    if (parsed.version !== 1 || parsed.workspaceId !== workspace.id || !parsed.location || typeof parsed.location !== "object") return undefined;
    const location = parsed.location as Partial<PersistedWorkspaceLocation> & Record<string, unknown>;
    if (location.kind === "dashboard" || location.kind === "references") return { kind: location.kind };
    if (location.kind === "directory") {
      const folderId = location.folderId === null || typeof location.folderId === "string" ? location.folderId : null;
      if (folderId && !workspace.folders.some((folder) => folder.id === folderId)) return undefined;
      const scope = typeof location.scope === "string" && explorerScopes.has(location.scope)
        ? location.scope as Extract<PersistedWorkspaceLocation, { kind: "directory" }>["scope"]
        : "all";
      return {
        kind: "directory",
        folderId,
        scope,
        view: location.view === "list" ? "list" : "icons",
        sort: location.sort === "updated" ? "updated" : "name",
      };
    }
    if (location.kind === "note" && typeof location.noteId === "string" && typeof location.pageId === "string") {
      const note = workspace.notes.find((candidate) => candidate.id === location.noteId);
      if (!note?.pages.some((page) => page.id === location.pageId)) return undefined;
      return {
        kind: "note",
        noteId: location.noteId,
        pageId: location.pageId,
        rightOpen: location.rightOpen === true,
        inspectorTab: location.inspectorTab === "properties" ? "properties" : "references",
      };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function writeWorkspaceLocation(workspaceId: string, location: PersistedWorkspaceLocation, storage?: Storage | null) {
  try {
    storageForLocation(storage)?.setItem(WORKSPACE_LOCATION_STORAGE_KEY, JSON.stringify({ version: 1, workspaceId, location } satisfies StoredWorkspaceLocation));
  } catch {
    // A blocked or full localStorage should not prevent workspace navigation.
  }
}
