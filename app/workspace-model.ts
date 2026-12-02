import { isTemplateFieldCustomized, normalizeTemplateLayout, templateFieldSnapshot } from "./template-layout-model";
import type { TemplateFieldProvenance, TemplateLayout } from "./template-layout-model";

export const WORKSPACE_SCHEMA_VERSION = 4;

export const DEFAULT_FOLDER_IDS = {
  newNotes: "folder-new-notes",
  importedMaterial: "folder-imported-material",
} as const;

export type DefaultFolderRole = "new-notes" | "imported-material";

export type ViewMode = "notebook" | "canvas";
export type PageTemplate = "plain" | "ruled" | "grid" | "dots";
export type ObjectKind = "workspace" | "folder" | "file" | "note" | "page" | "text" | "shape" | "stroke" | "image" | "pdf" | "region" | "web";

export type ObjectRef = {
  kind: ObjectKind;
  id: string;
  noteId?: string;
  pageId?: string;
  /** Stable 1-based page within an imported PDF destination. */
  pdfPage?: number;
};

/**
 * Turns an explicit http(s) URL or an unambiguous bare domain into the stable
 * URL saved in a web connection. Other schemes deliberately never become link
 * targets: a workspace document is data, not permission to run a protocol.
 */
export function normalizeWebLink(value: string): string | null {
  const input = value.trim();
  if (!input || /[\u0000-\u001f\u007f\s\\]/.test(input)) return null;
  const hasWebScheme = /^https?:\/\//i.test(input);
  // A colon normally signals a scheme. The narrow exception is a conventional
  // bare host plus numeric port; accepting broader `name:value` input would
  // make unsupported protocols look like links.
  const bareHostWithPort = /^(?:localhost|(?:[a-z\d-]+\.)+[a-z]{2,}|(?:\d{1,3}\.){3}\d{1,3}):\d+(?:[/?#]|$)/i.test(input);
  if (/^[a-z][a-z\d+.-]*:/i.test(input) && !hasWebScheme && !bareHostWithPort) return null;
  let url: URL;
  try {
    url = new URL(hasWebScheme ? input : `https://${input}`);
  } catch {
    return null;
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname || url.username || url.password) return null;
  return url.href;
}

/** A compact, readable label while retaining the complete normalized URL in the record. */
export function webLinkLabel(value: string): string {
  const normalized = normalizeWebLink(value);
  if (!normalized) return value;
  const url = new URL(normalized);
  return `${url.host}${url.pathname === "/" ? "" : url.pathname}${url.search}${url.hash}`;
}

export type Transform = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

/** Shapes offered by the compact Shape tool rail. */
export type ShapeType = "circle" | "square" | "triangle" | "arrow";

/** Arrow control points are normalized to their owning block's local bounds. */
export type ArrowGeometry = {
  tail: { x: number; y: number };
  /** Optional authored pull point. New arrows begin as a straight segment. */
  bend?: { x: number; y: number };
  tip: { x: number; y: number };
};

export type TextBlock = Transform & {
  id: string;
  type: "text" | "shape";
  html: string;
  kind: "title" | "body" | "callout" | "shape";
  /** Primitive shape blocks omit rich text and render from this metadata. */
  shapeType?: ShapeType;
  /** Persisted local arrow geometry; absent on non-arrow and legacy blocks. */
  arrow?: ArrowGeometry;
  /** Optional block-level typography chosen from the formatting toolbar. */
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  /** Explicit numeric leading or the measured pitch of a grouped ruled field. */
  lineSpacingMode?: "fixed" | "fit-lines";
  /** Local baseline anchor and canonical line pitch retained when leading is overridden. */
  fitLines?: { firstBaseline: number; pitch: number; lineCount?: number };
  color?: string;
  /** Field-level presentation supplied by a saved writing layout. */
  textAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom" | "baseline";
  padding?: { top: number; right: number; bottom: number; left: number };
  overflow?: "grow" | "clip" | "shrink";
  placeholder?: string;
  multiline?: boolean;
  /** Durable layout provenance; ordinary handwritten blocks intentionally omit it. */
  templateField?: TemplateFieldProvenance;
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
  /** Whether this page's text boxes may flow around image attachments. */
  wrapTextAroundImages?: boolean;
  backgroundAssetId?: string;
  /** Persisted metadata needed to render image and individual PDF template pages. */
  backgroundMime?: string;
  backgroundPageNumber?: number;
  /** Source dimensions used to preserve imported PNG/PDF page proportions. */
  backgroundWidth?: number;
  backgroundHeight?: number;
  notebookTemplateId?: string;
  /** One-time guard used to clean pages created before template replacement cleared authored objects. */
  templateContentReset?: boolean;
};

export type CanvasViewport = { panX: number; panY: number; zoom: number };

export type NoteActivity = {
  openCount: number;
  editSessionCount: number;
  lastOpenedAt?: string;
  lastEditedAt?: string;
  /** Makes edit counting idempotent within one mounted application session. */
  lastEditSessionId?: string;
};

export type Note = {
  id: string;
  title: string;
  folderId: string;
  pages: Page[];
  /** Show the note's distinct pages in one vertically scrolling document view. */
  continuousPageScroll?: boolean;
  mode: ViewMode;
  font: string;
  lineHeight: number;
  updatedAt: string;
  canvas: CanvasViewport;
  activity?: NoteActivity;
  /**
   * Immutable note-level provenance. `undefined` is eligible for its first
   * valid inbound link; a string remains assigned through temporary breakage;
   * `null` is a tombstone left by an explicit unlink.
   */
  originLinkId?: string | null;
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

/** A first-class item that can appear in the workspace file system. */
export type WorkspaceItemRef = { kind: "folder" | "note" | "file"; id: string };

export type NotebookTemplate = {
  id: string;
  assetId: string;
  fileId: string;
  name: string;
  mime: "application/pdf" | "image/png";
  pageCount: number;
  backgroundWidth?: number;
  backgroundHeight?: number;
  createdAt: string;
};

export type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  /** Stable semantic identity for durable folders, independent of their display name. */
  systemRole?: DefaultFolderRole;
};

export type LinkRecord = {
  id: string;
  source: ObjectRef;
  target: ObjectRef;
  label: string;
  context: string;
  createdAt: string;
  broken?: boolean;
  /** Durable source geometry for reconstructing a precise text or legacy stroke link. */
  selection?:
    | { kind: "stroke-polygon"; points: { x: number; y: number }[] }
    | { kind: "text-range"; blockId: string; start: number; end: number };
};

export type LinkedNotePathStep = {
  noteId: string;
  pageId: string;
  /** The saved connection from the preceding step to this one. */
  viaLinkId?: string;
  /** Equivalent saved connections between the same owned pages. */
  viaLinkIds?: string[];
  occurrence: number;
  repeated: boolean;
  viaSourceKind?: ObjectKind;
  viaTargetKind?: ObjectKind;
};

export type LinkedNotePath = {
  id: string;
  steps: LinkedNotePathStep[];
  targetMatch: "exact-page" | "note-generic" | "none";
  repeatedNoteIds: string[];
  cycleCut: boolean;
  rootNoteId: string;
};

export type LinkedNotePathsResult = {
  primary: LinkedNotePath;
  alternatives: LinkedNotePath[];
  candidateCount: number;
  alternativesTruncated: boolean;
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
  /** User-imported notebook skins, presented newest first by createdAt. */
  notebookTemplates: NotebookTemplate[];
  /** Confirmed reusable writing layouts. Geometry is always canonical page space. */
  templateLayouts: TemplateLayout[];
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

const NEW_NOTE_SCAFFOLD = "Start writing…";
export const UNTITLED_NOTE_LABEL = "Untitled note";

/**
 * Keeps note names stable across creation, rename, import, and migration.
 * Only an actually empty value falls back; labels such as "Untitled note" are
 * legitimate durable titles and are never treated as missing.
 */
export function normalizeNoteTitle(value: unknown, fallback = UNTITLED_NOTE_LABEL): string {
  const normalized = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return normalized || fallback;
}

/**
 * Returns linked note targets that still contain no authored material beyond a
 * title and the standard new-note prompt. Broken links are deliberately
 * excluded: destination repair remains a separate References concern.
 */
export function linkedNotesAwaitingContent(workspace: WorkspaceDocument): Note[] {
  const linkedNoteIds = new Set<string>();

  for (const link of workspace.links) {
    if (link.broken) continue;
    const noteId = link.target.noteId ?? (link.target.kind === "note" ? link.target.id : undefined);
    if (noteId && workspace.notes.some((note) => note.id === noteId)) linkedNoteIds.add(noteId);
  }

  return workspace.notes.filter((note) => {
    if (!linkedNoteIds.has(note.id)) return false;

    return note.pages.every((page) => {
      if (page.strokes.length || page.regions.length || page.attachments.length) return false;
      return page.blocks.every((block) => {
        if (block.kind === "title") return true;
        const content = stripHtml(block.html);
        return !content || content === NEW_NOTE_SCAFFOLD;
      });
    });
  });
}

/** Converts authored link text into a concise, filesystem-safe note title. */
export function deriveLinkedNoteTitle(sourceText?: string): string {
  const normalized = (sourceText ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s.,;:!?\-–—]+|[\s.,;:!?\-–—]+$/g, "");
  if (!normalized) return "Untitled note";
  if (normalized.length <= 60) return normalized;
  const candidate = normalized.slice(0, 61);
  const boundary = candidate.lastIndexOf(" ");
  return `${candidate.slice(0, boundary >= 32 ? boundary : 60).trim()}…`;
}

export function createEmptyPage(title = "Page 1", template: PageTemplate = "plain"): Page {
  return {
    id: createId("page"), title, template, strokes: [], regions: [], attachments: [], wrapTextAroundImages: false,
    blocks: [{
      id: createId("block"), type: "text", kind: "body", html: "<div>Start writing…</div>",
      x: 82, y: 92, width: 640, height: 220, rotation: 0,
    }],
  };
}

const ORDINAL_PAGE_TITLE = /^(Page |)\d+$/i;

/** Keeps ordinal-only page labels aligned with their containing page order. */
export function renumberOrdinalPageTitles(pages: Page[]): Page[] {
  let changed = false;
  const renumbered = pages.map((page, index) => {
    const match = page.title.match(ORDINAL_PAGE_TITLE);
    if (!match) return page;
    const title = `${match[1] ? "Page " : ""}${index + 1}`;
    if (title === page.title) return page;
    changed = true;
    return { ...page, title };
  });
  return changed ? renumbered : pages;
}

const renumberNotePages = (note: Note): Note => {
  const pages = renumberOrdinalPageTitles(note.pages);
  return pages === note.pages ? note : { ...note, pages };
};

export function createEmptyNote(
  folderId: string,
  title = UNTITLED_NOTE_LABEL,
  mode: ViewMode = "notebook",
  template: PageTemplate = "plain",
  firstPageTitle?: string,
): Note {
  const normalizedTitle = normalizeNoteTitle(title);
  // Note and page names are independent when a caller supplies a page name.
  // The authored title block belongs to the page, not the containing note.
  const pageTitle = firstPageTitle ?? normalizedTitle;
  const page = createEmptyPage(pageTitle, template);
  page.blocks.unshift({
    id: createId("block"), type: "text", kind: "title", html: `<div>${escapeHtml(pageTitle)}</div>`,
    x: 82, y: 32, width: 640, height: 62, rotation: 0,
  });
  page.blocks[1].y = 130;
  return {
    id: createId("note"), title: normalizedTitle, folderId, pages: [page], mode, font: "Inter",
    continuousPageScroll: false, lineHeight: 1.6, updatedAt: now(), canvas: { panX: 0, panY: 0, zoom: 0.82 },
    activity: { openCount: 0, editSessionCount: 0 },
  };
}

/** Applies an already-derived link title to an untouched note and first-page scaffold. */
export function nameLinkedNote(note: Note, derivedTitle?: string): Note {
  if (note.title !== UNTITLED_NOTE_LABEL) return note;
  const title = normalizeNoteTitle(derivedTitle);
  if (title === note.title) return note;
  const [firstPage, ...remainingPages] = note.pages;
  const pages = firstPage?.title === "Page 1"
    ? [renamePage(firstPage, title), ...remainingPages]
    : note.pages;
  return { ...note, title, pages };
}

const activityCount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export function noteActivity(note: Pick<Note, "activity">): NoteActivity {
  const source = note.activity;
  return {
    openCount: activityCount(source?.openCount),
    editSessionCount: activityCount(source?.editSessionCount),
    lastOpenedAt: typeof source?.lastOpenedAt === "string" ? source.lastOpenedAt : undefined,
    lastEditedAt: typeof source?.lastEditedAt === "string" ? source.lastEditedAt : undefined,
    lastEditSessionId: typeof source?.lastEditSessionId === "string" ? source.lastEditSessionId : undefined,
  };
}

export function recordNoteOpen(note: Note, timestamp = now()): Note {
  const activity = noteActivity(note);
  return { ...note, activity: { ...activity, openCount: activity.openCount + 1, lastOpenedAt: timestamp } };
}

export function recordNoteEditSession(note: Note, sessionId: string, timestamp = now()): Note {
  const activity = noteActivity(note);
  if (activity.lastEditSessionId === sessionId) return note;
  return {
    ...note,
    activity: {
      ...activity,
      editSessionCount: activity.editSessionCount + 1,
      lastEditedAt: timestamp,
      lastEditSessionId: sessionId,
    },
  };
}

export function mostActiveNote(workspace: Pick<WorkspaceDocument, "notes">, excludedNoteId?: string): Note | undefined {
  const timestamp = (note: Note) => {
    const activity = noteActivity(note);
    return activity.lastEditedAt && activity.lastOpenedAt
      ? activity.lastEditedAt.localeCompare(activity.lastOpenedAt) >= 0 ? activity.lastEditedAt : activity.lastOpenedAt
      : activity.lastEditedAt ?? activity.lastOpenedAt ?? "";
  };
  return workspace.notes
    .filter((note) => note.id !== excludedNoteId)
    .map((note) => ({ note, activity: noteActivity(note) }))
    .filter(({ activity }) => activity.openCount > 0 || activity.editSessionCount > 0)
    .sort((left, right) => {
      const score = (entry: typeof left) => entry.activity.editSessionCount * 3 + entry.activity.openCount;
      return score(right) - score(left)
        || timestamp(right.note).localeCompare(timestamp(left.note))
        || right.note.updatedAt.localeCompare(left.note.updatedAt)
        || left.note.id.localeCompare(right.note.id);
    })[0]?.note;
}

/** Renames a page and keeps its visible pseudo-header aligned with that name. */
export function renamePage(page: Page, title: string): Page {
  let renamedHeader = false;
  return {
    ...page,
    title,
    blocks: page.blocks.map((block) => {
      if (renamedHeader || block.kind !== "title") return block;
      renamedHeader = true;
      return { ...block, html: textToHtml(title) };
    }),
  };
}

const defaultFolderDefinition = (role: DefaultFolderRole) => role === "new-notes"
  ? { id: DEFAULT_FOLDER_IDS.newNotes, name: "New Notes" }
  : { id: DEFAULT_FOLDER_IDS.importedMaterial, name: "Imported Material" };

/** Ensures durable default folders exist while reusing matching old folder identities. */
export function ensureDefaultFolders(workspace: WorkspaceDocument): WorkspaceDocument {
  let folders = workspace.folders;
  let changed = false;
  (["new-notes", "imported-material"] as const).forEach((role) => {
    if (folders.some((folder) => folder.systemRole === role)) return;
    const definition = defaultFolderDefinition(role);
    const matching = folders.find((folder) => folder.parentId === null && folder.name.toLocaleLowerCase() === definition.name.toLocaleLowerCase());
    if (matching) {
      folders = folders.map((folder) => folder.id === matching.id ? { ...folder, systemRole: role } : folder);
    } else {
      const id = folders.some((folder) => folder.id === definition.id) ? createId("folder") : definition.id;
      folders = [...folders, { id, name: definition.name, parentId: null, order: folders.length, systemRole: role }];
    }
    changed = true;
  });
  return changed ? { ...workspace, folders } : workspace;
}

export function getDefaultFolderId(workspace: WorkspaceDocument, role: DefaultFolderRole): string {
  const normalized = ensureDefaultFolders(workspace);
  return normalized.folders.find((folder) => folder.systemRole === role)!.id;
}

export function resolveNoteFolderId(workspace: WorkspaceDocument, requestedFolderId?: string): string {
  if (requestedFolderId && workspace.folders.some((folder) => folder.id === requestedFolderId)) return requestedFolderId;
  return getDefaultFolderId(workspace, "new-notes");
}

export type CreateNoteOptions = {
  folderId?: string;
  title?: string;
  mode?: ViewMode;
  template?: PageTemplate;
};

/** Creates a note in New Notes unless an existing destination folder is specified. */
export function createNoteInWorkspace(workspace: WorkspaceDocument, options: CreateNoteOptions = {}): { workspace: WorkspaceDocument; note: Note } {
  const normalized = ensureDefaultFolders(workspace);
  const note = createEmptyNote(
    resolveNoteFolderId(normalized, options.folderId),
    options.title,
    options.mode,
    options.template,
  );
  return { workspace: { ...normalized, notes: [note, ...normalized.notes], updatedAt: now() }, note };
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
    && candidate.notes.every((note) => note && typeof note.id === "string" && typeof note.folderId === "string" && Array.isArray(note.pages)
      && (note.originLinkId === undefined || note.originLinkId === null || typeof note.originLinkId === "string"))
    && Array.isArray(candidate.links)
    && (candidate.files === undefined || Array.isArray(candidate.files))
    && (candidate.notebookTemplates === undefined || Array.isArray(candidate.notebookTemplates))
    && Array.isArray(candidate.templateLayouts)
    && Array.isArray(candidate.trash);
}

type LegacyWorkspace = {
  notes?: Array<Record<string, unknown>>;
  links?: Array<Record<string, unknown>>;
};

export function migrateLegacyWorkspace(value: unknown): WorkspaceDocument {
  if (isWorkspaceDocument(value)) return ensureWorkspaceDefaults(value);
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
        const shapeType = shapeTypes.includes(String(block.shapeType) as ShapeType) ? String(block.shapeType) as ShapeType : undefined;
        return {
          id: String(block.id || createId("block")), type: kind === "shape" ? "shape" : "text", kind,
          html: typeof block.html === "string" ? block.html : textToHtml(String(block.content ?? "")),
          x: Number(block.x ?? 82), y: Number(block.y ?? 92), width: Number(block.width ?? 320),
          height: Number(block.height ?? 130), rotation: Number(block.rotation ?? 0),
          ...(shapeType ? { shapeType, ...(shapeType === "arrow" ? { arrow: normalizeArrowGeometry(block.arrow) } : {}) } : {}),
          fontFamily: typeof block.fontFamily === "string" ? block.fontFamily : undefined,
          fontSize: Number.isFinite(Number(block.fontSize)) ? Number(block.fontSize) : undefined,
          lineHeight: Number.isFinite(Number(block.lineHeight)) ? Number(block.lineHeight) : undefined,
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
        wrapTextAroundImages: false,
        backgroundAssetId: typeof source.backgroundAssetId === "string" ? source.backgroundAssetId : undefined,
        backgroundMime: typeof source.backgroundMime === "string" ? source.backgroundMime : undefined,
        backgroundPageNumber: Number.isFinite(Number(source.backgroundPageNumber)) ? Number(source.backgroundPageNumber) : undefined,
        backgroundWidth: Number.isFinite(Number(source.backgroundWidth)) && Number(source.backgroundWidth) > 0 ? Number(source.backgroundWidth) : undefined,
        backgroundHeight: Number.isFinite(Number(source.backgroundHeight)) && Number(source.backgroundHeight) > 0 ? Number(source.backgroundHeight) : undefined,
      };
    });
    return {
      id: String(rawNote.id || createId("note")), title: normalizeNoteTitle(rawNote.title),
      folderId: ensureFolder(String(rawNote.folder || "Inbox")), pages: pages.length ? pages : [createEmptyPage()],
      continuousPageScroll: false, mode: rawNote.mode === "canvas" ? "canvas" : "notebook", font: String(rawNote.font || "Inter"),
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
  return assignUnassignedNoteOrigins(ensureWorkspaceDefaults({
    schemaVersion: WORKSPACE_SCHEMA_VERSION, id: createId("workspace"), title: "My workspace",
    folders, notes: notes.length ? notes : [createEmptyNote(ensureFolder("Inbox"))], files: [], notebookTemplates: [], templateLayouts: [], links, trash: [], updatedAt: now(),
  }));
}

/** Adds explorer records for attachments saved before first-class workspace files existed. */
export function ensureWorkspaceFiles(workspace: WorkspaceDocument): WorkspaceDocument {
  const withFolders = ensureDefaultFolders(workspace);
  const normalized = {
    ...withFolders,
    notebookTemplates: Array.isArray(withFolders.notebookTemplates) ? withFolders.notebookTemplates : [],
    templateLayouts: Array.isArray(withFolders.templateLayouts) ? withFolders.templateLayouts : [],
  };
  if (Array.isArray(normalized.files)) return normalized;
  const importedFolderId = getDefaultFolderId(normalized, "imported-material");
  const files: WorkspaceFile[] = normalized.notes.flatMap((note) => note.pages.flatMap((page) =>
    page.attachments.map((attachment) => ({
      id: createId("file"), folderId: importedFolderId, assetId: attachment.assetId,
      name: attachment.name, mime: attachment.mime, size: attachment.size,
      updatedAt: note.updatedAt, noteId: note.id, pageId: page.id, attachmentId: attachment.id,
    })),
  ));
  return { ...normalized, files };
}

const owningNoteForRef = (workspace: Pick<WorkspaceDocument, "notes">, ref: ObjectRef): { noteId: string; pageId?: string } | undefined => {
  if (ref.noteId) {
    const note = workspace.notes.find((candidate) => candidate.id === ref.noteId);
    if (note) return { noteId: note.id, pageId: note.pages.some((page) => page.id === ref.pageId) ? ref.pageId : undefined };
  }
  if (ref.kind === "note") {
    const note = workspace.notes.find((candidate) => candidate.id === ref.id);
    if (note) return { noteId: note.id, pageId: note.pages[0]?.id };
  }
  for (const note of workspace.notes) {
    for (const page of note.pages) {
      if (ref.kind === "page" && page.id === ref.id) return { noteId: note.id, pageId: page.id };
      if ((ref.kind === "text" || ref.kind === "shape") && page.blocks.some((block) => block.id === ref.id)) return { noteId: note.id, pageId: page.id };
      if (ref.kind === "stroke" && page.strokes.some((stroke) => stroke.id === ref.id)) return { noteId: note.id, pageId: page.id };
      if (ref.kind === "region" && page.regions.some((region) => region.id === ref.id)) return { noteId: note.id, pageId: page.id };
      if ((ref.kind === "image" || ref.kind === "pdf") && page.attachments.some((attachment) => attachment.id === ref.id)) return { noteId: note.id, pageId: page.id };
    }
  }
  return undefined;
};

const originFromLink = (workspace: WorkspaceDocument, link: LinkRecord): { targetNoteId: string; linkId: string } | undefined => {
  if (link.broken) return undefined;
  const source = owningNoteForRef(workspace, link.source);
  const target = owningNoteForRef(workspace, link.target);
  if (!source || !target || source.noteId === target.noteId) return undefined;
  return {
    targetNoteId: target.noteId,
    linkId: link.id,
  };
};

/**
 * Assign first provenance only. This is used by schema migration and by the
 * link-creation transaction; once present, an origin is immutable even when
 * the originating link is later deleted or becomes broken.
 */
export function assignUnassignedNoteOrigins(workspace: WorkspaceDocument): WorkspaceDocument {
  const origins = new Map<string, string>();
  [...workspace.links]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    .forEach((link) => {
      const candidate = originFromLink(workspace, link);
      if (candidate && !origins.has(candidate.targetNoteId)) origins.set(candidate.targetNoteId, candidate.linkId);
    });
  let changed = false;
  const notes = workspace.notes.map((note) => {
    if (note.originLinkId !== undefined) return note;
    const originLinkId = origins.get(note.id);
    if (!originLinkId) return note;
    changed = true;
    return { ...note, originLinkId };
  });
  return changed ? { ...workspace, notes } : workspace;
}

/** Normalizes optional schema-2 additions without replacing any existing identities. */
export function ensureWorkspaceDefaults(workspace: WorkspaceDocument): WorkspaceDocument {
  const normalized = ensureWorkspaceFiles(ensureDefaultFolders(workspace));
  let changed = false;
  const templateLayouts: TemplateLayout[] = [];
  for (const rawLayout of normalized.templateLayouts) {
    try {
      templateLayouts.push(normalizeTemplateLayout(rawLayout, normalized));
    } catch {
      // Bad optional layout records must never make a workspace unreadable or
      // alter its authored pages. They can be recreated in the designer.
      changed = true;
    }
  }
  if (templateLayouts.length !== normalized.templateLayouts.length || templateLayouts.some((layout, index) => JSON.stringify(layout) !== JSON.stringify(normalized.templateLayouts[index]))) changed = true;
  const normalizedFields = new Map(templateLayouts.flatMap((layout) => layout.pages.flatMap((page) => page.fields.map((field) => [`${layout.id}:${field.id}`, { layout, field }] as const))));
  const notes = normalized.notes.map((note) => {
    const pages = renumberOrdinalPageTitles(note.pages.map((page) => {
      const isImportedTemplate = !!page.backgroundAssetId && (page.backgroundMime === "application/pdf" || page.backgroundMime === "image/png" || !!page.notebookTemplateId);
      const blocks = page.blocks.map((sourceBlock) => {
        const block = normalizeTextBlockLayoutData(sourceBlock);
        const provenance = block.templateField;
        const target = provenance ? normalizedFields.get(`${provenance.layoutId}:${provenance.fieldId}`) : undefined;
        // The exact former automatic preset is upgraded by layout
        // normalization. Mirror only its typography into an otherwise
        // untouched instance; HTML and field geometry are never rewritten.
        if (!target || !provenance || isTemplateFieldCustomized(block)) return block;
        const snapshot = templateFieldSnapshot(target.field);
        if (JSON.stringify(provenance.snapshot) === JSON.stringify(snapshot)) return block;
        changed = true;
        return {
          ...block,
          fontFamily: target.field.fontFamily,
          fontSize: target.field.fontSize,
          lineHeight: target.field.lineHeight,
          lineSpacingMode: target.field.lineSpacingMode,
          fitLines: target.field.fitLines ? structuredClone(target.field.fitLines) : undefined,
          color: target.field.color,
          textAlign: target.field.textAlign,
          verticalAlign: target.field.verticalAlign,
          padding: structuredClone(target.field.padding),
          overflow: target.field.overflow,
          multiline: target.field.multiline,
          placeholder: target.field.placeholder,
          templateField: { ...provenance, snapshot },
        };
      });
      const hasNormalizedBlocks = blocks.some((block, index) => block !== page.blocks[index]);
      const withPageSettings = typeof page.wrapTextAroundImages === "boolean"
        ? page
        : { ...page, wrapTextAroundImages: false };
      if (!isImportedTemplate || page.templateContentReset) {
        if (withPageSettings !== page) changed = true;
        return hasNormalizedBlocks ? { ...withPageSettings, blocks } : withPageSettings;
      }
      changed = true;
      return { ...withPageSettings, blocks: [], strokes: [], regions: [], attachments: [], templateContentReset: true };
    }));
    const title = normalizeNoteTitle(note.title);
    const activity = noteActivity(note);
    const activityChanged = JSON.stringify(activity) !== JSON.stringify(note.activity);
    const continuousPageScroll = typeof note.continuousPageScroll === "boolean" ? note.continuousPageScroll : false;
    const noteChanged = pages.some((page, index) => page !== note.pages[index]) || title !== note.title || activityChanged || continuousPageScroll !== note.continuousPageScroll;
    if (noteChanged) changed = true;
    return noteChanged ? { ...note, title, pages, activity, continuousPageScroll } : note;
  });
  return changed ? { ...normalized, notes, templateLayouts } : normalized;
}

const finiteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const validPadding = (value: unknown): value is NonNullable<TextBlock["padding"]> => !!value && typeof value === "object"
  && ["top", "right", "bottom", "left"].every((key) => finiteNumber((value as Record<string, unknown>)[key]) && (value as Record<string, number>)[key] >= 0);

export const DEFAULT_ARROW_GEOMETRY: ArrowGeometry & { bend: { x: number; y: number } } = {
  // Keep the starter arrow visibly elbowed: it leaves the tail vertically,
  // turns at the bend, and finishes with a horizontal tip like the approved
  // Shape rail concept. Points remain local so the elbow scales with its block.
  tail: { x: .2, y: .76 },
  bend: { x: .2, y: .28 },
  tip: { x: .78, y: .28 },
};

const shapeTypes: ShapeType[] = ["circle", "square", "triangle", "arrow"];
const normalizedShapePoint = (value: unknown, fallback: { x: number; y: number }) => {
  if (!value || typeof value !== "object") return { ...fallback };
  const source = value as Record<string, unknown>;
  return {
    x: finiteNumber(source.x) ? Math.max(0, Math.min(1, source.x)) : fallback.x,
    y: finiteNumber(source.y) ? Math.max(0, Math.min(1, source.y)) : fallback.y,
  };
};

const normalizeArrowGeometry = (value: unknown): ArrowGeometry => {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    tail: normalizedShapePoint(source.tail, DEFAULT_ARROW_GEOMETRY.tail),
    ...(Object.prototype.hasOwnProperty.call(source, "bend") ? { bend: normalizedShapePoint(source.bend, DEFAULT_ARROW_GEOMETRY.bend) } : {}),
    tip: normalizedShapePoint(source.tip, DEFAULT_ARROW_GEOMETRY.tip),
  };
};

/** Drops malformed optional layout metadata while retaining every legacy block's visible content and geometry. */
export function normalizeTextBlockLayoutData(block: TextBlock): TextBlock {
  const source = block as TextBlock & { templateField?: unknown };
  const next: TextBlock = { ...source };
  let changed = false;
  if (next.shapeType !== undefined && !shapeTypes.includes(next.shapeType)) { delete next.shapeType; changed = true; }
  if (next.shapeType === "arrow") {
    const arrow = normalizeArrowGeometry(next.arrow);
    if (JSON.stringify(arrow) !== JSON.stringify(next.arrow)) { next.arrow = arrow; changed = true; }
  } else if (next.arrow !== undefined) {
    delete next.arrow;
    changed = true;
  }
  if (next.color !== undefined && typeof next.color !== "string") { delete next.color; changed = true; }
  if (next.lineSpacingMode !== undefined && next.lineSpacingMode !== "fixed" && next.lineSpacingMode !== "fit-lines") { delete next.lineSpacingMode; changed = true; }
  if (next.fitLines !== undefined) {
    const fitLines = next.fitLines;
    if (!fitLines || !finiteNumber(fitLines.firstBaseline) || !finiteNumber(fitLines.pitch) || fitLines.firstBaseline < 0 || fitLines.pitch <= 0
      || (fitLines.lineCount !== undefined && (!finiteNumber(fitLines.lineCount) || !Number.isInteger(fitLines.lineCount) || fitLines.lineCount < 2))) { delete next.fitLines; changed = true; }
  }
  if (next.lineSpacingMode === "fit-lines" && !next.fitLines) { delete next.lineSpacingMode; changed = true; }
  if (next.textAlign !== undefined && !["left", "center", "right"].includes(next.textAlign)) { delete next.textAlign; changed = true; }
  if (next.verticalAlign !== undefined && !["top", "middle", "bottom", "baseline"].includes(next.verticalAlign)) { delete next.verticalAlign; changed = true; }
  if (next.overflow !== undefined && !["grow", "clip", "shrink"].includes(next.overflow)) { delete next.overflow; changed = true; }
  if (next.padding !== undefined && !validPadding(next.padding)) { delete next.padding; changed = true; }
  if (next.multiline !== undefined && typeof next.multiline !== "boolean") { delete next.multiline; changed = true; }
  if (next.placeholder !== undefined && typeof next.placeholder !== "string") { delete next.placeholder; changed = true; }
  const provenance = source.templateField as Partial<TemplateFieldProvenance> | undefined;
  const snapshot = provenance?.snapshot;
  const validSnapshot = !!snapshot && !!snapshot.rect && finiteNumber(snapshot.rect.x) && finiteNumber(snapshot.rect.y) && finiteNumber(snapshot.rect.width) && finiteNumber(snapshot.rect.height)
    && finiteNumber(snapshot.rotation) && validPadding(snapshot.padding) && ["left", "center", "right"].includes(snapshot.textAlign ?? "")
    && ["top", "middle", "bottom", "baseline"].includes(snapshot.verticalAlign ?? "") && ["grow", "clip", "shrink"].includes(snapshot.overflow ?? "")
    && (snapshot.lineSpacingMode === undefined || snapshot.lineSpacingMode === "fixed" || snapshot.lineSpacingMode === "fit-lines")
    && (snapshot.fitLines === undefined || (finiteNumber(snapshot.fitLines.firstBaseline) && finiteNumber(snapshot.fitLines.pitch) && snapshot.fitLines.firstBaseline >= 0 && snapshot.fitLines.pitch > 0 && (snapshot.fitLines.lineCount === undefined || (finiteNumber(snapshot.fitLines.lineCount) && Number.isInteger(snapshot.fitLines.lineCount) && snapshot.fitLines.lineCount >= 2))))
    && (snapshot.lineSpacingMode !== "fit-lines" || !!snapshot.fitLines);
  const layoutVersion = provenance?.layoutVersion;
  if (provenance && (!provenance.layoutId || !provenance.fieldId || !Number.isInteger(layoutVersion) || (layoutVersion ?? 0) < 1 || (provenance.sourcePage !== "all" && (!Number.isInteger(provenance.sourcePage) || (provenance.sourcePage as number) < 1)) || !validSnapshot)) {
    delete next.templateField; changed = true;
  }
  return changed ? next : block;
}

/** Schema-2 workspaces gain empty layout storage without altering visible page content. */
export function migrateWorkspaceV2(value: unknown): WorkspaceDocument {
  const source = (value && typeof value === "object" ? value : {}) as Omit<Partial<WorkspaceDocument>, "schemaVersion"> & { schemaVersion?: number };
  if (source.schemaVersion !== 2) return migrateLegacyWorkspace(value);
  const migrated = {
    ...source,
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    templateLayouts: Array.isArray(source.templateLayouts) ? source.templateLayouts : [],
  } as WorkspaceDocument;
  return assignUnassignedNoteOrigins(ensureWorkspaceDefaults(migrated));
}

/** Schema-3 workspaces gain immutable note provenance. */
export function migrateWorkspaceV3(value: unknown): WorkspaceDocument {
  const source = (value && typeof value === "object" ? value : {}) as Omit<Partial<WorkspaceDocument>, "schemaVersion"> & { schemaVersion?: number };
  if (source.schemaVersion !== 3) return migrateWorkspaceV2(value);
  return assignUnassignedNoteOrigins(ensureWorkspaceDefaults({ ...source, schemaVersion: WORKSPACE_SCHEMA_VERSION } as WorkspaceDocument));
}

export type AddNotebookTemplateInput = {
  id?: string;
  assetId: string;
  fileId: string;
  name: string;
  mime: string;
  pageCount?: number;
  backgroundWidth?: number;
  backgroundHeight?: number;
  createdAt?: string;
};

export const newestNotebookTemplates = (workspace: WorkspaceDocument): NotebookTemplate[] =>
  [...(workspace.notebookTemplates ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function addNotebookTemplate(workspace: WorkspaceDocument, input: AddNotebookTemplateInput): { workspace: WorkspaceDocument; template: NotebookTemplate } {
  if (input.mime !== "application/pdf" && input.mime !== "image/png") throw new Error("Notebook templates must be a PDF or PNG");
  const normalized = ensureWorkspaceDefaults(workspace);
  const importedFolderId = getDefaultFolderId(normalized, "imported-material");
  const template: NotebookTemplate = {
    id: input.id ?? createId("template"), assetId: input.assetId, fileId: input.fileId, name: input.name,
    mime: input.mime, pageCount: input.mime === "application/pdf" ? Math.max(1, Math.floor(input.pageCount ?? 1)) : 1,
    backgroundWidth: input.backgroundWidth,
    backgroundHeight: input.backgroundHeight,
    createdAt: input.createdAt ?? now(),
  };
  const files = normalized.files.map((file) => file.id === input.fileId ? { ...file, folderId: importedFolderId } : file);
  return {
    workspace: { ...normalized, files, notebookTemplates: newestNotebookTemplates({ ...normalized, notebookTemplates: [template, ...normalized.notebookTemplates] }), updatedAt: now() },
    template,
  };
}

/** Applies template pages in sequence from the selected page, creating pages if needed. */
export function applyNotebookTemplate(note: Note, template: NotebookTemplate, startPageId?: string): Note {
  const startIndex = Math.max(0, startPageId ? note.pages.findIndex((page) => page.id === startPageId) : 0);
  const pages = [...note.pages];
  while (pages.length < startIndex + template.pageCount) pages.push(createEmptyPage(`Page ${pages.length + 1}`));
  for (let offset = 0; offset < template.pageCount; offset += 1) {
    const page = pages[startIndex + offset];
    pages[startIndex + offset] = {
      ...page,
      template: "plain",
      // A notebook template is the new page surface, not another object layered
      // underneath the existing page. Clear every kind of authored page content
      // before installing the skin so hidden objects cannot survive the change.
      blocks: [],
      strokes: [],
      regions: [],
      attachments: [],
      backgroundAssetId: template.assetId,
      backgroundMime: template.mime,
      backgroundPageNumber: template.mime === "application/pdf" ? offset + 1 : undefined,
      backgroundWidth: template.backgroundWidth,
      backgroundHeight: template.backgroundHeight,
      notebookTemplateId: template.id,
      templateContentReset: true,
    };
  }
  return { ...note, pages: renumberOrdinalPageTitles(pages), updatedAt: now() };
}

/**
 * PDF.js initially renders a newly imported document before it knows the final
 * document length. Once that count is known, extend only the missing source
 * pages. Never rerun the destructive replacement helper above over page one:
 * it may already contain reviewed layout fields or authored content.
 */
export function expandNotebookTemplatePages(note: Note, template: NotebookTemplate, firstTemplatePageId?: string): { note: Note; addedPageIds: string[] } {
  if (template.mime !== "application/pdf" || template.pageCount <= 1) {
    const pages = renumberOrdinalPageTitles(note.pages);
    return pages === note.pages ? { note, addedPageIds: [] } : { note: { ...note, pages, updatedAt: now() }, addedPageIds: [] };
  }
  const pages = [...note.pages];
  const firstIndex = firstTemplatePageId ? pages.findIndex((page) => page.id === firstTemplatePageId) : pages.findIndex((page) => page.notebookTemplateId === template.id && (page.backgroundPageNumber ?? 1) === 1);
  if (firstIndex < 0) return { note, addedPageIds: [] };
  const addedPageIds: string[] = [];
  const sourcePage = (page: Page) => page.notebookTemplateId === template.id ? page.backgroundPageNumber ?? 1 : undefined;
  for (let pageNumber = 1; pageNumber <= template.pageCount; pageNumber += 1) {
    if (pages.some((page) => sourcePage(page) === pageNumber)) continue;
    const previousIndex = pages.reduce((last, page, index) => {
      const number = sourcePage(page);
      return number !== undefined && number < pageNumber ? index : last;
    }, firstIndex);
    const blank = createEmptyPage(`PDF source page ${pageNumber}`);
    const inserted: Page = {
      ...blank,
      template: "plain",
      blocks: [],
      strokes: [],
      regions: [],
      attachments: [],
      backgroundAssetId: template.assetId,
      backgroundMime: template.mime,
      backgroundPageNumber: pageNumber,
      backgroundWidth: template.backgroundWidth,
      backgroundHeight: template.backgroundHeight,
      notebookTemplateId: template.id,
      templateContentReset: true,
    };
    pages.splice(previousIndex + 1, 0, inserted);
    addedPageIds.push(inserted.id);
  }
  const renumberedPages = renumberOrdinalPageTitles(pages);
  return addedPageIds.length || renumberedPages !== note.pages
    ? { note: { ...note, pages: renumberedPages, updatedAt: now() }, addedPageIds }
    : { note, addedPageIds };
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
  if (!cleanName || workspace.folders.some((folder) => folder.id === folderId && folder.systemRole)) return workspace;
  return { ...workspace, updatedAt: now(), folders: workspace.folders.map((folder) => folder.id === folderId ? { ...folder, name: cleanName } : folder), links: workspace.links.map((link) => link.target.id === folderId ? { ...link, label: cleanName } : link) };
}

export function moveNote(workspace: WorkspaceDocument, noteId: string, folderId: string): WorkspaceDocument {
  if (!workspace.folders.some((folder) => folder.id === folderId)) return workspace;
  return { ...workspace, updatedAt: now(), notes: workspace.notes.map((note) => note.id === noteId ? { ...note, folderId, updatedAt: now() } : note) };
}

export function renameNote(workspace: WorkspaceDocument, noteId: string, name: string): WorkspaceDocument {
  const cleanName = normalizeNoteTitle(name, "");
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), notes: workspace.notes.map((note) => note.id === noteId ? { ...note, title: cleanName, updatedAt: now() } : note), links: workspace.links.map((link) => link.target.id === noteId || link.target.noteId === noteId && link.target.kind === "note" ? { ...link, label: cleanName } : link) };
}

export function renameFile(workspace: WorkspaceDocument, fileId: string, name: string): WorkspaceDocument {
  const cleanName = name.trim();
  if (!cleanName) return workspace;
  return { ...workspace, updatedAt: now(), files: workspace.files.map((file) => file.id === fileId ? { ...file, name: cleanName, updatedAt: now() } : file), links: workspace.links.map((link) => link.target.id === fileId ? { ...link, label: link.target.pdfPage ? `${cleanName} · Page ${link.target.pdfPage}` : cleanName } : link) };
}

export function moveFile(workspace: WorkspaceDocument, fileId: string, folderId: string): WorkspaceDocument {
  if (!workspace.folders.some((folder) => folder.id === folderId)) return workspace;
  return { ...workspace, updatedAt: now(), files: workspace.files.map((file) => file.id === fileId ? { ...file, folderId, updatedAt: now() } : file) };
}

export function moveFolder(workspace: WorkspaceDocument, folderId: string, parentId: string | null): WorkspaceDocument {
  const folder = workspace.folders.find((item) => item.id === folderId);
  if (!folder || folder.systemRole || parentId === folderId || (parentId && !workspace.folders.some((item) => item.id === parentId))) return workspace;
  const descendants = new Set<string>();
  const collect = (id: string) => workspace.folders.filter((item) => item.parentId === id).forEach((item) => { descendants.add(item.id); collect(item.id); });
  collect(folderId);
  if (parentId && descendants.has(parentId)) return workspace;
  return { ...workspace, updatedAt: now(), folders: workspace.folders.map((item) => item.id === folderId ? { ...item, parentId } : item) };
}

export type WorkspaceMoveValidation = { valid: true; items: WorkspaceItemRef[] } | { valid: false; reason: string };

const itemKey = (item: WorkspaceItemRef) => `${item.kind}:${item.id}`;

const folderDescendants = (workspace: WorkspaceDocument, folderId: string) => {
  const descendants = new Set<string>();
  const collect = (id: string) => workspace.folders.filter((folder) => folder.parentId === id).forEach((folder) => {
    descendants.add(folder.id);
    collect(folder.id);
  });
  collect(folderId);
  return descendants;
};

/**
 * Validate the entire requested move before mutating any item. This prevents a
 * partly completed multi-move when a selected folder would create a cycle or a
 * protected system folder was included by mistake.
 */
export function validateWorkspaceMove(workspace: WorkspaceDocument, refs: WorkspaceItemRef[], destinationFolderId: string): WorkspaceMoveValidation {
  const destination = workspace.folders.find((folder) => folder.id === destinationFolderId);
  if (!destination) return { valid: false, reason: "Choose an existing destination folder." };
  const items = [...new Map(refs.map((ref) => [itemKey(ref), ref])).values()];
  if (!items.length) return { valid: false, reason: "Select at least one item to move." };

  for (const item of items) {
    if (item.kind === "folder") {
      const folder = workspace.folders.find((candidate) => candidate.id === item.id);
      if (!folder) return { valid: false, reason: "One of the selected folders no longer exists." };
      if (folder.systemRole) return { valid: false, reason: "System folders cannot be moved." };
      const descendants = folderDescendants(workspace, folder.id);
      if (destinationFolderId === folder.id || descendants.has(destinationFolderId)) return { valid: false, reason: "A folder cannot move into itself or one of its descendants." };
      const containedFolderIds = new Set([folder.id, ...descendants]);
      const containsAnotherSelection = items.some((other) => other !== item && (
        other.kind === "folder" ? containedFolderIds.has(other.id)
          : other.kind === "note" ? containedFolderIds.has(workspace.notes.find((note) => note.id === other.id)?.folderId ?? "")
            : containedFolderIds.has(workspace.files.find((file) => file.id === other.id)?.folderId ?? "")
      ));
      if (containsAnotherSelection) return { valid: false, reason: "Move a folder or one of its contents, not both at once." };
    } else if (item.kind === "note") {
      if (!workspace.notes.some((note) => note.id === item.id)) return { valid: false, reason: "One of the selected notes no longer exists." };
    } else if (!workspace.files.some((file) => file.id === item.id)) return { valid: false, reason: "One of the selected files no longer exists." };
  }
  return { valid: true, items };
}

/** Moves a validated selection as one state transition, preserving all stable IDs and links. */
export function moveWorkspaceItems(workspace: WorkspaceDocument, refs: WorkspaceItemRef[], destinationFolderId: string): WorkspaceDocument {
  const validation = validateWorkspaceMove(workspace, refs, destinationFolderId);
  if (!validation.valid) return workspace;
  const folderIds = new Set(validation.items.filter((item) => item.kind === "folder").map((item) => item.id));
  const noteIds = new Set(validation.items.filter((item) => item.kind === "note").map((item) => item.id));
  const fileIds = new Set(validation.items.filter((item) => item.kind === "file").map((item) => item.id));
  const changed = workspace.folders.some((folder) => folderIds.has(folder.id) && folder.parentId !== destinationFolderId)
    || workspace.notes.some((note) => noteIds.has(note.id) && note.folderId !== destinationFolderId)
    || workspace.files.some((file) => fileIds.has(file.id) && file.folderId !== destinationFolderId);
  if (!changed) return workspace;
  const timestamp = now();
  return {
    ...workspace,
    updatedAt: timestamp,
    folders: workspace.folders.map((folder) => folderIds.has(folder.id) ? { ...folder, parentId: destinationFolderId } : folder),
    notes: workspace.notes.map((note) => noteIds.has(note.id) ? { ...note, folderId: destinationFolderId, updatedAt: timestamp } : note),
    files: workspace.files.map((file) => fileIds.has(file.id) ? { ...file, folderId: destinationFolderId, updatedAt: timestamp } : file),
  };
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
  if (!root || root.systemRole) return workspace;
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
  const pages = renumberOrdinalPageTitles([...note.pages, page]);
  return { note: { ...note, pages, updatedAt: now() }, page: pages.find((candidate) => candidate.id === page.id)! };
}

const clonePageLayoutWithIds = (page: Page, title: string): Page => ({
  ...structuredClone(page),
  // A copied page keeps the complete surface that produced it. This includes
  // both code-native page styles and imported PNG/PDF template metadata.
  template: page.template,
  backgroundAssetId: page.backgroundAssetId,
  backgroundMime: page.backgroundMime,
  backgroundPageNumber: page.backgroundPageNumber,
  backgroundWidth: page.backgroundWidth,
  backgroundHeight: page.backgroundHeight,
  notebookTemplateId: page.notebookTemplateId,
  templateContentReset: page.templateContentReset,
  id: createId("page"), title,
  blocks: page.blocks
    .filter((block) => block.type === "text")
    .map((block) => ({
      ...structuredClone(block),
      id: createId("block"),
      html: block.kind === "title" ? block.html : "<div><br></div>",
    })),
  strokes: [],
  attachments: [],
  regions: [],
});

export function duplicatePage(note: Note, pageId: string): { note: Note; page?: Page } {
  const index = note.pages.findIndex((page) => page.id === pageId);
  if (index < 0) return { note };
  const page = clonePageLayoutWithIds(note.pages[index], `Page ${index + 2}`);
  const pages = [...note.pages];
  pages.splice(index + 1, 0, page);
  const renumberedPages = renumberOrdinalPageTitles(pages);
  return { note: { ...note, pages: renumberedPages, updatedAt: now() }, page: renumberedPages.find((candidate) => candidate.id === page.id)! };
}

export function reorderPage(note: Note, pageId: string, toIndex: number): Note {
  const fromIndex = note.pages.findIndex((page) => page.id === pageId);
  if (fromIndex < 0) return note;
  const pages = [...note.pages];
  const [page] = pages.splice(fromIndex, 1);
  pages.splice(Math.max(0, Math.min(toIndex, pages.length)), 0, page);
  return { ...note, pages: renumberOrdinalPageTitles(pages), updatedAt: now() };
}

export function trashPage(workspace: WorkspaceDocument, noteId: string, pageId: string): WorkspaceDocument {
  const note = workspace.notes.find((candidate) => candidate.id === noteId);
  if (!note || note.pages.length <= 1) return workspace;
  const index = note.pages.findIndex((page) => page.id === pageId);
  if (index < 0) return workspace;
  const page = note.pages[index];
  const remainingPages = renumberOrdinalPageTitles(note.pages.filter((item) => item.id !== pageId));
  return {
    ...workspace, updatedAt: now(),
    notes: workspace.notes.map((candidate) => candidate.id === noteId ? { ...candidate, pages: remainingPages, updatedAt: now() } : candidate),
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

/** Trash a selected explorer set as one state transition, preserving each item's existing restore semantics. */
export function trashWorkspaceItems(workspace: WorkspaceDocument, refs: WorkspaceItemRef[]): WorkspaceDocument {
  const items = [...new Map(refs.map((ref) => [itemKey(ref), ref])).values()];
  // Folders must be processed first so a selected folder owns its descendants
  // in one folder-trash payload instead of leaving duplicate child entries.
  const ordered = [
    ...items.filter((item) => item.kind === "folder"),
    ...items.filter((item) => item.kind === "note"),
    ...items.filter((item) => item.kind === "file"),
  ];
  return ordered.reduce((current, item) => {
    if (item.kind === "folder") return trashFolder(current, item.id);
    if (item.kind === "note") return trashNote(current, item.id);
    return trashFile(current, item.id);
  }, workspace);
}

export function restoreTrashItem(workspace: WorkspaceDocument, trashId: string): WorkspaceDocument {
  const item = workspace.trash.find((candidate) => candidate.id === trashId);
  if (!item) return workspace;
  let notes = workspace.notes;
  let folders = workspace.folders;
  if (item.kind === "note") {
    notes = [...notes];
    notes.splice(Math.max(0, Math.min(item.index ?? notes.length, notes.length)), 0, renumberNotePages(item.data as Note));
  } else if (item.kind === "page") {
    notes = notes.map((note) => {
      if (note.id !== item.parentId) return note;
      const pages = [...note.pages];
      pages.splice(Math.max(0, Math.min(item.index ?? pages.length, pages.length)), 0, item.data as Page);
      return { ...note, pages: renumberOrdinalPageTitles(pages), updatedAt: now() };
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
      notes = [...notes, ...payload.notes.map(renumberNotePages)];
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

type ResolvedLinkEndpoint = { noteId: string; pageId?: string };
type ResolvedLinkEdge = {
  link: LinkRecord;
  source: ResolvedLinkEndpoint;
  target: ResolvedLinkEndpoint;
  parallelLinks: LinkRecord[];
};
type LinkedPathCandidate = { noteIds: string[]; edges: ResolvedLinkEdge[]; targetSpecificity: number; cycleCut: boolean };

const MAX_LINK_PATHS = 8;
const MAX_LINK_PATH_STEPS = 64;
const MAX_LINK_PATH_EXPANSIONS = 2048;

const endpointOwnershipIndex = (workspace: WorkspaceDocument) => {
  const owners = new Map<string, ResolvedLinkEndpoint>();
  const notesById = new Map(workspace.notes.map((note) => [note.id, note]));
  const register = (kind: ObjectKind, id: string, noteId: string, pageId?: string) => owners.set(`${kind}:${id}`, { noteId, pageId });
  workspace.notes.forEach((note) => {
    register("note", note.id, note.id, note.pages[0]?.id);
    note.pages.forEach((page) => {
      register("page", page.id, note.id, page.id);
      page.blocks.forEach((block) => register(block.type, block.id, note.id, page.id));
      page.strokes.forEach((stroke) => register("stroke", stroke.id, note.id, page.id));
      page.regions.forEach((region) => register("region", region.id, note.id, page.id));
      page.attachments.forEach((attachment) => register(attachment.mime === "application/pdf" ? "pdf" : "image", attachment.id, note.id, page.id));
    });
  });
  workspace.files.forEach((file) => {
    if (file.noteId && notesById.has(file.noteId)) register("file", file.id, file.noteId, file.pageId);
  });
  return { owners, notesById };
};

const resolveLinkEndpoint = (ref: ObjectRef, owners: Map<string, ResolvedLinkEndpoint>, notesById: Map<string, Note>): ResolvedLinkEndpoint | undefined => {
  if (ref.noteId && notesById.has(ref.noteId)) {
    const note = notesById.get(ref.noteId)!;
    return { noteId: ref.noteId, pageId: note.pages.some((page) => page.id === ref.pageId) ? ref.pageId : undefined };
  }
  return owners.get(`${ref.kind}:${ref.id}`);
};

const targetMatchSpecificity = (edge: ResolvedLinkEdge | undefined, targetPageId?: string) => {
  if (!edge || !targetPageId) return 0;
  if (edge.target.pageId === targetPageId) return 2;
  return edge.link.target.kind === "note" ? 1 : 0;
};

const candidateRank = (candidate: LinkedPathCandidate) => candidate.edges.map((edge) => `${edge.link.createdAt}\u0000${edge.link.id}`).join("\u0001");

const compareLinkedPathCandidates = (left: LinkedPathCandidate, right: LinkedPathCandidate) => {
  if (left.targetSpecificity !== right.targetSpecificity) return right.targetSpecificity - left.targetSpecificity;
  const leftRepeats = left.noteIds.length - new Set(left.noteIds).size;
  const rightRepeats = right.noteIds.length - new Set(right.noteIds).size;
  if (leftRepeats !== rightRepeats) return leftRepeats - rightRepeats;
  if (left.noteIds.length !== right.noteIds.length) return right.noteIds.length - left.noteIds.length;
  const noteRank = left.noteIds.join("\u0000").localeCompare(right.noteIds.join("\u0000"));
  return noteRank || candidateRank(left).localeCompare(candidateRank(right));
};

/**
 * Derive bounded, ranked directed note chains that lead to a destination.
 *
 * The saved link table is authoritative; visit history is deliberately ignored.
 * The primary path is exact-page-aware, context-rich, deterministic, and never
 * repeats a note. Alternate paths expose real branches, grouped parallel links,
 * and at most one explicitly marked cycle revisit per note. Hard path, step,
 * and expansion limits keep dense or cyclic workspaces responsive.
 */
export function linkedNotePathsFor(workspace: WorkspaceDocument, targetNoteId: string, targetPageId?: string): LinkedNotePathsResult {
  const { owners, notesById } = endpointOwnershipIndex(workspace);
  const target = notesById.get(targetNoteId);
  const emptyPath: LinkedNotePath = { id: targetNoteId, steps: [], targetMatch: "none", repeatedNoteIds: [], cycleCut: false, rootNoteId: targetNoteId };
  if (!target) return { primary: emptyPath, alternatives: [], candidateCount: 0, alternativesTruncated: false };

  const parallelGroups = new Map<string, ResolvedLinkEdge[]>();
  workspace.links.forEach((link) => {
    if (link.broken) return;
    const source = resolveLinkEndpoint(link.source, owners, notesById);
    const destination = resolveLinkEndpoint(link.target, owners, notesById);
    if (!source || !destination || source.noteId === destination.noteId) return;
    const targetKey = link.target.kind === "note" && !link.target.pageId ? "note" : destination.pageId ?? "page-unknown";
    const groupKey = `${source.noteId}:${source.pageId ?? "note"}->${destination.noteId}:${targetKey}`;
    parallelGroups.set(groupKey, [...(parallelGroups.get(groupKey) ?? []), { link, source, target: destination, parallelLinks: [link] }]);
  });
  const incoming = new Map<string, ResolvedLinkEdge[]>();
  parallelGroups.forEach((group) => {
    const sorted = [...group].sort((left, right) => {
      const specificity = targetMatchSpecificity(right, targetPageId) - targetMatchSpecificity(left, targetPageId);
      return specificity || left.link.createdAt.localeCompare(right.link.createdAt) || left.link.id.localeCompare(right.link.id);
    });
    const representative = { ...sorted[0], parallelLinks: sorted.map((edge) => edge.link) };
    incoming.set(representative.target.noteId, [...(incoming.get(representative.target.noteId) ?? []), representative]);
  });
  incoming.forEach((edges) => edges.sort((left, right) => left.source.noteId.localeCompare(right.source.noteId) || left.link.createdAt.localeCompare(right.link.createdAt) || left.link.id.localeCompare(right.link.id)));

  const candidates: LinkedPathCandidate[] = [];
  const candidateKeys = new Set<string>();
  let expansions = 0;
  let searchTruncated = false;
  const record = (reverseEdges: ResolvedLinkEdge[], cycleCut: boolean) => {
    const edges = [...reverseEdges].reverse();
    const noteIds = edges.length ? [edges[0].source.noteId, ...edges.map((edge) => edge.target.noteId)] : [targetNoteId];
    const key = `${noteIds.join(">")}::${edges.map((edge) => edge.link.id).join(">")}`;
    if (candidateKeys.has(key)) return;
    candidateKeys.add(key);
    candidates.push({ noteIds, edges, targetSpecificity: targetMatchSpecificity(edges.at(-1), targetPageId), cycleCut });
  };
  const walk = (noteId: string, reverseEdges: ResolvedLinkEdge[], occurrences: Map<string, number>, cycleCut: boolean) => {
    if (expansions >= MAX_LINK_PATH_EXPANSIONS || candidates.length >= MAX_LINK_PATHS * 8) { searchTruncated = true; return; }
    expansions += 1;
    const edges = incoming.get(noteId) ?? [];
    const fresh = edges.filter((edge) => !occurrences.has(edge.source.noteId));
    const revisits = edges.filter((edge) => occurrences.get(edge.source.noteId) === 1);
    const blocked = edges.some((edge) => (occurrences.get(edge.source.noteId) ?? 0) >= 2);
    if (!fresh.length || reverseEdges.length >= MAX_LINK_PATH_STEPS - 1) record(reverseEdges, cycleCut || revisits.length > 0 || blocked);
    if (reverseEdges.length >= MAX_LINK_PATH_STEPS - 1) { searchTruncated = true; return; }
    [...fresh, ...revisits].forEach((edge) => {
      if (expansions >= MAX_LINK_PATH_EXPANSIONS || candidates.length >= MAX_LINK_PATHS * 8) { searchTruncated = true; return; }
      const nextOccurrences = new Map(occurrences);
      const prior = nextOccurrences.get(edge.source.noteId) ?? 0;
      nextOccurrences.set(edge.source.noteId, prior + 1);
      walk(edge.source.noteId, [...reverseEdges, edge], nextOccurrences, cycleCut || prior > 0);
    });
  };
  walk(targetNoteId, [], new Map([[targetNoteId, 1]]), false);
  if (!candidates.length) record([], false);
  candidates.sort(compareLinkedPathCandidates);

  const toPath = (candidate: LinkedPathCandidate): LinkedNotePath => {
    const occurrenceCounts = new Map<string, number>();
    const totalOccurrences = candidate.noteIds.reduce((counts, noteId) => counts.set(noteId, (counts.get(noteId) ?? 0) + 1), new Map<string, number>());
    const repeatedNoteIds = [...totalOccurrences].filter(([, count]) => count > 1).map(([noteId]) => noteId);
    const steps = candidate.noteIds.map((noteId, index): LinkedNotePathStep => {
      const note = notesById.get(noteId)!;
      const sourcePageId = candidate.edges[index]?.source.pageId;
      const pageId = index === candidate.noteIds.length - 1
        ? (note.pages.some((page) => page.id === targetPageId) ? targetPageId! : note.pages[0]?.id ?? "")
        : (note.pages.some((page) => page.id === sourcePageId) ? sourcePageId! : note.pages[0]?.id ?? "");
      const occurrence = (occurrenceCounts.get(noteId) ?? 0) + 1;
      occurrenceCounts.set(noteId, occurrence);
      const incomingEdge = index ? candidate.edges[index - 1] : undefined;
      return {
        noteId,
        pageId,
        viaLinkId: incomingEdge?.link.id,
        viaLinkIds: incomingEdge?.parallelLinks.map((link) => link.id),
        occurrence,
        repeated: occurrence > 1,
        viaSourceKind: incomingEdge?.link.source.kind,
        viaTargetKind: incomingEdge?.link.target.kind,
      };
    });
    const targetMatch = candidate.targetSpecificity === 2 ? "exact-page" : candidate.targetSpecificity === 1 ? "note-generic" : "none";
    return { id: candidate.edges.map((edge) => edge.link.id).join(">") || targetNoteId, steps, targetMatch, repeatedNoteIds, cycleCut: candidate.cycleCut, rootNoteId: candidate.noteIds[0] };
  };
  const paths = candidates.slice(0, MAX_LINK_PATHS).map(toPath);
  return {
    primary: paths[0] ?? { ...emptyPath, steps: [{ noteId: targetNoteId, pageId: targetPageId ?? target.pages[0]?.id ?? "", occurrence: 1, repeated: false }] },
    alternatives: paths.slice(1),
    candidateCount: paths.length,
    alternativesTruncated: searchTruncated || candidates.length > MAX_LINK_PATHS,
  };
}

export function linkedNotePathFor(workspace: WorkspaceDocument, targetNoteId: string, targetPageId?: string): LinkedNotePathStep[] {
  return linkedNotePathsFor(workspace, targetNoteId, targetPageId).primary.steps;
}

export const outgoingFor = (workspace: WorkspaceDocument, source: ObjectRef) => workspace.links.filter((link) => (
  link.source.id === source.id || (source.kind === "note" && link.source.noteId === source.id) || (source.kind === "page" && link.source.pageId === source.id)
));

/** Returns links authored directly from an object without note/page descendant aggregation. */
export const directOutgoingFor = (workspace: WorkspaceDocument, source: ObjectRef) => workspace.links.filter((link) => (
  link.source.kind === source.kind && link.source.id === source.id
));

export function unwrapInlineLink(html: string, sourceId: string) {
  const escapedId = sourceId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const anchor = new RegExp(`<a\\b(?=[^>]*\\bdata-source-id=(["'])${escapedId}\\1)[^>]*>([\\s\\S]*?)<\\/a>`, "gi");
  return html.replace(anchor, "$2");
}

/** Remove only the connection while preserving the material that carried it. */
export function unlinkWorkspaceLink(workspace: WorkspaceDocument, linkId: string): WorkspaceDocument {
  const link = workspace.links.find((candidate) => candidate.id === linkId);
  if (!link) return workspace;
  return {
    ...workspace,
    updatedAt: now(),
    links: workspace.links.filter((candidate) => candidate.id !== linkId),
    notes: workspace.notes.map((note) => note.originLinkId === linkId ? { ...note, originLinkId: null } : note).map((note) => link.source.noteId && note.id !== link.source.noteId ? note : ({
      ...note,
      pages: note.pages.map((page) => link.source.pageId && page.id !== link.source.pageId ? page : ({
        ...page,
        blocks: page.blocks.map((block) => ({ ...block, html: unwrapInlineLink(block.html, link.source.id) })),
        regions: page.regions.filter((region) => region.linkId !== linkId),
      })),
    })),
  };
}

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
