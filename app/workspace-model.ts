export const WORKSPACE_SCHEMA_VERSION = 2;

export type ViewMode = "notebook" | "canvas";
export type PageTemplate = "plain" | "ruled" | "grid" | "dots";
export type ObjectKind = "workspace" | "folder" | "file" | "note" | "page" | "text" | "shape" | "stroke" | "image" | "pdf" | "region";

export type ObjectRef = {
  kind: ObjectKind;
  id: string;
  noteId?: string;
  pageId?: string;
};

export type Transform = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type TextBlock = Transform & {
  id: string;
  type: "text" | "shape";
  html: string;
  kind: "title" | "body" | "callout" | "shape";
};

export type Stroke = {
  id: string;
  color: string;
  size: number;
  points: { x: number; y: number }[];
  rotation: number;
};

export type LinkRegion = Transform & {
  id: string;
  linkId: string;
  label: string;
  /** Absolute page-space points for freeform lasso regions. Legacy regions omit this. */
  points?: { x: number; y: number }[];
};

export type Attachment = Transform & {
  id: string;
  assetId: string;
  name: string;
  mime: string;
  size: number;
  pageNumber?: number;
  pageCount?: number;
};

export type Page = {
  id: string;
  title: string;
  template: PageTemplate;
  blocks: TextBlock[];
  strokes: Stroke[];
  regions: LinkRegion[];
  attachments: Attachment[];
  backgroundAssetId?: string;
};

export type CanvasViewport = { panX: number; panY: number; zoom: number };

export type Note = {
  id: string;
  title: string;
  folderId: string;
  pages: Page[];
  mode: ViewMode;
  font: string;
  lineHeight: number;
  updatedAt: string;
  canvas: CanvasViewport;
};

export type WorkspaceFile = {
  id: string;
  folderId: string;
  assetId: string;
  name: string;
  mime: string;
  size: number;
  updatedAt: string;
  noteId?: string;
  pageId?: string;
  attachmentId?: string;
};

export type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
};

export type LinkRecord = {
  id: string;
  source: ObjectRef;
  target: ObjectRef;
  label: string;
  context: string;
  createdAt: string;
  broken?: boolean;
};

export type TrashItem = {
  id: string;
  kind: "folder" | "file" | "note" | "page" | "object";
  parentId?: string;
  index?: number;
  data: unknown;
  deletedAt: string;
};

export type FolderTrashPayload = {
  folders: FolderRecord[];
  notes: Note[];
  files: WorkspaceFile[];
};

export type WorkspaceDocument = {
  schemaVersion: typeof WORKSPACE_SCHEMA_VERSION;
  id: string;
  title: string;
  folders: FolderRecord[];
  notes: Note[];
  /** First-class external files shown in the workspace folder tree. */
  files: WorkspaceFile[];
  links: LinkRecord[];
  trash: TrashItem[];
  updatedAt: string;
};

export type HistoryState<T> = { past: T[]; present: T; future: T[] };

const now = () => new Date().toISOString();

export const createId = (prefix: string) => {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`;
};

const escapeHtml = (text: string) => text
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;");

export const textToHtml = (text: string) => escapeHtml(text)
  .split("\n")
  .map((line) => `<div>${line || "<br>"}</div>`)
  .join("");

export const stripHtml = (html: string) => html
  .replace(/<br\s*\/?>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/\s+/g, " ")
  .trim();

export function createEmptyPage(title = "Page 1", template: PageTemplate = "plain"): Page {
  return {
    id: createId("page"), title, template, strokes: [], regions: [], attachments: [],
    blocks: [{
      id: createId("block"), type: "text", kind: "body", html: "<div>Start writing…</div>",
      x: 82, y: 92, width: 640, height: 220, rotation: 0,
    }],
  };
}

export function createEmptyNote(
  folderId: string,
  title = "Untitled note",
  mode: ViewMode = "notebook",
  template: PageTemplate = "plain",
): Note {
  const page = createEmptyPage("Page 1", template);
  page.blocks.unshift({
    id: createId("block"), type: "text", kind: "title", html: `<div>${escapeHtml(title)}</div>`,
    x: 82, y: 32, width: 640, height: 62, rotation: 0,
  });
  page.blocks[1].y = 130;
  return {
    id: createId("note"), title, folderId, pages: [page], mode, font: "Inter",
    lineHeight: 1.6, updatedAt: now(), canvas: { panX: 0, panY: 0, zoom: 0.82 },
  };
}

export function isWorkspaceDocument(value: unknown): value is WorkspaceDocument {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<WorkspaceDocument>;
  return candidate.schemaVersion === WORKSPACE_SCHEMA_VERSION
    && typeof candidate.id === "string"
    && typeof candidate.title === "string"
    && Array.isArray(candidate.folders)
    && candidate.folders.every((folder) => folder && typeof folder.id === "string" && typeof folder.name === "string")
    && Array.isArray(candidate.notes)
    && candidate.notes.every((note) => note && typeof note.id === "string" && typeof note.folderId === "string" && Array.isArray(note.pages))
    && Array.isArray(candidate.links)
    && (candidate.files === undefined || Array.isArray(candidate.files))
    && Array.isArray(candidate.trash);
}

type LegacyWorkspace = {
  notes?: Array<Record<string, unknown>>;
  links?: Array<Record<string, unknown>>;
};

export function migrateLegacyWorkspace(value: unknown): WorkspaceDocument {
  if (isWorkspaceDocument(value)) return value;
  const legacy = (value && typeof value === "object" ? value : {}) as LegacyWorkspace;
  const folders: FolderRecord[] = [];
  const folderByPath = new Map<string, string>();
  const ensureFolder = (path: string): string => {
    const parts = path.split(" / ").map((part) => part.trim()).filter(Boolean);
    let parentId: string | null = null;
    let accumulated = "";
    parts.forEach((part) => {
      accumulated = accumulated ? `${accumulated} / ${part}` : part;
      let id = folderByPath.get(accumulated);
      if (!id) {
        id = createId("folder");
        folderByPath.set(accumulated, id);
        folders.push({ id, name: part, parentId, order: folders.length });
      }
      parentId = id;
    });
    return parentId ?? ensureFolder("Inbox");
  };

  ensureFolder("Inbox");
  const notes: Note[] = (legacy.notes ?? []).map((rawNote) => {
    const pages = (Array.isArray(rawNote.pages) ? rawNote.pages : []).map((rawPage, pageIndex): Page => {
      const source = rawPage as Record<string, unknown>;
      const blocks = (Array.isArray(source.blocks) ? source.blocks : []).map((rawBlock): TextBlock => {
        const block = rawBlock as Record<string, unknown>;
        const kind = ["title", "body", "callout", "shape"].includes(String(block.kind)) ? block.kind as TextBlock["kind"] : "body";
        return {
          id: String(block.id || createId("block")), type: kind === "shape" ? "shape" : "text", kind,
          html: typeof block.html === "string" ? block.html : textToHtml(String(block.content ?? "")),
          x: Number(block.x ?? 82), y: Number(block.y ?? 92), width: Number(block.width ?? 320),
          height: Number(block.height ?? 130), rotation: Number(block.rotation ?? 0),
        };
      });
      const attachments = (Array.isArray(source.attachments) ? source.attachments : []).map((rawAttachment): Attachment => {
        const attachment = rawAttachment as Record<string, unknown>;
        const id = String(attachment.id || createId("asset"));
        return {
          id, assetId: String(attachment.assetId || id), name: String(attachment.name || "Imported material"),
          mime: String(attachment.mime || "application/octet-stream"), size: Number(attachment.size ?? 0),
          x: Number(attachment.x ?? 450), y: Number(attachment.y ?? 590), width: Number(attachment.width ?? 260),
          height: Number(attachment.height ?? 210), rotation: Number(attachment.rotation ?? 0),
          pageNumber: Number(attachment.pageNumber ?? 1), pageCount: attachment.pageCount ? Number(attachment.pageCount) : undefined,
        };
      });
      return {
        id: String(source.id || createId("page")), title: String(source.title || `Page ${pageIndex + 1}`),
        template: ["plain", "ruled", "grid", "dots"].includes(String(source.template)) ? source.template as PageTemplate : "plain",
        blocks, attachments,
        strokes: (Array.isArray(source.strokes) ? source.strokes : []).map((stroke) => ({ ...(stroke as Stroke), rotation: Number((stroke as Stroke).rotation ?? 0) })),
        regions: [],
        backgroundAssetId: typeof source.backgroundAssetId === "string" ? source.backgroundAssetId : undefined,
      };
    });
    return {
      id: String(rawNote.id || createId("note")), title: String(rawNote.title || "Untitled note"),
      folderId: ensureFolder(String(rawNote.folder || "Inbox")), pages: pages.length ? pages : [createEmptyPage()],
      mode: rawNote.mode === "canvas" ? "canvas" : "notebook", font: String(rawNote.font || "Inter"),
      lineHeight: Number(rawNote.lineHeight ?? 1.6), updatedAt: now(),
      canvas: { panX: 0, panY: 0, zoom: 0.82 },
    };
  });
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const links: LinkRecord[] = (legacy.links ?? []).flatMap((raw): LinkRecord[] => {
    const sourceNoteId = String(raw.sourceNoteId || "");
    const targetNoteId = String(raw.targetNoteId || "");
    if (!noteById.has(sourceNoteId) || !noteById.has(targetNoteId)) return [];
    return [{
      id: String(raw.id || createId("link")),
      source: { kind: "page", id: String(raw.sourcePageId || sourceNoteId), noteId: sourceNoteId, pageId: String(raw.sourcePageId || "") },
      target: { kind: raw.targetPageId ? "page" : "note", id: String(raw.targetPageId || targetNoteId), noteId: targetNoteId, pageId: raw.targetPageId ? String(raw.targetPageId) : undefined },
      label: String(raw.label || "Linked material"), context: String(raw.context || "Legacy link"), createdAt: now(),
    }];
  });
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION, id: createId("workspace"), title: "My workspace",
    folders, notes: notes.length ? notes : [createEmptyNote(ensureFolder("Inbox"))], files: [], links, trash: [], updatedAt: now(),
  };
}

/** Adds explorer records for attachments saved before first-class workspace files existed. */
export function ensureWorkspaceFiles(workspace: WorkspaceDocument): WorkspaceDocument {
  if (Array.isArray(workspace.files)) return workspace;
  const files: WorkspaceFile[] = workspace.notes.flatMap((note) => note.pages.flatMap((page) =>
    page.attachments.map((attachment) => ({
      id: createId("file"), folderId: note.folderId, assetId: attachment.assetId,
      name: attachment.name, mime: attachment.mime, size: attachment.size,
      updatedAt: note.updatedAt, noteId: note.id, pageId: page.id, attachmentId: attachment.id,
    })),
  ));
  return { ...workspace, files };
}

export function folderPath(workspace: WorkspaceDocument, folderId: string): FolderRecord[] {
  const path: FolderRecord[] = [];
  const visited = new Set<string>();
  let current = workspace.folders.find((folder) => folder.id === folderId);
  while (current && !visited.has(current.id)) {
    path.unshift(current);
    visited.add(current.id);
    current = current.parentId ? workspace.folders.find((folder) => folder.id === current!.parentId) : undefined;
  }
  return path;
}

export const getFolderName = (workspace: WorkspaceDocument, folderId: string) => folderPath(workspace, folderId).map((folder) => folder.name).join(" / ");

export function createFolder(workspace: WorkspaceDocument, name: string, parentId: string | null = null): WorkspaceDocument {
  const cleanName = name.trim();
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), folders: [...workspace.folders, { id: createId("folder"), name: cleanName, parentId, order: workspace.folders.length }] };
}

export function renameFolder(workspace: WorkspaceDocument, folderId: string, name: string): WorkspaceDocument {
  const cleanName = name.trim();
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), folders: workspace.folders.map((folder) => folder.id === folderId ? { ...folder, name: cleanName } : folder), links: workspace.links.map((link) => link.target.id === folderId ? { ...link, label: cleanName } : link) };
}

export function moveNote(workspace: WorkspaceDocument, noteId: string, folderId: string): WorkspaceDocument {
  if (!workspace.folders.some((folder) => folder.id === folderId)) return workspace;
  return { ...workspace, updatedAt: now(), notes: workspace.notes.map((note) => note.id === noteId ? { ...note, folderId, updatedAt: now() } : note) };
}

export function renameNote(workspace: WorkspaceDocument, noteId: string, name: string): WorkspaceDocument {
  const cleanName = name.trim();
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), notes: workspace.notes.map((note) => note.id === noteId ? { ...note, title: cleanName, updatedAt: now() } : note), links: workspace.links.map((link) => link.target.id === noteId || link.target.noteId === noteId && link.target.kind === "note" ? { ...link, label: cleanName } : link) };
}

export function renameFile(workspace: WorkspaceDocument, fileId: string, name: string): WorkspaceDocument {
  const cleanName = name.trim();
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), files: workspace.files.map((file) => file.id === fileId ? { ...file, name: cleanName, updatedAt: now() } : file), links: workspace.links.map((link) => link.target.id === fileId ? { ...link, label: cleanName } : link) };
}

export function moveFile(workspace: WorkspaceDocument, fileId: string, folderId: string): WorkspaceDocument {
  if (!workspace.folders.some((folder) => folder.id === folderId)) return workspace;
  return { ...workspace, updatedAt: now(), files: workspace.files.map((file) => file.id === fileId ? { ...file, folderId, updatedAt: now() } : file) };
}

export function moveFolder(workspace: WorkspaceDocument, folderId: string, parentId: string | null): WorkspaceDocument {
  const folder = workspace.folders.find((item) => item.id === folderId);
  if (!folder || parentId === folderId || (parentId && !workspace.folders.some((item) => item.id === parentId))) return workspace;
  const descendants = new Set<string>();
  const collect = (id: string) => workspace.folders.filter((item) => item.parentId === id).forEach((item) => { descendants.add(item.id); collect(item.id); });
  collect(folderId);
  if (parentId && descendants.has(parentId)) return workspace;
  return { ...workspace, updatedAt: now(), folders: workspace.folders.map((item) => item.id === folderId ? { ...item, parentId } : item) };
}

export function trashFile(workspace: WorkspaceDocument, fileId: string): WorkspaceDocument {
  const index = workspace.files.findIndex((file) => file.id === fileId);
  if (index < 0) return workspace;
  const file = workspace.files[index];
  return {
    ...workspace, updatedAt: now(), files: workspace.files.filter((item) => item.id !== fileId),
    trash: [...workspace.trash, { id: createId("trash"), kind: "file", parentId: file.folderId, index, data: file, deletedAt: now() }],
    links: workspace.links.map((link) => link.source.id === fileId || link.target.id === fileId ? { ...link, broken: true } : link),
  };
}

export function trashFolder(workspace: WorkspaceDocument, folderId: string): WorkspaceDocument {
  const root = workspace.folders.find((folder) => folder.id === folderId);
  if (!root) return workspace;
  const folderIds = new Set<string>([folderId]);
  const collect = (id: string) => workspace.folders.filter((folder) => folder.parentId === id).forEach((folder) => { folderIds.add(folder.id); collect(folder.id); });
  collect(folderId);
  const folders = workspace.folders.filter((folder) => folderIds.has(folder.id));
  const notes = workspace.notes.filter((note) => folderIds.has(note.folderId));
  const files = workspace.files.filter((file) => folderIds.has(file.folderId));
  if (workspace.notes.length - notes.length < 1) return workspace;
  const affectedIds = new Set<string>([...folderIds, ...files.map((file) => file.id), ...notes.map((note) => note.id)]);
  notes.forEach((note) => note.pages.forEach((page) => affectedIds.add(page.id)));
  return {
    ...workspace, updatedAt: now(),
    folders: workspace.folders.filter((folder) => !folderIds.has(folder.id)),
    notes: workspace.notes.filter((note) => !folderIds.has(note.folderId)),
    files: workspace.files.filter((file) => !folderIds.has(file.folderId)),
    trash: [...workspace.trash, { id: createId("trash"), kind: "folder", parentId: root.parentId ?? undefined, data: { folders, notes, files } satisfies FolderTrashPayload, deletedAt: now() }],
    links: workspace.links.map((link) => affectedIds.has(link.source.id) || affectedIds.has(link.target.id) || affectedIds.has(link.source.noteId ?? "") || affectedIds.has(link.target.noteId ?? "") || affectedIds.has(link.source.pageId ?? "") || affectedIds.has(link.target.pageId ?? "") ? { ...link, broken: true } : link),
  };
}

export function createPage(note: Note, template: PageTemplate): { note: Note; page: Page } {
  const page = createEmptyPage(`Page ${note.pages.length + 1}`, template);
  return { note: { ...note, pages: [...note.pages, page], updatedAt: now() }, page };
}

const clonePageWithIds = (page: Page): Page => ({
  ...structuredClone(page), id: createId("page"), title: `${page.title} copy`,
  blocks: page.blocks.map((block) => ({ ...structuredClone(block), id: createId("block") })),
  strokes: page.strokes.map((stroke) => ({ ...structuredClone(stroke), id: createId("stroke") })),
  attachments: page.attachments.map((attachment) => ({ ...structuredClone(attachment), id: createId("attachment") })),
  regions: [],
});

export function duplicatePage(note: Note, pageId: string): { note: Note; page?: Page } {
  const index = note.pages.findIndex((page) => page.id === pageId);
  if (index < 0) return { note };
  const page = clonePageWithIds(note.pages[index]);
  const pages = [...note.pages];
  pages.splice(index + 1, 0, page);
  return { note: { ...note, pages, updatedAt: now() }, page };
}

export function reorderPage(note: Note, pageId: string, toIndex: number): Note {
  const fromIndex = note.pages.findIndex((page) => page.id === pageId);
  if (fromIndex < 0) return note;
  const pages = [...note.pages];
  const [page] = pages.splice(fromIndex, 1);
  pages.splice(Math.max(0, Math.min(toIndex, pages.length)), 0, page);
  return { ...note, pages, updatedAt: now() };
}

export function trashPage(workspace: WorkspaceDocument, noteId: string, pageId: string): WorkspaceDocument {
  const note = workspace.notes.find((candidate) => candidate.id === noteId);
  if (!note || note.pages.length <= 1) return workspace;
  const index = note.pages.findIndex((page) => page.id === pageId);
  if (index < 0) return workspace;
  const page = note.pages[index];
  return {
    ...workspace, updatedAt: now(),
    notes: workspace.notes.map((candidate) => candidate.id === noteId ? { ...candidate, pages: candidate.pages.filter((item) => item.id !== pageId), updatedAt: now() } : candidate),
    trash: [...workspace.trash, { id: createId("trash"), kind: "page", parentId: noteId, index, data: page, deletedAt: now() }],
    links: workspace.links.map((link) => link.source.id === pageId || link.target.id === pageId || link.source.pageId === pageId || link.target.pageId === pageId ? { ...link, broken: true } : link),
  };
}

export function trashNote(workspace: WorkspaceDocument, noteId: string): WorkspaceDocument {
  const index = workspace.notes.findIndex((note) => note.id === noteId);
  if (index < 0 || workspace.notes.length <= 1) return workspace;
  const note = workspace.notes[index];
  return {
    ...workspace, updatedAt: now(), notes: workspace.notes.filter((item) => item.id !== noteId),
    trash: [...workspace.trash, { id: createId("trash"), kind: "note", parentId: note.folderId, index, data: note, deletedAt: now() }],
    links: workspace.links.map((link) => link.source.noteId === noteId || link.target.noteId === noteId ? { ...link, broken: true } : link),
  };
}

export function restoreTrashItem(workspace: WorkspaceDocument, trashId: string): WorkspaceDocument {
  const item = workspace.trash.find((candidate) => candidate.id === trashId);
  if (!item) return workspace;
  let notes = workspace.notes;
  let folders = workspace.folders;
  if (item.kind === "note") {
    notes = [...notes];
    notes.splice(Math.max(0, Math.min(item.index ?? notes.length, notes.length)), 0, item.data as Note);
  } else if (item.kind === "page") {
    notes = notes.map((note) => {
      if (note.id !== item.parentId) return note;
      const pages = [...note.pages];
      pages.splice(Math.max(0, Math.min(item.index ?? pages.length, pages.length)), 0, item.data as Page);
      return { ...note, pages, updatedAt: now() };
    });
  }
  let files = workspace.files;
  if (item.kind === "file") {
    files = [...files];
    files.splice(Math.max(0, Math.min(item.index ?? files.length, files.length)), 0, item.data as WorkspaceFile);
  }
  if (item.kind === "folder") {
    const payload = item.data as FolderTrashPayload | FolderRecord;
    if ("folders" in payload) {
      folders = [...folders, ...payload.folders];
      notes = [...notes, ...payload.notes];
      files = [...files, ...payload.files];
    } else folders = [...folders, payload];
  }
  const restoredIds = new Set<string>();
  if (item.kind === "note") {
    const note = item.data as Note;
    restoredIds.add(note.id); note.pages.forEach((page) => restoredIds.add(page.id));
  } else if (item.kind === "page") restoredIds.add((item.data as Page).id);
  else if (item.kind === "file") restoredIds.add((item.data as WorkspaceFile).id);
  else if (item.kind === "folder") {
    const payload = item.data as FolderTrashPayload | FolderRecord;
    if ("folders" in payload) {
      payload.folders.forEach((folder) => restoredIds.add(folder.id));
      payload.files.forEach((file) => restoredIds.add(file.id));
      payload.notes.forEach((note) => { restoredIds.add(note.id); note.pages.forEach((page) => restoredIds.add(page.id)); });
    } else restoredIds.add(payload.id);
  }
  return {
    ...workspace, folders, notes, files, updatedAt: now(), trash: workspace.trash.filter((candidate) => candidate.id !== trashId),
    links: workspace.links.map((link) => restoredIds.has(link.source.id) || restoredIds.has(link.target.id) || restoredIds.has(link.source.noteId ?? "") || restoredIds.has(link.target.noteId ?? "") || restoredIds.has(link.source.pageId ?? "") || restoredIds.has(link.target.pageId ?? "") ? { ...link, broken: false } : link),
  };
}

export const removeTrashItem = (workspace: WorkspaceDocument, trashId: string): WorkspaceDocument => ({ ...workspace, updatedAt: now(), trash: workspace.trash.filter((item) => item.id !== trashId) });

export const backlinksFor = (workspace: WorkspaceDocument, target: ObjectRef) => workspace.links.filter((link) => !link.broken && (
  link.target.id === target.id || (target.kind === "note" && link.target.noteId === target.id) || (target.kind === "page" && link.target.pageId === target.id)
));

export const outgoingFor = (workspace: WorkspaceDocument, source: ObjectRef) => workspace.links.filter((link) => !link.broken && (
  link.source.id === source.id || (source.kind === "note" && link.source.noteId === source.id) || (source.kind === "page" && link.source.pageId === source.id)
));

export function createHistory<T>(present: T): HistoryState<T> { return { past: [], present, future: [] }; }

export function commitHistory<T>(history: HistoryState<T>, present: T, limit = 80): HistoryState<T> {
  if (history.present === present) return history;
  return { past: [...history.past, history.present].slice(-limit), present, future: [] };
}

export function undoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  const next = history.future[0];
  if (next === undefined) return history;
  return { past: [...history.past, history.present], present: next, future: history.future.slice(1) };
}
