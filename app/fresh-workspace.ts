import { createEmptyNote, createId, WORKSPACE_SCHEMA_VERSION, type WorkspaceDocument } from "./workspace-model";

/** Creates the smallest complete workspace the application can safely open. */
export function createFreshWorkspace(): WorkspaceDocument {
  const newNotesFolderId = createId("folder");
  const importedMaterialFolderId = createId("folder");
  const initialNote = createEmptyNote(newNotesFolderId, "Untitled note");

  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    id: createId("workspace"),
    title: "My workspace",
    updatedAt: new Date().toISOString(),
    templateLayouts: [],
    folders: [
      { id: newNotesFolderId, name: "New Notes", parentId: null, order: 0, systemRole: "new-notes" },
      { id: importedMaterialFolderId, name: "Imported Material", parentId: null, order: 1, systemRole: "imported-material" },
    ],
    notes: [initialNote],
    files: [],
    notebookTemplates: [],
    links: [],
    trash: [],
  };
}
