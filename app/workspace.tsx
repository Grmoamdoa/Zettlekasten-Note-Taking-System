"use client";

import {
  ArchiveRestore, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, BoxSelect, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Clock3, Copy, Download, FilePlus2, FileStack, FileText, Folder, FolderOpen,
  FolderInput, FolderPlus, GripVertical, Highlighter, Image as ImageIcon, LayoutGrid, Link2, ListTree,
  LayoutDashboard, Maximize2, Menu, Minimize2, MoreHorizontal, MousePointer2, PanelLeftClose, PenLine, Pin, Plus, Redo2,
  RotateCw, Search, Settings2, Shapes, Sparkles, StickyNote, Trash2, Type, Undo2,
  Upload, X, ZoomIn, ZoomOut,
} from "lucide-react";
import {
  PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent, useCallback, useEffect, useMemo, useRef, useState,
} from "react";
import { PdfPreview } from "./pdf-preview";
import { RichTextBlock, InlineLinkTarget, sanitizeRichText } from "./rich-text-block";
import { contiguousHitTextSlices, expandHitIndexesToWholeWords, rectangularTextWrapExclusions } from "./text-layout";
import { pointInPolygon, polylineIntersectsPolygon } from "./geometry";
import { starterWorkspace } from "./starter-workspace";
import {
  addNotebookTemplate, applyNotebookTemplate, Attachment, backlinksFor, commitHistory, createEmptyNote, createFolder, createHistory, createId,
  createPage as createModelPage, directOutgoingFor, duplicatePage as duplicateModelPage, folderPath, getFolderName,
  getDefaultFolderId, HistoryState, isWorkspaceDocument, ensureWorkspaceDefaults, LinkRecord, migrateLegacyWorkspace, moveFile as moveModelFile,
  moveFolder as moveModelFolder, moveNote, Note, ObjectRef, outgoingFor, Page, PageTemplate, redoHistory,
  deriveLinkedNoteTitle, linkedNotesAwaitingContent, newestNotebookTemplates, NotebookTemplate, removeTrashItem, renameFile, renameFolder, renameNote, reorderPage, restoreTrashItem, stripHtml, TextBlock,
  Transform, trashFile, trashFolder, trashNote, trashPage, undoHistory, unlinkWorkspaceLink,
  FolderTrashPayload, ViewMode, WORKSPACE_SCHEMA_VERSION, WorkspaceDocument, WorkspaceFile,
} from "./workspace-model";
import { AttachmentWrite, createWorkspaceStorage, dataUrlToBlob } from "./workspace-storage";
import { readRectangularWrapPreference, writeRectangularWrapPreference } from "./workspace-preferences";

const shortDateFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
const dateTimeFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

type Tool = "select" | "text" | "draw" | "shape" | "lasso" | "delete";
type SidebarTab = "files" | "pages" | "search";
type InspectorTab = "references" | "properties" | "trash";
type TransformableKind = "text" | "shape" | "image" | "pdf" | "region";
type SelectedObject = ObjectRef & { kind: TransformableKind };
type DeletableObject = SelectedObject | (ObjectRef & { kind: "stroke" });
type LassoPoint = { x: number; y: number };
type LassoSelection = {
  source: ObjectRef;
  text?: { blockId: string; start: number; end: number };
  sourceText?: string;
  selection?: LinkRecord["selection"];
};
type LinkDraft = { source: ObjectRef; selections?: LassoSelection[]; inlineBlockId?: string; repairLinkId?: string; sourceText?: string };
type LinkTraceStep = { noteId: string; pageId: string };
type NoteNavEntry = { kind: "note"; noteId: string; pageId: string; selected?: SelectedObject; fileId?: string; canvas: Note["canvas"]; notebookZoom: number; scrollX: number; scrollY: number; linkTrace: LinkTraceStep[] };
type DirectoryNavEntry = { kind: "directory"; folderId: string | null; selection: ExplorerRef | null; scope: ExplorerScope };
type DashboardNavEntry = { kind: "dashboard" };
type NavEntry = NoteNavEntry | DirectoryNavEntry | DashboardNavEntry;
type TransformGesture = {
  ref: SelectedObject;
  action: "move" | "resize" | "rotate";
  start: { x: number; y: number };
  original: Transform;
};
type NoteDraft = { title: string; folderId: string; mode: ViewMode; template: PageTemplate };
type PendingMaterialImport = { file: File; source: "dashboard" | "note" };
type PdfViewerState = { assetId: string; name: string; page: number; fileId?: string };
type ImageViewerState = { assetId: string; name: string; fileId?: string };
type PdfLinkDestination = { ref: ObjectRef; label: string; assetId: string; page: number; pageCount?: number };
type LinkPeekState = { target: ObjectRef; pinned: boolean; x: number; y: number };
type LinkPeekFrame = { width: number; height: number; right: number; bottom: number };
type LinkPeekResize = LinkPeekFrame & { startX: number; startY: number };
type FormatToolbarPosition = { x: number; y: number };
type ExplorerRef = { kind: "folder" | "note" | "file"; id: string };
type ExplorerRename = ExplorerRef & { value: string };
type ExplorerView = "icons" | "list";
type ExplorerScope = "all" | "notes" | "files" | "recent";

const legacyExtraction = async (legacy: unknown) => {
  const clone = structuredClone(legacy) as { notes?: Array<{ pages?: Array<Record<string, unknown>> }> };
  const attachments: AttachmentWrite[] = [];
  for (const note of clone.notes ?? []) {
    for (const page of note.pages ?? []) {
      for (const item of (Array.isArray(page.attachments) ? page.attachments : []) as Array<Record<string, unknown>>) {
        if (typeof item.dataUrl !== "string") continue;
        const id = String(item.id || createId("asset"));
        const blob = dataUrlToBlob(item.dataUrl);
        attachments.push({ id, blob, name: String(item.name || id), mime: String(item.mime || blob.type) });
        item.assetId = id;
        item.size = blob.size;
        delete item.dataUrl;
      }
      if (typeof page.background === "string") {
        const id = createId("background");
        const blob = dataUrlToBlob(page.background);
        attachments.push({ id, blob, name: "Page template", mime: blob.type });
        page.backgroundAssetId = id;
        delete page.background;
      }
    }
  }
  return { workspace: migrateLegacyWorkspace(clone), attachments };
};

const storage = createWorkspaceStorage<WorkspaceDocument>({
  schemaVersion: WORKSPACE_SCHEMA_VERSION,
  validate: isWorkspaceDocument,
  migrations: [{ from: 1, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateLegacyWorkspace }],
  extractLegacyWorkspace: legacyExtraction,
});

const toolItems: { id: Tool; label: string; icon: typeof MousePointer2; key: string }[] = [
  { id: "select", label: "Select", icon: MousePointer2, key: "V" },
  { id: "text", label: "Text", icon: Type, key: "T" },
  { id: "draw", label: "Draw", icon: PenLine, key: "D" },
  { id: "shape", label: "Shape", icon: Shapes, key: "S" },
  { id: "lasso", label: "Lasso link", icon: BoxSelect, key: "L" },
  { id: "delete", label: "Delete", icon: Trash2, key: "X" },
];

const currentFormatState = (editor?: HTMLElement | null) => {
  const selection = window.getSelection();
  const anchor = selection?.anchorNode;
  const anchorElement = anchor instanceof HTMLElement ? anchor : anchor?.parentElement;
  const fontSize = editor && anchorElement && editor.contains(anchorElement)
    ? Number.parseFloat(window.getComputedStyle(anchorElement).fontSize)
    : undefined;
  return {
    bold: typeof document.queryCommandState === "function" && document.queryCommandState("bold"),
    italic: typeof document.queryCommandState === "function" && document.queryCommandState("italic"),
    underline: typeof document.queryCommandState === "function" && document.queryCommandState("underline"),
    fontSize: Number.isFinite(fontSize) ? fontSize : undefined,
  };
};

const normalizedSelectionText = (value?: string | null) => (value ?? "").replace(/\s+/g, " ").trim();

const rangeIsInsideEditor = (range: Range, editor: HTMLElement) => editor.contains(range.startContainer)
  && editor.contains(range.endContainer);

const nonEmptyRangeBelongsToEditor = (range: Range, editor: HTMLElement) => !range.collapsed
  && rangeIsInsideEditor(range, editor);

const fontStack = (font: string) => font === "Monospace"
  ? "var(--font-geist-mono), monospace"
  : font === "Source Serif 4"
    ? '"Source Serif 4", Georgia, "Times New Roman", serif'
    : font === "Georgia"
      ? 'Georgia, "Times New Roman", serif'
      : "var(--font-geist-sans), Inter, sans-serif";

const defaultBlockFontSize = (kind: TextBlock["kind"]) => kind === "title" ? 54 : kind === "body" ? 24 : 17;

const objectTransform = (page: Page, ref: SelectedObject): Transform | undefined => {
  if (ref.kind === "text" || ref.kind === "shape") return page.blocks.find((item) => item.id === ref.id);
  if (ref.kind === "image" || ref.kind === "pdf") return page.attachments.find((item) => item.id === ref.id);
  return page.regions.find((item) => item.id === ref.id);
};

const lassoBounds = (points: LassoPoint[]): Transform => {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x, y,
    width: Math.max(1, Math.max(...xs) - x),
    height: Math.max(1, Math.max(...ys) - y),
    rotation: 0,
  };
};

const regionPoints = (region: Page["regions"][number]): LassoPoint[] => region.points?.length
  ? region.points
  : [
      { x: region.x, y: region.y },
      { x: region.x + region.width, y: region.y },
      { x: region.x + region.width, y: region.y + region.height },
      { x: region.x, y: region.y + region.height },
    ];

const localPolygon = (points: LassoPoint[], bounds: Transform) => points
  .map((point) => `${(((point.x - bounds.x) / bounds.width) * 100).toFixed(2)}% ${(((point.y - bounds.y) / bounds.height) * 100).toFixed(2)}%`)
  .join(", ");

const polygonsIntersect = (first: LassoPoint[], second: LassoPoint[]) => first.some((point) => pointInPolygon(point, second))
  || second.some((point) => pointInPolygon(point, first))
  || polylineIntersectsPolygon([...first, first[0]], second);

const polygonSelectsTransform = (polygon: LassoPoint[], transform: Transform) => {
  const center = { x: transform.x + transform.width / 2, y: transform.y + transform.height / 2 };
  const radians = transform.rotation * Math.PI / 180;
  const corners = [
    { x: transform.x, y: transform.y },
    { x: transform.x + transform.width, y: transform.y },
    { x: transform.x + transform.width, y: transform.y + transform.height },
    { x: transform.x, y: transform.y + transform.height },
  ].map((point) => ({
    x: center.x + (point.x - center.x) * Math.cos(radians) - (point.y - center.y) * Math.sin(radians),
    y: center.y + (point.x - center.x) * Math.sin(radians) + (point.y - center.y) * Math.cos(radians),
  }));
  return polygonsIntersect(corners, polygon);
};

const makeInlineAnchor = (target: ObjectRef, sourceId: string) => {
  const anchor = document.createElement("a");
  anchor.href = "#";
  anchor.dataset.noteId = target.noteId ?? target.id;
  if (target.pageId) anchor.dataset.pageId = target.pageId;
  if (target.pdfPage) anchor.dataset.pdfPage = String(target.pdfPage);
  if (!["workspace", "folder", "note", "page"].includes(target.kind)) anchor.dataset.objectId = target.id;
  anchor.dataset.sourceId = sourceId;
  anchor.dataset.targetKind = target.kind;
  anchor.className = "inline-deep-link";
  return anchor;
};

const linkTextSlices = (html: string, slices: LassoSelection[], target: ObjectRef) => {
  const container = document.createElement("div");
  container.innerHTML = html;
  const textSlices = slices.filter((selection) => selection.text).sort((a, b) => b.text!.start - a.text!.start);
  textSlices.forEach((selection) => {
    const slice = selection.text!;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let cursor = 0;
    let startNode: Text | null = null;
    let endNode: Text | null = null;
    let startOffset = 0;
    let endOffset = 0;
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const next = cursor + node.data.length;
      if (!startNode && slice.start >= cursor && slice.start <= next) {
        startNode = node;
        startOffset = Math.max(0, slice.start - cursor);
      }
      if (slice.end >= cursor && slice.end <= next) {
        endNode = node;
        endOffset = Math.max(0, slice.end - cursor);
        break;
      }
      cursor = next;
    }
    if (!startNode || !endNode || (startNode === endNode && startOffset === endOffset)) return;
    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    const anchor = makeInlineAnchor(target, selection.source.id);
    try {
      range.surroundContents(anchor);
    } catch {
      anchor.appendChild(range.extractContents());
      range.insertNode(anchor);
    }
  });
  return container.innerHTML;
};

/** Rebuild precise inline anchors from durable range metadata if authored HTML lost them. */
export const renderDurableTextLinks = (html: string, blockId: string, links: LinkRecord[]) => links.reduce((currentHtml, link) => {
  if (link.broken || link.selection?.kind !== "text-range" || link.selection.blockId !== blockId) return currentHtml;
  if (currentHtml.includes(`data-source-id="${link.source.id}"`) || currentHtml.includes(`data-source-id='${link.source.id}'`)) return currentHtml;
  return linkTextSlices(currentHtml, [{ source: link.source, text: { blockId, start: link.selection.start, end: link.selection.end } }], link.target);
}, html);

function DrawingLayer({ strokes, links, highlightedId, deleteMode, onDelete, onLinkActivate, onLinkPressStart, onLinkPressEnd, onLinkPreview }: {
  strokes: Page["strokes"];
  links: LinkRecord[];
  highlightedId?: string;
  deleteMode?: boolean;
  onDelete?: (id: string) => void;
  onLinkActivate: (target: ObjectRef) => void;
  onLinkPressStart?: (target: ObjectRef, position: { x: number; y: number }) => void;
  onLinkPressEnd?: () => void;
  onLinkPreview?: (target: ObjectRef) => void;
}) {
  const hasLinkedStrokes = strokes.some((stroke) => links.some((link) => link.source.kind === "stroke" && link.source.id === stroke.id && !link.broken));
  return (
    <svg className={`drawing-layer ${hasLinkedStrokes ? "has-links" : ""}`} width="1" height="1" role={hasLinkedStrokes || deleteMode ? "group" : undefined} aria-label={hasLinkedStrokes || deleteMode ? "Drawings on this page" : undefined} aria-hidden={hasLinkedStrokes || deleteMode ? undefined : true}>
      {strokes.map((stroke) => {
        const strokeLinks = links.filter((candidate) => candidate.source.kind === "stroke" && candidate.source.id === stroke.id && !candidate.broken);
        const points = stroke.points.map((point) => `${point.x},${point.y}`).join(" ");
        return <g key={stroke.id} className={highlightedId === stroke.id ? "highlighted-stroke" : ""}>
          <polyline
            className="drawing-stroke"
            points={points}
            fill="none"
            stroke={stroke.color}
            strokeWidth={stroke.size}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {deleteMode && <polyline className="delete-stroke-target" points={points} fill="none" stroke="transparent" strokeWidth={Math.max(14, stroke.size + 10)} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); onDelete?.(stroke.id); }} />}
          {!deleteMode && strokeLinks.map((link) => {
            const clipId = `stroke-link-${link.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
            const clipPath = link.selection?.kind === "stroke-polygon" ? `url(#${clipId})` : undefined;
            return <g
              key={link.id}
              className="linked-stroke"
              role="link"
              tabIndex={0}
              aria-label={`Open linked drawing: ${link.label}`}
              onPointerDown={(event) => { event.stopPropagation(); onLinkPressStart?.(link.target, { x: event.clientX, y: event.clientY }); }}
              onPointerUp={onLinkPressEnd}
              onPointerCancel={onLinkPressEnd}
              onClick={(event) => { event.stopPropagation(); onLinkActivate(link.target); }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); onLinkPreview?.(link.target); }
                else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onLinkActivate(link.target); }
              }}
            >
              {link.selection?.kind === "stroke-polygon" && <defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse"><polygon points={link.selection.points.map((point) => `${point.x},${point.y}`).join(" ")} /></clipPath></defs>}
              <polyline className="linked-stroke-overlay" clipPath={clipPath} points={points} fill="none" strokeWidth={stroke.size} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <polyline className="stroke-link-target" clipPath={clipPath} points={points} fill="none" stroke="transparent" strokeWidth={Math.max(14, stroke.size + 10)} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>;
          })}
        </g>;
      })}
    </svg>
  );
}

function ModelFocusPreview({ workspace, target, assetUrls, label }: {
  workspace: WorkspaceDocument;
  target: ObjectRef;
  assetUrls: Record<string, string>;
  label: string;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [previewSize, setPreviewSize] = useState({ width: 336, height: 210 });
  useEffect(() => {
    const preview = previewRef.current;
    if (!preview || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.height) setPreviewSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(preview);
    return () => observer.disconnect();
  }, [target.id, target.kind]);
  if (target.kind === "folder") {
    const folder = workspace.folders.find((item) => item.id === target.id);
    const children = workspace.folders.filter((item) => item.parentId === target.id).slice(0, 3);
    const notes = workspace.notes.filter((item) => item.folderId === target.id).slice(0, 5);
    const files = workspace.files.filter((item) => item.folderId === target.id).slice(0, 5);
    return <div ref={previewRef} className="model-focus-preview folder-focus-preview" role="img" aria-label={`Preview of ${label}`}>
      <FolderOpen size={58} />
      <div>{[...children.map((item) => item.name), ...notes.map((item) => item.title), ...files.map((item) => item.name)].slice(0, 6).map((name) => <span key={name}><FileText size={12} />{name}</span>)}</div>
      {!folder && <FileStack size={34} />}
    </div>;
  }
  if (target.kind === "file") {
    const file = workspace.files.find((item) => item.id === target.id);
    return <div ref={previewRef} className="model-focus-preview file-focus-preview" role="img" aria-label={`Preview of ${label}`}>
      {file?.mime.startsWith("image/") && assetUrls[file.assetId]
        ? <div className="link-peek-image" style={{ backgroundImage: `url(${assetUrls[file.assetId]})` }} />
        : <><FileStack size={68} /><span>{file?.mime.split("/")[1]?.toUpperCase() ?? "FILE"}</span></>}
    </div>;
  }
  const note = workspace.notes.find((item) => item.id === (target.noteId ?? (target.kind === "note" ? target.id : undefined)));
  const page = note?.pages.find((item) => item.id === (target.pageId ?? (target.kind === "page" ? target.id : undefined))) ?? note?.pages[0];
  if (!note || !page) return <div ref={previewRef} className="model-focus-preview file-focus-preview" role="img" aria-label={`Preview unavailable for ${label}`}><FileText size={68} /></div>;
  const focus = [...page.blocks, ...page.attachments, ...page.regions].find((item) => item.id === target.id);
  const stroke = page.strokes.find((item) => item.id === target.id);
  const strokeBounds = stroke?.points.length ? lassoBounds(stroke.points) : undefined;
  const subject = focus ?? strokeBounds;
  const scale = subject
    ? Math.min(2.5, previewSize.width * .82 / Math.max(120, subject.width), previewSize.height * .74 / Math.max(80, subject.height))
    : previewSize.width / 820;
  const x = subject ? previewSize.width / 2 - (subject.x + subject.width / 2) * scale : 0;
  const y = subject ? previewSize.height / 2 - (subject.y + subject.height / 2) * scale : 0;
  return <div ref={previewRef} className={`model-focus-preview page-focus-preview ${subject ? "object-focus-preview" : "whole-page-focus-preview"}`} role="img" aria-label={`Preview of ${label}`}>
    {!subject && <span className="focus-preview-scroll-extent" aria-hidden="true" style={{ width: 820 * scale, height: 1060 * scale }} />}
    <div className={`focus-preview-page template-${page.template}`} style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}>
      {page.blocks.map((block) => <div key={block.id} className={`focus-preview-block ${block.id === target.id ? "focused" : ""}`} style={{ left: block.x, top: block.y, width: block.width, height: block.height, transform: `rotate(${block.rotation}deg)`, fontFamily: fontStack(block.fontFamily ?? note.font), fontSize: block.fontSize, lineHeight: block.lineHeight ?? note.lineHeight }} dangerouslySetInnerHTML={{ __html: block.html }} />)}
      <svg viewBox="0 0 820 1060" aria-hidden="true">{page.strokes.map((item) => <polyline key={item.id} points={item.points.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke={item.id === target.id ? "var(--link)" : item.color} strokeWidth={item.size} strokeLinecap="round" strokeLinejoin="round" />)}</svg>
      {page.attachments.map((attachment) => <div key={attachment.id} className={`focus-preview-attachment ${attachment.id === target.id ? "focused" : ""}`} style={{ left: attachment.x, top: attachment.y, width: attachment.width, height: attachment.height, transform: `rotate(${attachment.rotation}deg)`, backgroundImage: attachment.mime.startsWith("image/") && assetUrls[attachment.assetId] ? `url(${assetUrls[attachment.assetId]})` : undefined }}>{attachment.mime === "application/pdf" && <FileText size={48} />}</div>)}
    </div>
  </div>;
}

function TransformHandles({ onResize, onRotate }: {
  onResize: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onRotate: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <>
      <button className="rotate-handle" aria-label="Rotate selected object" onPointerDown={onRotate}><RotateCw size={12} /></button>
      <button className="resize-handle" aria-label="Resize selected object" onPointerDown={onResize} />
    </>
  );
}

export function Workspace() {
  const [history, setHistory] = useState<HistoryState<WorkspaceDocument>>(() => createHistory(starterWorkspace));
  const historyRef = useRef(history);
  useEffect(() => { historyRef.current = history; }, [history]);
  const workspace = history.present;
  const [ready, setReady] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(true);
  const [fileSystemOpen, setFileSystemOpen] = useState(false);
  const [fileSystemFolderId, setFileSystemFolderId] = useState<string | null>(null);
  const [fileSystemView, setFileSystemView] = useState<ExplorerView>("icons");
  const [fileSystemScope, setFileSystemScope] = useState<ExplorerScope>("all");
  const [fileSystemSearch, setFileSystemSearch] = useState("");
  const [fileSystemSort, setFileSystemSort] = useState<"name" | "updated">("name");
  const [activeNoteId, setActiveNoteId] = useState("systems-note");
  const [activePageId, setActivePageId] = useState("systems-1");
  const [selected, setSelected] = useState<SelectedObject | undefined>();
  const [activeEditorId, setActiveEditorId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | undefined>();
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("files");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("references");
  const [tool, setTool] = useState<Tool>("select");
  const [searchQuery, setSearchQuery] = useState("");
  const [notebookZoom, setNotebookZoom] = useState(78);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [brushColor, setBrushColor] = useState("#2d4058");
  const [brushSize, setBrushSize] = useState(3);
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null);
  const [linkSearch, setLinkSearch] = useState("");
  const [linkPeek, setLinkPeek] = useState<LinkPeekState | null>(null);
  const [linkPeekExpanded, setLinkPeekExpanded] = useState(false);
  const [linkPeekViewport, setLinkPeekViewport] = useState({ zoom: 1 });
  const [linkPeekFrame, setLinkPeekFrame] = useState<LinkPeekFrame | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<NavEntry[]>([{ kind: "dashboard" }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [linkTrace, setLinkTrace] = useState<LinkTraceStep[]>([]);
  const [navigationTraceOpen, setNavigationTraceOpen] = useState(false);
  const [transformGesture, setTransformGesture] = useState<TransformGesture | null>(null);
  const [drawingStrokeId, setDrawingStrokeId] = useState<string | null>(null);
  const [lassoPoints, setLassoPoints] = useState<LassoPoint[]>([]);
  const [panning, setPanning] = useState<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const assetUrlsRef = useRef<Record<string, string>>({});
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [rectangularTextWrap, setRectangularTextWrap] = useState(readRectangularWrapPreference);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingMaterialImport, setPendingMaterialImport] = useState<PendingMaterialImport | null>(null);
  const [pdfViewer, setPdfViewer] = useState<PdfViewerState | null>(null);
  const [imageViewer, setImageViewer] = useState<ImageViewerState | null>(null);
  const [imageViewerZoom, setImageViewerZoom] = useState(1);
  const [pdfLinkDestination, setPdfLinkDestination] = useState<PdfLinkDestination | null>(null);
  const [focusedFolderId, setFocusedFolderId] = useState<string | null>(null);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(() => new Set(starterWorkspace.folders.map((folder) => folder.id)));
  const [selectedExplorer, setSelectedExplorer] = useState<ExplorerRef | null>(null);
  const [openedFileId, setOpenedFileId] = useState<string | null>(null);
  const [renamingExplorer, setRenamingExplorer] = useState<ExplorerRename | null>(null);
  const [explorerActionMenu, setExplorerActionMenu] = useState<ExplorerRef | null>(null);
  const [draggedExplorer, setDraggedExplorer] = useState<ExplorerRef | null>(null);
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [formatState, setFormatState] = useState({ bold: false, italic: false, underline: false, fontSize: undefined as number | undefined });
  const [formatToolbarCollapsed, setFormatToolbarCollapsed] = useState(false);
  const [formatToolbarPosition, setFormatToolbarPosition] = useState<FormatToolbarPosition | null>(null);
  const [toolRailNear, setToolRailNear] = useState(false);
  const [filmstripNear, setFilmstripNear] = useState(false);
  const [sidebarNear, setSidebarNear] = useState(false);
  const interactionStart = useRef<WorkspaceDocument | null>(null);
  const lassoStart = useRef<LassoPoint | null>(null);
  const activeEditorRef = useRef<HTMLDivElement | null>(null);
  const inlineRangeRef = useRef<Range | null>(null);
  const formattingRangeRef = useRef<Range | null>(null);
  const lastNonEmptyTextRangeRef = useRef<Range | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const notebookScrollRef = useRef<HTMLDivElement>(null);
  const notebookWrapRef = useRef<HTMLDivElement>(null);
  const imageViewerScrollRef = useRef<HTMLDivElement>(null);
  const filmstripPagesRef = useRef<HTMLDivElement>(null);
  const toolRailRef = useRef<HTMLDivElement>(null);
  const filmstripRef = useRef<HTMLDivElement>(null);
  const exportUrlRef = useRef<string | null>(null);
  const stickerInput = useRef<HTMLInputElement>(null);
  const templateInput = useRef<HTMLInputElement>(null);
  const workspaceImportInput = useRef<HTMLInputElement>(null);
  const explorerFileInput = useRef<HTMLInputElement>(null);
  const linkDialogRef = useRef<HTMLDivElement>(null);
  const workspaceMenuButtonRef = useRef<HTMLButtonElement>(null);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const navigationTraceButtonRef = useRef<HTMLButtonElement>(null);
  const navigationTracePopoverRef = useRef<HTMLDivElement>(null);
  const navigationTraceListRef = useRef<HTMLOListElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const linkPeekTimerRef = useRef<number | null>(null);
  const linkPeekRef = useRef<HTMLElement>(null);
  const linkPeekMediaRef = useRef<HTMLDivElement>(null);
  const linkPeekResizeRef = useRef<LinkPeekResize | null>(null);
  const sidebarRevealTimerRef = useRef<number | null>(null);
  const peekWasShownRef = useRef(false);
  const suppressNextLinkActivationRef = useRef(false);
  const formatToolbarDragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);

  useEffect(() => {
    const resizePreview = (event: PointerEvent) => {
      const resize = linkPeekResizeRef.current;
      if (!resize) return;
      const maxWidth = Math.max(320, window.innerWidth - resize.right - 16);
      const maxHeight = Math.max(300, window.innerHeight - resize.bottom - 16);
      setLinkPeekFrame({
        right: resize.right,
        bottom: resize.bottom,
        width: Math.max(320, Math.min(maxWidth, resize.width - (event.clientX - resize.startX))),
        height: Math.max(300, Math.min(maxHeight, resize.height - (event.clientY - resize.startY))),
      });
    };
    const finishResize = () => { linkPeekResizeRef.current = null; };
    window.addEventListener("pointermove", resizePreview);
    window.addEventListener("pointerup", finishResize);
    window.addEventListener("pointercancel", finishResize);
    return () => {
      window.removeEventListener("pointermove", resizePreview);
      window.removeEventListener("pointerup", finishResize);
      window.removeEventListener("pointercancel", finishResize);
    };
  }, []);

  const activeNote = workspace.notes.find((note) => note.id === activeNoteId) ?? workspace.notes[0];
  const activePage = activeNote.pages.find((page) => page.id === activePageId) ?? activeNote.pages[0];

  const applyWorkspace = useCallback((updater: (current: WorkspaceDocument) => WorkspaceDocument, record = true) => {
    setSaveState("saving");
    setHistory((current) => {
      const next = updater(current.present);
      if (next === current.present) return current;
      return record ? commitHistory(current, next) : { ...current, present: next };
    });
  }, []);

  const beginInteraction = useCallback(() => {
    if (!interactionStart.current) interactionStart.current = structuredClone(historyRef.current.present);
  }, []);

  const finishInteraction = useCallback(() => {
    const before = interactionStart.current;
    interactionStart.current = null;
    if (!before) return;
    setHistory((current) => ({ past: [...current.past, before].slice(-80), present: current.present, future: [] }));
  }, []);

  const updateNote = useCallback((noteId: string, updater: (note: Note) => Note, record = true) => {
    applyWorkspace((current) => ({
      ...current, updatedAt: new Date().toISOString(),
      notes: current.notes.map((note) => note.id === noteId ? updater(note) : note),
    }), record);
  }, [applyWorkspace]);

  const updatePage = useCallback((updater: (page: Page) => Page, record = true) => {
    updateNote(activeNote.id, (note) => ({
      ...note, updatedAt: new Date().toISOString(),
      pages: note.pages.map((page) => page.id === activePage.id ? updater(page) : page),
    }), record);
  }, [activeNote.id, activePage.id, updateNote]);

  const refreshAssetUrls = useCallback(async (document = historyRef.current.present) => {
    const ids = new Set<string>();
    document.notes.forEach((note) => note.pages.forEach((page) => {
      if (page.backgroundAssetId) ids.add(page.backgroundAssetId);
      page.attachments.forEach((attachment) => ids.add(attachment.assetId));
    }));
    document.files.forEach((file) => ids.add(file.assetId));
    const next: Record<string, string> = {};
    await Promise.all([...ids].map(async (id) => {
      const attachment = await storage.getAttachment(id);
      if (attachment) next[id] = URL.createObjectURL(attachment.blob);
    }));
    setAssetUrls((current) => {
      Object.values(current).forEach((url) => URL.revokeObjectURL(url));
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void storage.loadWorkspace(starterWorkspace).then((result) => {
      if (cancelled) return;
      const loadedWorkspace = ensureWorkspaceDefaults(result.workspace);
      setHistory(createHistory(loadedWorkspace));
      const firstNote = loadedWorkspace.notes[0];
      if (!loadedWorkspace.notes.some((note) => note.id === activeNoteId)) {
        setActiveNoteId(firstNote.id);
        setActivePageId(firstNote.pages[0].id);
      }
      setReady(true);
      setSaveState("saved");
      return refreshAssetUrls(loadedWorkspace);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setReady(true);
      setSaveState("error");
      setSaveError(error instanceof Error ? error.message : "The workspace could not be opened.");
    });
    return () => { cancelled = true; };
  // The initial active ids and refresh function are intentionally captured once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      void storage.saveWorkspace(workspace).then(() => {
        setSaveState("saved");
        setSaveError(null);
      }).catch((error: unknown) => {
        setSaveState("error");
        setSaveError(error instanceof Error ? error.message : "Changes could not be saved.");
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [workspace, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const strip = filmstripPagesRef.current;
    const activeThumbnail = strip?.querySelector<HTMLElement>(".filmstrip-page.active");
    if (!strip || !activeThumbnail) return;
    const itemLeft = activeThumbnail.offsetLeft;
    const centeredLeft = itemLeft - (strip.clientWidth - activeThumbnail.offsetWidth) / 2;
    const targetLeft = Math.max(0, Math.min(centeredLeft, strip.scrollWidth - strip.clientWidth));
    if (Math.abs(strip.scrollLeft - targetLeft) > 1) strip.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeNoteId, activePageId, activeNote.pages.length]);

  useEffect(() => { writeRectangularWrapPreference(rectangularTextWrap); }, [rectangularTextWrap]);

  useEffect(() => {
    const rememberSelection = () => {
      const selection = window.getSelection();
      const editor = activeEditorRef.current;
      if (selection?.rangeCount && editor && rangeIsInsideEditor(selection.getRangeAt(0), editor)) {
        const range = selection.getRangeAt(0);
        formattingRangeRef.current = range.cloneRange();
        // Safari can collapse the live selection while focus moves toward the
        // link controls. Preserve the last deliberate text range separately.
        if (!range.collapsed) lastNonEmptyTextRangeRef.current = range.cloneRange();
        setFormatState(currentFormatState(editor));
      }
    };
    document.addEventListener("selectionchange", rememberSelection);
    return () => document.removeEventListener("selectionchange", rememberSelection);
  }, []);

  useEffect(() => {
    if (linkDraft) {
      previousFocusRef.current ??= document.activeElement as HTMLElement | null;
      return;
    }
    previousFocusRef.current?.focus();
    previousFocusRef.current = null;
  }, [linkDraft]);

  useEffect(() => { assetUrlsRef.current = assetUrls; }, [assetUrls]);

  useEffect(() => {
    if (!workspaceMenuOpen) return;
    const closeOutsideMenu = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (workspaceMenuButtonRef.current?.contains(target) || workspaceMenuRef.current?.contains(target))) return;
      setWorkspaceMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutsideMenu);
    return () => document.removeEventListener("pointerdown", closeOutsideMenu);
  }, [workspaceMenuOpen]);

  useEffect(() => {
    if (!sidebarOpen || fileSystemOpen) return;
    const closeOutsideSidebar = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && sidebarRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[aria-label="Toggle sidebar"]')) return;
      if (target instanceof Element && target.closest(".dashboard-search")) return;
      if (!dashboardOpen && !fileSystemOpen && activeNote.mode === "notebook") {
        setSidebarNear(false);
        return;
      }
      setSidebarOpen(false);
    };
    document.addEventListener("click", closeOutsideSidebar);
    return () => document.removeEventListener("click", closeOutsideSidebar);
  }, [activeNote.mode, dashboardOpen, fileSystemOpen, sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen || dashboardOpen || fileSystemOpen || activeNote.mode !== "notebook") return;
    const updateSidebarProximity = (event: PointerEvent) => {
      const rect = sidebarRef.current?.getBoundingClientRect();
      const inRevealStrip = event.clientX <= 24;
      const insideVisiblePanel = sidebarNear && !!rect
        && event.clientX >= rect.left - 10 && event.clientX <= rect.right + 10
        && event.clientY >= rect.top - 10 && event.clientY <= rect.bottom + 10;
      if (inRevealStrip || insideVisiblePanel) {
        if (sidebarNear || sidebarRevealTimerRef.current !== null) return;
        sidebarRevealTimerRef.current = window.setTimeout(() => {
          sidebarRevealTimerRef.current = null;
          setSidebarNear(true);
        }, 280);
        return;
      }
      if (sidebarRevealTimerRef.current !== null) {
        window.clearTimeout(sidebarRevealTimerRef.current);
        sidebarRevealTimerRef.current = null;
      }
      setSidebarNear(false);
    };
    document.addEventListener("pointermove", updateSidebarProximity);
    return () => {
      document.removeEventListener("pointermove", updateSidebarProximity);
      if (sidebarRevealTimerRef.current !== null) {
        window.clearTimeout(sidebarRevealTimerRef.current);
        sidebarRevealTimerRef.current = null;
      }
    };
  }, [activeNote.mode, dashboardOpen, fileSystemOpen, sidebarNear, sidebarOpen]);

  useEffect(() => {
    if (!explorerActionMenu) return;
    const closeOutsideExplorerActions = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest(".explorer-action-control")) return;
      setExplorerActionMenu(null);
    };
    document.addEventListener("pointerdown", closeOutsideExplorerActions);
    return () => document.removeEventListener("pointerdown", closeOutsideExplorerActions);
  }, [explorerActionMenu]);

  useEffect(() => {
    if (!navigationTraceOpen) return;
    const closeOutsideTrace = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (navigationTraceButtonRef.current?.contains(target) || navigationTracePopoverRef.current?.contains(target))) return;
      setNavigationTraceOpen(false);
    };
    document.addEventListener("pointerdown", closeOutsideTrace);
    return () => document.removeEventListener("pointerdown", closeOutsideTrace);
  }, [navigationTraceOpen]);

  useEffect(() => {
    if (!navigationTraceOpen) return;
    window.requestAnimationFrame(() => {
      const list = navigationTraceListRef.current;
      if (list) list.scrollTop = list.scrollHeight;
    });
  }, [activeNoteId, activePageId, linkTrace, navigationTraceOpen]);

  useEffect(() => () => {
    if (linkPeekTimerRef.current !== null) window.clearTimeout(linkPeekTimerRef.current);
    if (sidebarRevealTimerRef.current !== null) window.clearTimeout(sidebarRevealTimerRef.current);
    Object.values(assetUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    storage.close();
  }, []);

  const currentNavEntry = useCallback((): NavEntry => {
    if (fileSystemOpen) return { kind: "directory", folderId: fileSystemFolderId, selection: selectedExplorer, scope: fileSystemScope };
    if (dashboardOpen) return { kind: "dashboard" };
    return {
        kind: "note", noteId: activeNote.id, pageId: activePage.id, selected, fileId: openedFileId ?? undefined, canvas: { ...activeNote.canvas },
        notebookZoom, scrollX: notebookScrollRef.current?.scrollLeft ?? 0, scrollY: notebookScrollRef.current?.scrollTop ?? 0,
        linkTrace: [...linkTrace],
      };
  }, [activeNote, activePage.id, dashboardOpen, fileSystemFolderId, fileSystemOpen, fileSystemScope, linkTrace, notebookZoom, openedFileId, selected, selectedExplorer]);

  const navigateTo = useCallback((noteId: string, pageId?: string, object?: ObjectRef, options?: { record?: boolean; viaLinkFrom?: LinkTraceStep; linkTrace?: LinkTraceStep[]; fileId?: string }) => {
    const note = historyRef.current.present.notes.find((item) => item.id === noteId);
    if (!note) return;
    const record = options?.record ?? true;
    const nextLinkTrace = options?.linkTrace !== undefined
      ? [...options.linkTrace]
      : options?.viaLinkFrom && options.viaLinkFrom.noteId !== note.id
        ? [...linkTrace, options.viaLinkFrom]
        : note.id === activeNote.id ? [...linkTrace] : [];
    setDashboardOpen(false);
    setFileSystemOpen(false);
    setOpenedFileId(options?.fileId ?? null);
    const destinationPage = note.pages.find((page) => page.id === pageId) ?? note.pages[0];
    setActiveNoteId(note.id);
    setActivePageId(destinationPage.id);
    const selectableKinds: TransformableKind[] = ["text", "shape", "image", "pdf", "region"];
    const nextSelection = object && selectableKinds.includes(object.kind as TransformableKind) ? object as SelectedObject : undefined;
    setSelected(nextSelection);
    setHighlightedId(object?.id);
    setLinkTrace(nextLinkTrace);
    setNavigationTraceOpen(false);
    if (record) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      const next: NavEntry = { kind: "note", noteId: note.id, pageId: destinationPage.id, selected: nextSelection, canvas: { ...note.canvas }, notebookZoom: 78, scrollX: 0, scrollY: 0, linkTrace: nextLinkTrace };
      setNavHistory([...base, next]);
      setHistoryIndex(base.length);
    }
    window.setTimeout(() => setHighlightedId(undefined), 1600);
  }, [activeNote.id, currentNavEntry, historyIndex, linkTrace, navHistory]);

  const openFileSystem = useCallback((folderId?: string | null, selection?: ExplorerRef | null, record = true, scope: ExplorerScope = "all") => {
    const current = historyRef.current.present;
    const validFolder = folderId && current.folders.some((folder) => folder.id === folderId) ? folderId : null;
    const nextSelection = selection ?? (validFolder ? { kind: "folder", id: validFolder } as ExplorerRef : null);
    if (record) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      const next: DirectoryNavEntry = { kind: "directory", folderId: validFolder, selection: nextSelection, scope };
      setNavHistory([...base, next]);
      setHistoryIndex(base.length);
    }
    setFileSystemOpen(true);
    setDashboardOpen(false);
    setOpenedFileId(null);
    setSidebarNear(false);
    setRightOpen(false);
    setWorkspaceMenuOpen(false);
    setFileSystemFolderId(validFolder);
    setFileSystemScope(scope);
    setFileSystemSearch("");
    setSelectedExplorer(nextSelection);
    setLinkTrace([]);
    setNavigationTraceOpen(false);
    if (validFolder) {
      setExpandedFolderIds((expanded) => new Set([...expanded, ...folderPath(current, validFolder).map((folder) => folder.id)]));
    }
  }, [currentNavEntry, historyIndex, navHistory]);

  const openPdfViewer = useCallback((assetId: string, name: string, page = 1, fileId?: string) => {
    if (!assetUrlsRef.current[assetId]) {
      setToast("This PDF is still loading");
      return;
    }
    setPdfViewer({ assetId, name, page: Math.max(1, page), fileId });
  }, []);

  const followRef = useCallback((target: ObjectRef) => {
    if (target.kind === "folder") {
      const folder = historyRef.current.present.folders.find((item) => item.id === target.id);
      if (folder) openFileSystem(folder.id, { kind: "folder", id: folder.id });
      else setToast("That folder no longer exists");
      return;
    }
    if (target.kind === "file") {
      const file = historyRef.current.present.files.find((item) => item.id === target.id);
      if (!file) { setToast("That file no longer exists"); return; }
      if (file.mime === "application/pdf") {
        openPdfViewer(file.assetId, file.name, target.pdfPage ?? 1, file.id);
        return;
      }
      openFileSystem(file.folderId, { kind: "file", id: file.id });
      setToast(`Shown in file system: ${file.name}`);
      return;
    }
    if (target.kind === "pdf") {
      const note = historyRef.current.present.notes.find((item) => item.id === target.noteId);
      const page = note?.pages.find((item) => item.id === target.pageId);
      const attachment = page?.attachments.find((item) => item.id === target.id && item.mime === "application/pdf");
      if (!attachment) { setToast("That PDF no longer exists"); return; }
      openPdfViewer(attachment.assetId, attachment.name, target.pdfPage ?? attachment.pageNumber);
      return;
    }
    const noteId = target.noteId ?? (target.kind === "note" ? target.id : undefined);
    if (!noteId) return;
    navigateTo(noteId, target.pageId ?? (target.kind === "page" ? target.id : undefined), target, { viaLinkFrom: { noteId: activeNote.id, pageId: activePage.id } });
  }, [activeNote.id, activePage.id, navigateTo, openFileSystem, openPdfViewer]);

  const positionLinkPeek = useCallback((position?: { x: number; y: number }) => ({
    x: Math.max(16, Math.min((typeof window === "undefined" ? 1200 : window.innerWidth) - 376, (position?.x ?? (typeof window === "undefined" ? 800 : window.innerWidth - 390)) + 14)),
    y: Math.max(16, Math.min((typeof window === "undefined" ? 800 : window.innerHeight) - 250, (position?.y ?? 96) + 14)),
  }), []);

  useEffect(() => {
    const moveToolbar = (event: PointerEvent) => {
      const drag = formatToolbarDragRef.current;
      if (!drag) return;
      const estimatedWidth = formatToolbarCollapsed ? 84 : 520;
      setFormatToolbarPosition({
        x: Math.max(12, Math.min(window.innerWidth - Math.min(estimatedWidth, window.innerWidth - 24), event.clientX - drag.offsetX)),
        y: Math.max(72, Math.min(window.innerHeight - 52, event.clientY - drag.offsetY)),
      });
    };
    const stopDragging = () => { formatToolbarDragRef.current = null; };
    window.addEventListener("pointermove", moveToolbar);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    return () => {
      window.removeEventListener("pointermove", moveToolbar);
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
    };
  }, [formatToolbarCollapsed]);

  const beginFormatToolbarDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const toolbar = event.currentTarget.closest<HTMLElement>(".commandbar");
    const rect = toolbar?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    formatToolbarDragRef.current = { offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
    if (!formatToolbarPosition) setFormatToolbarPosition({ x: rect.left, y: rect.top });
  };

  const beginLinkPress = useCallback((target: ObjectRef, position: { x: number; y: number }) => {
    if (linkPeekTimerRef.current !== null) window.clearTimeout(linkPeekTimerRef.current);
    peekWasShownRef.current = false;
    suppressNextLinkActivationRef.current = false;
    linkPeekTimerRef.current = window.setTimeout(() => {
      peekWasShownRef.current = true;
      suppressNextLinkActivationRef.current = true;
      setLinkPeekExpanded(false);
      setLinkPeekViewport({ zoom: 1 });
      setLinkPeekFrame(null);
      setLinkPeek({ target, pinned: false, ...positionLinkPeek(position) });
      linkPeekTimerRef.current = null;
    }, 420);
  }, [positionLinkPeek]);

  const endLinkPress = useCallback(() => {
    if (linkPeekTimerRef.current !== null) {
      window.clearTimeout(linkPeekTimerRef.current);
      linkPeekTimerRef.current = null;
    }
    if (peekWasShownRef.current) setLinkPeek((current) => current?.pinned ? current : null);
  }, []);

  const previewLink = useCallback((target: ObjectRef) => {
    setLinkPeekExpanded(false);
    setLinkPeekViewport({ zoom: 1 });
    setLinkPeekFrame(null);
    setLinkPeek({ target, pinned: true, ...positionLinkPeek() });
  }, [positionLinkPeek]);

  const activateLink = useCallback((target: ObjectRef) => {
    if (suppressNextLinkActivationRef.current) {
      suppressNextLinkActivationRef.current = false;
      return;
    }
    setLinkPeek(null);
    followRef(target);
  }, [followRef]);

  const moveNavigationHistory = useCallback((direction: -1 | 1) => {
    const index = historyIndex + direction;
    const entry = navHistory[index];
    if (!entry) return;
    setHistoryIndex(index);
    if (entry.kind === "directory") {
      setLinkTrace([]);
      setNavigationTraceOpen(false);
      openFileSystem(entry.folderId, entry.selection, false, entry.scope);
      return;
    }
    if (entry.kind === "dashboard") {
      setLinkTrace([]);
      setNavigationTraceOpen(false);
      setDashboardOpen(true);
      setFileSystemOpen(false);
      setOpenedFileId(null);
      setSelected(undefined);
      setSidebarTab("files");
      return;
    }
    setDashboardOpen(false);
    setFileSystemOpen(false);
    setOpenedFileId(entry.fileId ?? null);
    setActiveNoteId(entry.noteId);
    setActivePageId(entry.pageId);
    setSelected(entry.selected);
    setLinkTrace(entry.linkTrace ?? []);
    setNavigationTraceOpen(false);
    setNotebookZoom(entry.notebookZoom);
    updateNote(entry.noteId, (note) => ({ ...note, canvas: entry.canvas }), false);
    window.setTimeout(() => {
      const scroller = notebookScrollRef.current;
      if (!scroller) return;
      if (typeof scroller.scrollTo === "function") scroller.scrollTo(entry.scrollX, entry.scrollY);
      else { scroller.scrollLeft = entry.scrollX; scroller.scrollTop = entry.scrollY; }
    }, 0);
  }, [historyIndex, navHistory, openFileSystem, updateNote]);

  const toWorld = useCallback((clientX: number, clientY: number) => {
    if (activeNote.mode === "canvas") {
      const rect = canvasAreaRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - activeNote.canvas.panX) / activeNote.canvas.zoom,
        y: (clientY - rect.top - activeNote.canvas.panY) / activeNote.canvas.zoom,
      };
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: ((clientX - rect.left) / rect.width) * 820, y: ((clientY - rect.top) / rect.height) * 1060 };
  }, [activeNote]);

  const updateSelectedTransform = useCallback((ref: SelectedObject, transform: Partial<Transform>, record = false) => {
    updatePage((page) => {
      if (ref.kind === "text" || ref.kind === "shape") return { ...page, blocks: page.blocks.map((item) => item.id === ref.id ? { ...item, ...transform } : item) };
      if (ref.kind === "image" || ref.kind === "pdf") return { ...page, attachments: page.attachments.map((item) => item.id === ref.id ? { ...item, ...transform } : item) };
      return { ...page, regions: page.regions.map((item) => item.id === ref.id ? { ...item, ...transform } : item) };
    }, record);
  }, [updatePage]);

  const startTransform = (event: ReactPointerEvent, ref: SelectedObject, action: TransformGesture["action"]) => {
    event.preventDefault();
    event.stopPropagation();
    const original = objectTransform(activePage, ref);
    if (!original) return;
    beginInteraction();
    setSelected(ref);
    setTransformGesture({ ref, action, start: toWorld(event.clientX, event.clientY), original: { ...original } });
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  };

  const deleteObject = useCallback((ref: DeletableObject) => {
    const removed = ref.kind === "text" || ref.kind === "shape"
      ? activePage.blocks.find((item) => item.id === ref.id)
      : ref.kind === "image" || ref.kind === "pdf"
        ? activePage.attachments.find((item) => item.id === ref.id)
        : ref.kind === "stroke"
          ? activePage.strokes.find((item) => item.id === ref.id)
          : activePage.regions.find((item) => item.id === ref.id);
    if (!removed) return;
    applyWorkspace((current) => ({
      ...current,
      notes: current.notes.map((note) => note.id !== activeNote.id ? note : {
        ...note,
        pages: note.pages.map((page) => page.id !== activePage.id ? page : {
          ...page,
          blocks: page.blocks.filter((item) => item.id !== ref.id),
          strokes: page.strokes.filter((item) => item.id !== ref.id),
          attachments: page.attachments.filter((item) => item.id !== ref.id),
          regions: page.regions.filter((item) => item.id !== ref.id),
        }),
      }),
      links: current.links.map((link) => link.source.id === ref.id || link.target.id === ref.id ? { ...link, broken: true } : link),
      trash: [...current.trash, { id: createId("trash"), kind: "object", parentId: activePage.id, data: { ref, value: removed, noteId: activeNote.id }, deletedAt: new Date().toISOString() }],
    }));
    setSelected((current) => current?.id === ref.id ? undefined : current);
  }, [activeNote.id, activePage, applyWorkspace]);

  const deleteSelected = useCallback(() => {
    if (selected) deleteObject(selected);
  }, [deleteObject, selected]);

  const collectLassoSelections = (polygon: LassoPoint[]): LassoSelection[] => {
    const baseRef = { noteId: activeNote.id, pageId: activePage.id };
    const selections: LassoSelection[] = [];
    const selectedShapeIds = new Set(activePage.blocks
      .filter((block) => block.type === "shape" && polygonSelectsTransform(polygon, block))
      .map((block) => block.id));

    document.querySelectorAll<HTMLElement>(".rich-editor[data-editor-id]").forEach((editor) => {
      const blockId = editor.dataset.editorId;
      if (!blockId || selectedShapeIds.has(blockId)) return;
      const block = activePage.blocks.find((candidate) => candidate.id === blockId);
      if (!block || block.type !== "text") return;
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      const hitIndexes: number[] = [];
      let textOffset = 0;
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (node.parentElement?.closest("a.inline-deep-link")) {
          textOffset += node.data.length;
          continue;
        }
        for (let index = 0; index < node.data.length; index += 1) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          const hit = [...range.getClientRects()].some((rect) => polygonsIntersect([
            toWorld(rect.left, rect.top),
            toWorld(rect.right, rect.top),
            toWorld(rect.right, rect.bottom),
            toWorld(rect.left, rect.bottom),
          ], polygon));
          if (hit) hitIndexes.push(textOffset + index);
        }
        textOffset += node.data.length;
      }
      const authoredText = editor.textContent ?? "";
      const wholeWordHits = expandHitIndexesToWholeWords(authoredText, hitIndexes);
      contiguousHitTextSlices(authoredText, wholeWordHits).forEach((slice) => selections.push({
        source: { kind: "text", id: createId("span"), ...baseRef },
        text: { blockId, ...slice },
        sourceText: authoredText.slice(slice.start, slice.end),
      }));
    });

    selectedShapeIds.forEach((id) => selections.push({ source: { kind: "shape", id, ...baseRef } }));
    activePage.attachments.forEach((attachment) => {
      if (!polygonSelectsTransform(polygon, attachment)) return;
      selections.push({ source: { kind: attachment.mime === "application/pdf" ? "pdf" : "image", id: attachment.id, ...baseRef } });
    });
    activePage.strokes.forEach((stroke) => {
      if (polylineIntersectsPolygon(stroke.points, polygon)) selections.push({
        source: { kind: "stroke", id: stroke.id, ...baseRef },
      });
    });
    return selections;
  };

  const handlePointerMove = (event: ReactPointerEvent) => {
    if (panning) {
      updateNote(activeNote.id, (note) => ({ ...note, canvas: { ...note.canvas, panX: panning.panX + event.clientX - panning.x, panY: panning.panY + event.clientY - panning.y } }), false);
      return;
    }
    const point = toWorld(event.clientX, event.clientY);
    if (drawingStrokeId) {
      updatePage((page) => ({
        ...page,
        strokes: page.strokes.map((stroke) => stroke.id === drawingStrokeId
          ? { ...stroke, points: [...stroke.points, point] }
          : stroke),
      }), false);
      return;
    }
    if (transformGesture) {
      const deltaX = point.x - transformGesture.start.x;
      const deltaY = point.y - transformGesture.start.y;
      if (transformGesture.action === "move") {
        updateSelectedTransform(transformGesture.ref, { x: transformGesture.original.x + deltaX, y: transformGesture.original.y + deltaY });
      } else if (transformGesture.action === "resize") {
        updateSelectedTransform(transformGesture.ref, {
          width: Math.max(80, transformGesture.original.width + deltaX),
          height: Math.max(60, transformGesture.original.height + deltaY),
        });
      } else {
        const center = { x: transformGesture.original.x + transformGesture.original.width / 2, y: transformGesture.original.y + transformGesture.original.height / 2 };
        const startAngle = Math.atan2(transformGesture.start.y - center.y, transformGesture.start.x - center.x);
        const angle = Math.atan2(point.y - center.y, point.x - center.x);
        const degrees = transformGesture.original.rotation + ((angle - startAngle) * 180) / Math.PI;
        updateSelectedTransform(transformGesture.ref, { rotation: event.shiftKey ? Math.round(degrees / 15) * 15 : degrees });
      }
    }
    if (lassoStart.current) {
      setLassoPoints((current) => {
        const last = current.at(-1);
        if (last && Math.hypot(point.x - last.x, point.y - last.y) < 5) return current;
        return [...current, point];
      });
    }
  };

  const endPointerGesture = () => {
    if (transformGesture || panning || drawingStrokeId) finishInteraction();
    const points = lassoPoints;
    if (lassoStart.current && points.length > 2) {
      const bounds = lassoBounds(points);
      if (bounds.width > 24 && bounds.height > 24) {
        const selections = collectLassoSelections(points);
        if (selections.length) setLinkDraft({ source: selections[0].source, selections, sourceText: selections.map((selection) => selection.sourceText).filter(Boolean).join(" ") });
        else setToast("No text, drawing, shape, or imported material was inside the lasso.");
      }
    }
    setTransformGesture(null);
    setDrawingStrokeId(null);
    setPanning(null);
    lassoStart.current = null;
    setLassoPoints([]);
  };

  const addBlock = (kind: "body" | "shape", point: { x: number; y: number }) => {
    const block: TextBlock = {
      id: createId("block"), type: kind === "shape" ? "shape" : "text", kind,
      html: kind === "shape" ? "<div>New idea</div>" : "<div>Type here…</div>",
      x: point.x, y: point.y, width: kind === "shape" ? 240 : 340, height: 130, rotation: 0,
    };
    updatePage((page) => ({ ...page, blocks: [...page.blocks, block] }));
    setSelected({ kind: block.type, id: block.id, noteId: activeNote.id, pageId: activePage.id });
    setTool("select");
  };

  const handleSurfacePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest(".surface-heading, .tool-rail")) return;
    if (target.closest(".note-object, .attachment-card, .linked-region") && !["lasso", "draw", "text", "shape"].includes(tool)) return;
    const point = toWorld(event.clientX, event.clientY);
    if (activeNote.mode === "canvas" && (spaceDown || event.button === 1)) {
      beginInteraction();
      setPanning({ x: event.clientX, y: event.clientY, panX: activeNote.canvas.panX, panY: activeNote.canvas.panY });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "text") addBlock("body", point);
    else if (tool === "shape") addBlock("shape", point);
    else if (tool === "draw") {
      const id = createId("stroke");
      beginInteraction();
      updatePage((page) => ({ ...page, strokes: [...page.strokes, { id, color: brushColor, size: brushSize, points: [point], rotation: 0 }] }), false);
      setDrawingStrokeId(id);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    else if (tool === "lasso") {
      lassoStart.current = point;
      setLassoPoints([point]);
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (tool === "select") setSelected(undefined);
  };

  const closeLinkDialog = useCallback(() => {
    setLinkDraft(null);
    setPdfLinkDestination(null);
    setLinkSearch("");
    inlineRangeRef.current = null;
  }, []);

  const openLinkDialog = useCallback(() => {
    setPdfLinkDestination(null);
    const selection = window.getSelection();
    const editor = activeEditorRef.current;
    const liveRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const savedRange = lastNonEmptyTextRangeRef.current;
    const inlineRange = editor
      ? liveRange && !liveRange.collapsed
        ? nonEmptyRangeBelongsToEditor(liveRange, editor) ? liveRange : null
        : savedRange && nonEmptyRangeBelongsToEditor(savedRange, editor) ? savedRange : null
      : null;
    if (editor && inlineRange) {
      inlineRangeRef.current = inlineRange.cloneRange();
      const blockId = editor.dataset.editorId!;
      setLinkDraft({ source: { kind: "text", id: createId("span"), noteId: activeNote.id, pageId: activePage.id }, inlineBlockId: blockId, sourceText: inlineRange.toString() });
      return;
    }
    if (selected) {
      const block = activePage.blocks.find((item) => item.id === selected.id);
      const attachment = activePage.attachments.find((item) => item.id === selected.id);
      const region = activePage.regions.find((item) => item.id === selected.id);
      setLinkDraft({ source: selected, sourceText: block ? stripHtml(block.html) : attachment?.name ?? region?.label });
    }
    else setLinkDraft({ source: { kind: "page", id: activePage.id, noteId: activeNote.id, pageId: activePage.id } });
  }, [activeNote.id, activePage.attachments, activePage.blocks, activePage.id, activePage.regions, selected]);

  const createLink = (target: ObjectRef, label: string, createdNote?: Note) => {
    if (!linkDraft) return;
    const selections = linkDraft.selections ?? [{ source: linkDraft.source }];
    const sourceFile = linkDraft.source.kind === "file" ? workspace.files.find((file) => file.id === linkDraft.source.id) : undefined;
    const sourceNote = linkDraft.source.kind === "note" ? workspace.notes.find((note) => note.id === linkDraft.source.id) : undefined;
    const linkContext = sourceFile ? `Linked from ${sourceFile.name}` : sourceNote ? `Linked from ${sourceNote.title}` : `${linkDraft.selections ? "Lassoed content" : "Linked material"} on ${activePage.title}`;
    let inlineHtml: string | undefined;
    if (linkDraft.inlineBlockId && inlineRangeRef.current && activeEditorRef.current
      && activeEditorRef.current.dataset.editorId === linkDraft.inlineBlockId
      && nonEmptyRangeBelongsToEditor(inlineRangeRef.current, activeEditorRef.current)) {
      const range = inlineRangeRef.current;
      const anchor = makeInlineAnchor(target, linkDraft.source.id);
      try {
        range.surroundContents(anchor);
      } catch {
        anchor.appendChild(range.extractContents());
        range.insertNode(anchor);
      }
      const authored = activeEditorRef.current.cloneNode(true) as HTMLDivElement;
      authored.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
      inlineHtml = sanitizeRichText(authored.innerHTML);
      inlineRangeRef.current = null;
    }
    applyWorkspace((current) => {
      const nextLinks = linkDraft.repairLinkId
        ? current.links.map((existing) => existing.id === linkDraft.repairLinkId ? { ...existing, target, label, broken: false } : existing)
        : [...current.links, ...selections.map((selection): LinkRecord => ({
            id: createId("link"), source: selection.source, target, label,
            selection: selection.selection ?? (selection.text ? { kind: "text-range", ...selection.text } : undefined),
            context: linkContext,
            createdAt: new Date().toISOString(),
          }))];
      const updatedNotes = current.notes.map((note) => note.id !== activeNote.id ? note : {
        ...note,
        pages: note.pages.map((page) => page.id !== activePage.id ? page : {
          ...page,
          blocks: page.blocks.map((block) => {
            if (inlineHtml && linkDraft.inlineBlockId === block.id) return { ...block, html: inlineHtml };
            const blockSelections = selections.filter((selection) => selection.text?.blockId === block.id);
            return blockSelections.length ? { ...block, html: linkTextSlices(block.html, blockSelections, target) } : block;
          }),
        }),
      });
      return {
        ...current,
        links: nextLinks,
        notes: createdNote ? [createdNote, ...updatedNotes] : updatedNotes,
      };
    });
    setLinkDraft(null);
    setPdfLinkDestination(null);
    setLinkSearch("");
    setTool("select");
    setToast(selections.length > 1 ? `${selections.length} pieces of content linked` : "Deep link created");
  };

  const inlineLinkRef = (target: InlineLinkTarget): ObjectRef => ({
    kind: target.targetKind ?? (target.objectId ? "text" : target.pageId ? "page" : "note"),
    id: target.objectId ?? target.pageId ?? target.noteId,
    noteId: target.noteId,
    pageId: target.pageId,
    pdfPage: target.pdfPage,
  });

  const resolveInlineLink = (target: InlineLinkTarget): ObjectRef | null => {
    const savedLink = target.sourceId ? workspace.links.find((link) => link.source.id === target.sourceId) : undefined;
    if (savedLink) {
      if (savedLink.broken) return null;
      return savedLink.target;
    }
    return inlineLinkRef(target);
  };

  const activateInlineLink = (target: InlineLinkTarget) => {
    const ref = resolveInlineLink(target);
    if (!ref) { setToast("That link destination is unavailable. Open References to repair it."); return; }
    activateLink(ref);
  };

  const runFormat = useCallback((command: string, value?: string) => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    editor.focus();
    if (formattingRangeRef.current && editor.contains(formattingRangeRef.current.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(formattingRangeRef.current);
    } else {
      formattingRangeRef.current = null;
    }
    beginInteraction();
    document.execCommand(command, false, value);
    const selection = window.getSelection();
    if (selection?.rangeCount) formattingRangeRef.current = selection.getRangeAt(0).cloneRange();
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatBold" }));
    finishInteraction();
    setFormatState(currentFormatState(editor));
  }, [beginInteraction, finishInteraction]);

  const applyInlineStyle = useCallback((property: "color" | "background-color", value: string) => {
    const editor = activeEditorRef.current;
    const range = formattingRangeRef.current;
    if (!editor || !range || range.collapsed || !editor.contains(range.commonAncestorContainer)) return;
    editor.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    beginInteraction();
    const span = document.createElement("span");
    span.style.setProperty(property, value);
    try { range.surroundContents(span); }
    catch { span.appendChild(range.extractContents()); range.insertNode(span); }
    const nextRange = document.createRange();
    nextRange.selectNodeContents(span);
    selection?.removeAllRanges();
    selection?.addRange(nextRange);
    formattingRangeRef.current = nextRange.cloneRange();
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatSetBlockTextDirection" }));
    finishInteraction();
    setFormatState(currentFormatState(editor));
  }, [beginInteraction, finishInteraction]);

  const applyTextStyle = useCallback((property: "font-family" | "font-size", value: string) => {
    const editor = activeEditorRef.current;
    const range = formattingRangeRef.current;
    if (editor && range && !range.collapsed && editor.contains(range.commonAncestorContainer)) {
      const coversWholeEditor = normalizedSelectionText(range.toString()) === normalizedSelectionText(editor.textContent);
      if (coversWholeEditor) {
        const blockId = editor.dataset.editorId;
        const numericSize = Number.parseFloat(value);
        updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id !== blockId ? block : {
          ...block,
          ...(property === "font-family" ? { fontFamily: value } : { fontSize: numericSize }),
        }) }));
        setFormatState((current) => ({ ...current, fontSize: property === "font-size" ? numericSize : current.fontSize }));
        return;
      }
      editor.focus();
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      beginInteraction();
      const span = document.createElement("span");
      span.style.setProperty(property, property === "font-family" ? fontStack(value) : value);
      try { range.surroundContents(span); }
      catch { span.appendChild(range.extractContents()); range.insertNode(span); }
      const nextRange = document.createRange();
      nextRange.selectNodeContents(span);
      selection?.removeAllRanges();
      selection?.addRange(nextRange);
      formattingRangeRef.current = nextRange.cloneRange();
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatSetBlockTextDirection" }));
      finishInteraction();
      setFormatState(currentFormatState(editor));
      return;
    }
    if (selected?.kind === "text" || selected?.kind === "shape") {
      updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id !== selected.id ? block : {
        ...block,
        ...(property === "font-family" ? { fontFamily: value } : { fontSize: Number.parseFloat(value) }),
      }) }));
      return;
    }
  }, [beginInteraction, finishInteraction, selected, updatePage]);

  const undo = useCallback(() => {
    setHistory((current) => undoHistory(current));
    setSaveState("saving");
  }, []);
  const redo = useCallback(() => {
    setHistory((current) => redoHistory(current));
    setSaveState("saving");
  }, []);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable=true]");
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openLinkDialog();
        return;
      }
      if (editing && mod && ["b", "i", "u"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        runFormat({ b: "bold", i: "italic", u: "underline" }[event.key.toLowerCase()]!);
        return;
      }
      if (event.key === "Escape") {
        if (navigationTraceOpen) {
          setNavigationTraceOpen(false);
          navigationTraceButtonRef.current?.focus();
          return;
        }
        if (linkPeek) { setLinkPeek(null); suppressNextLinkActivationRef.current = false; return; }
        closeLinkDialog(); setSelected(undefined); setWorkspaceMenuOpen(false); setTool("select");
        return;
      }
      if (editing) return;
      if (event.code === "Space") { event.preventDefault(); setSpaceDown(true); return; }
      if (event.altKey && event.key === "ArrowLeft") { event.preventDefault(); moveNavigationHistory(-1); return; }
      if (event.altKey && event.key === "ArrowRight") { event.preventDefault(); moveNavigationHistory(1); return; }
      if ((event.key === "Delete" || event.key === "Backspace") && selected) { event.preventDefault(); deleteSelected(); return; }
      if (selected && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        const current = objectTransform(activePage, selected);
        if (!current) return;
        updateSelectedTransform(selected, {
          x: current.x + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0),
          y: current.y + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0),
        }, true);
        return;
      }
      if (selected && (event.key === "[" || event.key === "]")) {
        event.preventDefault();
        const current = objectTransform(activePage, selected);
        if (current) updateSelectedTransform(selected, { rotation: current.rotation + (event.key === "[" ? -15 : 15) }, true);
        return;
      }
      const shortcut: Partial<Record<string, Tool>> = { v: "select", t: "text", d: "draw", s: "shape", l: "lasso", x: "delete" };
      const nextTool = shortcut[event.key.toLowerCase()];
      if (nextTool) setTool(nextTool);
    };
    const keyup = (event: KeyboardEvent) => { if (event.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    return () => { window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); };
  }, [activePage, closeLinkDialog, deleteSelected, linkPeek, moveNavigationHistory, navigationTraceOpen, openLinkDialog, redo, runFormat, selected, undo, updateSelectedTransform]);

  const importMaterial = async (file: File, asTemplate = false) => {
    const assetId = createId("asset");
    const metadata = await storage.putAttachment({ id: assetId, blob: file, name: file.name, mime: file.type });
    const url = URL.createObjectURL(file);
    setAssetUrls((current) => ({ ...current, [assetId]: url }));
    if (asTemplate) {
      if (file.type !== "application/pdf" && file.type !== "image/png") {
        setToast("Notebook templates must be a PDF or PNG");
        return;
      }
      const templateMime: NotebookTemplate["mime"] = file.type;
      const fileId = createId("file");
      applyWorkspace((current) => {
        const added = addNotebookTemplate({
          ...current, files: [...current.files, {
            id: fileId, folderId: getDefaultFolderId(current, "imported-material"), assetId, name: file.name,
            mime: templateMime, size: metadata.size, updatedAt: new Date().toISOString(), noteId: activeNote.id, pageId: activePage.id,
          }],
        }, {
          assetId, fileId, name: file.name, mime: templateMime,
        });
        return {
          ...added.workspace,
          notes: added.workspace.notes.map((note) => note.id === activeNote.id ? applyNotebookTemplate(note, added.template, activePage.id) : note),
        };
      });
      setSelected(undefined);
      setToast(file.type === "application/pdf" ? "PDF set as a notebook template" : "PNG set as a notebook template");
      return;
    }
    const attachment: Attachment = {
      id: createId("attachment"), assetId, name: file.name, mime: file.type || "application/octet-stream",
      size: metadata.size, x: activeNote.mode === "canvas" ? 160 : 450, y: activeNote.mode === "canvas" ? 240 : 590,
      width: file.type === "application/pdf" ? 380 : 300, height: file.type === "application/pdf" ? 490 : 240,
      rotation: 0, pageNumber: file.type === "application/pdf" ? 1 : undefined,
    };
    updatePage((page) => ({ ...page, attachments: [...page.attachments, attachment] }));
    applyWorkspace((current) => ({
      ...current,
      files: [...current.files, {
          id: createId("file"), folderId: getDefaultFolderId(current, "imported-material"), assetId, name: file.name,
          mime: file.type || "application/octet-stream", size: metadata.size,
          updatedAt: new Date().toISOString(), noteId: activeNote.id, pageId: activePage.id, attachmentId: attachment.id,
        }],
      }));
    setSelected({ kind: file.type === "application/pdf" ? "pdf" : "image", id: attachment.id, noteId: activeNote.id, pageId: activePage.id });
    setToast(file.type === "application/pdf" ? "PDF imported and ready to read" : "Image placed on page");
  };

  const chooseMaterialImport = (file: File, source: PendingMaterialImport["source"] = "note") => {
    if (activeNote.mode === "notebook") setPendingMaterialImport({ file, source });
    else void importMaterial(file);
  };

  const updateTemplatePageCount = (templateId: string, pageCount: number) => {
    applyWorkspace((current) => {
      const template = current.notebookTemplates.find((item) => item.id === templateId);
      if (!template || template.pageCount === pageCount) return current;
      const updatedTemplate = { ...template, pageCount };
      return {
        ...current,
        notebookTemplates: current.notebookTemplates.map((item) => item.id === templateId ? updatedTemplate : item),
        notes: current.notes.map((note) => {
          const firstTemplatePage = note.pages.find((page) => page.notebookTemplateId === templateId && (page.backgroundPageNumber ?? 1) === 1);
          return firstTemplatePage ? applyNotebookTemplate(note, updatedTemplate, firstTemplatePage.id) : note;
        }),
      };
    }, false);
  };

  const importExplorerFiles = async (fileList: FileList) => {
    const selectedFolderId = selectedExplorer?.kind === "folder" ? selectedExplorer.id
      : selectedExplorer?.kind === "note" ? workspace.notes.find((note) => note.id === selectedExplorer.id)?.folderId
        : selectedExplorer?.kind === "file" ? workspace.files.find((file) => file.id === selectedExplorer.id)?.folderId : undefined;
    const folderId = selectedFolderId ?? getDefaultFolderId(workspace, "imported-material");
    const created: WorkspaceFile[] = [];
    const nextUrls: Record<string, string> = {};
    for (const file of Array.from(fileList)) {
      const assetId = createId("asset");
      const metadata = await storage.putAttachment({ id: assetId, blob: file, name: file.name, mime: file.type });
      nextUrls[assetId] = URL.createObjectURL(file);
      created.push({ id: createId("file"), folderId, assetId, name: file.name, mime: file.type || "application/octet-stream", size: metadata.size, updatedAt: new Date().toISOString() });
    }
    if (!created.length) return;
    setAssetUrls((current) => ({ ...current, ...nextUrls }));
    applyWorkspace((current) => ({ ...current, files: [...current.files, ...created] }));
    setExpandedFolderIds((current) => new Set(current).add(folderId));
    setSelectedExplorer({ kind: "file", id: created.at(-1)!.id });
    setToast(`${created.length} file${created.length === 1 ? "" : "s"} added to ${getFolderName(workspace, folderId)}`);
  };

  const exportWorkspace = async () => {
    try {
      const blob = await storage.exportPortable({ workspace });
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
      exportUrlRef.current = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = exportUrlRef.current;
      anchor.download = `${workspace.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "workspace"}.lattice`;
      anchor.click();
      setToast("Portable workspace exported");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Export failed");
    }
  };

  const importWorkspace = async (file: File) => {
    try {
      const result = await storage.importPortable(file);
      const importedWorkspace = ensureWorkspaceDefaults(result.workspace);
      setHistory(createHistory(importedWorkspace));
      const note = importedWorkspace.notes[0];
      setActiveNoteId(note.id); setActivePageId(note.pages[0].id); setSelected(undefined);
      await refreshAssetUrls(importedWorkspace);
      setToast(`Workspace imported with ${result.attachmentCount} attachment${result.attachmentCount === 1 ? "" : "s"}`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Import failed");
    }
  };

  const createNote = (draft: NoteDraft) => {
    const note = createEmptyNote(draft.folderId, draft.title.trim() || "Untitled note", draft.mode, draft.template);
    applyWorkspace((current) => ({ ...current, notes: [note, ...current.notes] }));
    setActiveNoteId(note.id); setActivePageId(note.pages[0].id); setSidebarTab("files"); setDashboardOpen(false); setFileSystemOpen(false);
    setNoteDraft(null);
    return note;
  };

  const addNote = (defaults: Partial<NoteDraft> = {}) => {
    const newNotesFolderId = getDefaultFolderId(workspace, "new-notes");
    setNoteDraft({ title: "", folderId: newNotesFolderId, mode: "notebook", template: "plain", ...defaults });
  };

  const createNoteFromTemplate = (template: NotebookTemplate) => {
    const note = applyNotebookTemplate(createEmptyNote(getDefaultFolderId(workspace, "new-notes"), "Untitled note", "notebook"), template);
    applyWorkspace((current) => ({ ...current, notes: [note, ...current.notes] }));
    setActiveNoteId(note.id); setActivePageId(note.pages[0].id); setDashboardOpen(false); setFileSystemOpen(false); setSidebarTab("pages");
  };

  const addPage = () => {
    const result = createModelPage(activeNote, activePage.template);
    updateNote(activeNote.id, () => result.note);
    setActivePageId(result.page.id);
    setSidebarTab("pages");
  };

  const duplicatePage = (pageId: string) => {
    const result = duplicateModelPage(activeNote, pageId);
    updateNote(activeNote.id, () => result.note);
    if (result.page) setActivePageId(result.page.id);
  };

  const removePage = (pageId: string) => {
    if (activeNote.pages.length <= 1) { setToast("A note must keep at least one page."); return; }
    const index = activeNote.pages.findIndex((page) => page.id === pageId);
    applyWorkspace((current) => trashPage(current, activeNote.id, pageId));
    if (pageId === activePage.id) setActivePageId(activeNote.pages[Math.max(0, index - 1)].id);
  };

  const removeNote = (noteId: string) => {
    if (workspace.notes.length <= 1) { setToast("A workspace must keep at least one note."); return; }
    const next = workspace.notes.find((note) => note.id !== noteId)!;
    applyWorkspace((current) => trashNote(current, noteId));
    if (noteId === activeNote.id) { setActiveNoteId(next.id); setActivePageId(next.pages[0].id); }
  };

  const explorerFolderId = (ref = selectedExplorer) => {
    if (!ref) return null;
    if (ref.kind === "folder") return ref.id;
    if (ref.kind === "note") return workspace.notes.find((note) => note.id === ref.id)?.folderId ?? null;
    return workspace.files.find((file) => file.id === ref.id)?.folderId ?? null;
  };

  const addFolder = (parentId = explorerFolderId()) => {
    const name = window.prompt("Folder name");
    if (name?.trim()) {
      applyWorkspace((current) => createFolder(current, name, parentId));
      if (parentId) setExpandedFolderIds((current) => new Set(current).add(parentId));
    }
  };

  const beginExplorerRename = (ref: ExplorerRef, value: string) => {
    setSelectedExplorer(ref);
    setRenamingExplorer({ ...ref, value });
  };

  const commitExplorerRename = () => {
    if (!renamingExplorer?.value.trim()) { setRenamingExplorer(null); return; }
    applyWorkspace((current) => renamingExplorer.kind === "folder"
      ? renameFolder(current, renamingExplorer.id, renamingExplorer.value)
      : renamingExplorer.kind === "note"
        ? renameNote(current, renamingExplorer.id, renamingExplorer.value)
        : renameFile(current, renamingExplorer.id, renamingExplorer.value));
    setRenamingExplorer(null);
  };

  const deleteFolder = (folderId: string) => {
    const folder = workspace.folders.find((item) => item.id === folderId);
    if (!folder || folder.name === "Inbox") return;
    if (!window.confirm(`Move “${folder.name}” and everything inside it to Trash?`)) return;
    const next = trashFolder(workspace, folderId);
    if (next === workspace) { setToast("A workspace must keep at least one note."); return; }
    applyWorkspace(() => next);
    setSelectedExplorer(null);
  };

  const moveFolderParent = (folderId: string) => {
    const folder = workspace.folders.find((item) => item.id === folderId);
    if (!folder) return;
    const choice = window.prompt(
      `Move “${folder.name}” under which folder? Enter a folder name, or leave blank for the workspace root.`,
      folder.parentId ? workspace.folders.find((item) => item.id === folder.parentId)?.name ?? "" : "",
    );
    if (choice === null) return;
    const parent = choice.trim() ? workspace.folders.find((item) => item.name.toLowerCase() === choice.trim().toLowerCase()) : undefined;
    if (choice.trim() && !parent) { setToast("No folder with that name was found."); return; }
    if (parent?.id === folderId) { setToast("A folder cannot contain itself."); return; }
    const descendants = new Set<string>();
    const collect = (id: string) => workspace.folders.filter((item) => item.parentId === id).forEach((item) => { descendants.add(item.id); collect(item.id); });
    collect(folderId);
    if (parent && descendants.has(parent.id)) { setToast("A folder cannot move inside one of its descendants."); return; }
    applyWorkspace((current) => moveModelFolder(current, folderId, parent?.id ?? null));
  };

  const moveFile = (fileId: string) => {
    const file = workspace.files.find((item) => item.id === fileId);
    if (!file) return;
    const choice = window.prompt(`Move “${file.name}” to which folder?`, getFolderName(workspace, file.folderId));
    if (choice === null) return;
    const folder = workspace.folders.find((item) => item.name.toLowerCase() === choice.trim().toLowerCase()
      || getFolderName(workspace, item.id).toLowerCase() === choice.trim().toLowerCase());
    if (!folder) { setToast("No folder with that name or path was found."); return; }
    applyWorkspace((current) => moveModelFile(current, fileId, folder.id));
  };

  const moveExplorerNote = (noteId: string) => {
    const note = workspace.notes.find((item) => item.id === noteId);
    if (!note) return;
    const choice = window.prompt(`Move “${note.title}” to which folder?`, getFolderName(workspace, note.folderId));
    if (choice === null) return;
    const folder = workspace.folders.find((item) => item.name.toLowerCase() === choice.trim().toLowerCase()
      || getFolderName(workspace, item.id).toLowerCase() === choice.trim().toLowerCase());
    if (!folder) { setToast("No folder with that name or path was found."); return; }
    applyWorkspace((current) => moveNote(current, noteId, folder.id));
  };

  const removeFile = (fileId: string) => {
    applyWorkspace((current) => trashFile(current, fileId));
    if (selectedExplorer?.kind === "file" && selectedExplorer.id === fileId) setSelectedExplorer(null);
  };

  const startExplorerDrag = (event: React.DragEvent, ref: ExplorerRef) => {
    event.dataTransfer?.setData("application/x-lattice-explorer", JSON.stringify(ref));
    event.dataTransfer?.setData("text/plain", ref.id);
    setDraggedExplorer(ref);
  };

  const dropExplorerItem = (targetFolderId: string, event?: React.DragEvent) => {
    let ref = draggedExplorer;
    const encoded = event?.dataTransfer?.getData("application/x-lattice-explorer");
    if (encoded) { try { ref = JSON.parse(encoded) as ExplorerRef; } catch { /* use state fallback */ } }
    if (!ref) return;
    if (ref.kind === "folder") applyWorkspace((current) => moveModelFolder(current, ref.id, targetFolderId));
    else if (ref.kind === "note") applyWorkspace((current) => moveNote(current, ref.id, targetFolderId));
    else applyWorkspace((current) => moveModelFile(current, ref.id, targetFolderId));
    setExpandedFolderIds((current) => new Set(current).add(targetFolderId));
    setDraggedExplorer(null);
  };

  const restoreItem = (trashId: string) => {
    const item = workspace.trash.find((candidate) => candidate.id === trashId);
    if (!item) return;
    if (item.kind === "object") {
      const payload = item.data as { ref: DeletableObject; value: TextBlock | Attachment | Page["regions"][number] | Page["strokes"][number]; noteId: string };
      applyWorkspace((current) => ({
        ...current,
        notes: current.notes.map((note) => {
          if (note.id !== payload.noteId) return note;
          return {
            ...note,
            pages: note.pages.map((page) => {
              if (page.id !== item.parentId) return page;
              return {
                ...page,
                blocks: payload.ref.kind === "text" || payload.ref.kind === "shape" ? [...page.blocks, payload.value as TextBlock] : page.blocks,
                strokes: payload.ref.kind === "stroke" ? [...page.strokes, payload.value as Page["strokes"][number]] : page.strokes,
                attachments: payload.ref.kind === "image" || payload.ref.kind === "pdf" ? [...page.attachments, payload.value as Attachment] : page.attachments,
                regions: payload.ref.kind === "region" ? [...page.regions, payload.value as Page["regions"][number]] : page.regions,
              };
            }),
          };
        }),
        trash: current.trash.filter((candidate) => candidate.id !== trashId),
        links: current.links.map((link) => link.source.id === payload.ref.id || link.target.id === payload.ref.id ? { ...link, broken: false } : link),
      }));
    } else applyWorkspace((current) => restoreTrashItem(current, trashId));
  };

  const permanentlyDelete = async (trashId: string) => {
    const item = workspace.trash.find((candidate) => candidate.id === trashId);
    if (!item) return;
    const candidateIds = new Set<string>();
    const collectPageAssets = (page: Page) => {
      if (page.backgroundAssetId) candidateIds.add(page.backgroundAssetId);
      page.attachments.forEach((attachment) => candidateIds.add(attachment.assetId));
    };
    if (item.kind === "note") (item.data as Note).pages.forEach(collectPageAssets);
    if (item.kind === "page") collectPageAssets(item.data as Page);
    if (item.kind === "file") candidateIds.add((item.data as WorkspaceFile).assetId);
    if (item.kind === "folder" && item.data && typeof item.data === "object" && "files" in item.data) {
      (item.data as FolderTrashPayload).files.forEach((file) => candidateIds.add(file.assetId));
      (item.data as FolderTrashPayload).notes.forEach((note) => note.pages.forEach(collectPageAssets));
    }
    if (item.kind === "object") {
      const value = (item.data as { value?: unknown }).value;
      if (value && typeof value === "object" && "assetId" in value) candidateIds.add(String((value as Attachment).assetId));
    }
    const used = new Set<string>();
    workspace.notes.forEach((note) => note.pages.forEach((page) => {
      if (page.backgroundAssetId) used.add(page.backgroundAssetId);
      page.attachments.forEach((attachment) => used.add(attachment.assetId));
    }));
    workspace.files.forEach((file) => used.add(file.assetId));
    await Promise.all([...candidateIds].filter((id) => !used.has(id)).map((id) => storage.deleteAttachment(id)));
    applyWorkspace((current) => removeTrashItem(current, trashId));
    await refreshAssetUrls();
  };

  const pageTarget = { kind: "page", id: activePage.id, noteId: activeNote.id, pageId: activePage.id } as ObjectRef;
  const openedFile = openedFileId ? workspace.files.find((file) => file.id === openedFileId) : undefined;
  const connectionTarget = openedFile ? { kind: "file", id: openedFile.id } as ObjectRef : selected ?? pageTarget;
  const incomingLinks = backlinksFor(workspace, connectionTarget);
  const outgoingLinks = outgoingFor(workspace, openedFile ? connectionTarget : pageTarget);
  const noteOutgoingLinks = directOutgoingFor(workspace, { kind: "note", id: activeNote.id, noteId: activeNote.id });
  const selectedTransform = selected ? objectTransform(activePage, selected) : undefined;
  const path = folderPath(workspace, activeNote.folderId);
  const linkOriginStep = [...linkTrace].reverse().find((step) => workspace.notes.some((note) => note.id === step.noteId));
  const linkOriginNote = linkOriginStep ? workspace.notes.find((note) => note.id === linkOriginStep.noteId) : undefined;
  const navigationTraceSteps = [
    ...linkTrace.map((step, index) => {
      const note = workspace.notes.find((candidate) => candidate.id === step.noteId);
      const page = note?.pages.find((candidate) => candidate.id === step.pageId);
      return { ...step, index, note, page, current: false };
    }),
    { noteId: activeNote.id, pageId: activePage.id, index: linkTrace.length, note: activeNote, page: activePage, current: true },
  ];

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return workspace.notes.flatMap((note) => note.pages.map((page) => ({ note, page }))).filter(({ note, page }) => {
      if (!query) return true;
      return note.title.toLowerCase().includes(query)
        || page.title.toLowerCase().includes(query)
        || getFolderName(workspace, note.folderId).toLowerCase().includes(query)
        || page.blocks.some((block) => stripHtml(block.html).toLowerCase().includes(query));
    });
  }, [searchQuery, workspace]);

  const linkTargets = useMemo(() => {
    const query = linkSearch.trim().toLowerCase();
    const targets: Array<{ ref: ObjectRef; label: string; detail: string }> = [];
    workspace.folders.forEach((folder) => targets.push({ ref: { kind: "folder", id: folder.id }, label: folder.name, detail: `Folder · ${getFolderName(workspace, folder.id)}` }));
    workspace.files.forEach((file) => targets.push({ ref: { kind: "file", id: file.id }, label: file.name, detail: `File · ${getFolderName(workspace, file.folderId)} · ${Math.max(1, Math.round(file.size / 1024))} KB` }));
    workspace.notes.forEach((note) => note.pages.forEach((page) => {
      targets.push({ ref: { kind: "page", id: page.id, noteId: note.id, pageId: page.id }, label: note.title, detail: `Page · ${page.title}` });
      page.blocks.forEach((block) => targets.push({ ref: { kind: block.type, id: block.id, noteId: note.id, pageId: page.id }, label: stripHtml(block.html).slice(0, 58) || "Text block", detail: `${note.title} · ${page.title}` }));
      page.attachments.forEach((attachment) => targets.push({ ref: { kind: attachment.mime === "application/pdf" ? "pdf" : "image", id: attachment.id, noteId: note.id, pageId: page.id }, label: attachment.name, detail: `${attachment.mime === "application/pdf" ? "PDF" : "Image"} · ${note.title}` }));
      page.regions.forEach((region) => targets.push({ ref: { kind: "region", id: region.id, noteId: note.id, pageId: page.id }, label: region.label, detail: `Linked region · ${note.title}` }));
    }));
    return targets.filter((target) => !query || `${target.label} ${target.detail}`.toLowerCase().includes(query)).slice(0, 80);
  }, [linkSearch, workspace]);

  const chooseLinkTarget = (target: { ref: ObjectRef; label: string }) => {
    if (target.ref.kind === "file") {
      const file = workspace.files.find((item) => item.id === target.ref.id);
      if (file?.mime === "application/pdf") {
        setPdfLinkDestination({ ref: target.ref, label: target.label, assetId: file.assetId, page: 1 });
        return;
      }
    }
    if (target.ref.kind === "pdf") {
      const note = workspace.notes.find((item) => item.id === target.ref.noteId);
      const page = note?.pages.find((item) => item.id === target.ref.pageId);
      const attachment = page?.attachments.find((item) => item.id === target.ref.id && item.mime === "application/pdf");
      if (attachment) {
        setPdfLinkDestination({
          ref: target.ref,
          label: target.label,
          assetId: attachment.assetId,
          page: Math.max(1, Math.floor(attachment.pageNumber ?? 1)),
          pageCount: attachment.pageCount,
        });
        return;
      }
    }
    createLink(target.ref, target.label);
  };

  const explorerName = (ref: ExplorerRef, name: string) => renamingExplorer?.kind === ref.kind && renamingExplorer.id === ref.id
    ? <input
        className="explorer-rename"
        aria-label={`Rename ${name}`}
        autoFocus
        value={renamingExplorer.value}
        onChange={(event) => setRenamingExplorer({ ...renamingExplorer, value: event.target.value })}
        onBlur={commitExplorerRename}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => { if (event.key === "Enter") commitExplorerRename(); if (event.key === "Escape") setRenamingExplorer(null); }}
      />
    : <strong>{name}</strong>;

  const explorerKeyDown = (event: React.KeyboardEvent, ref: ExplorerRef, name: string) => {
    if (event.key === "F2") { event.preventDefault(); beginExplorerRename(ref, name); }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      if (ref.kind === "folder") deleteFolder(ref.id);
      else if (ref.kind === "note") removeNote(ref.id);
      else removeFile(ref.id);
    }
  };

  const explorerActions = (ref: ExplorerRef, name: string, actions: Array<{ label: string; text: string; icon: React.ReactNode; run: () => void }>) => {
    const open = explorerActionMenu?.kind === ref.kind && explorerActionMenu.id === ref.id;
    const connections = ref.kind === "folder" ? [] : directOutgoingFor(workspace, ref.kind === "note" ? { kind: "note", id: ref.id, noteId: ref.id } : { kind: "file", id: ref.id });
    return <div className="explorer-action-control">
      <button
        className="explorer-more-button"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setExplorerActionMenu(open ? null : ref);
        }}
      ><MoreHorizontal size={15} /></button>
      {open && <div className="explorer-action-menu" role="menu" aria-label={`${name} actions`}>
        {actions.map((action) => <button key={action.label} role="menuitem" aria-label={action.label} onClick={(event) => {
          event.stopPropagation();
          setExplorerActionMenu(null);
          action.run();
        }}>{action.icon}<span>{action.text}</span></button>)}
        {ref.kind !== "folder" && <section className="explorer-menu-connections" aria-label={`Connections for ${name}`}>
          <header><span>Connections</span><small>{connections.length}</small></header>
          {connections.length ? connections.map((link) => <div className={`explorer-menu-connection ${link.broken ? "broken" : ""}`} key={link.id}>
            <button role="menuitem" aria-label={`${link.broken ? "Repair" : "Open"} connection to ${link.label}`} onClick={(event) => { event.stopPropagation(); setExplorerActionMenu(null); if (link.broken) setLinkDraft({ source: link.source, repairLinkId: link.id }); else activateLink(link.target); }}><Link2 size={13} /><span>{link.label}</span></button>
            <button className="explorer-menu-unlink" role="menuitem" aria-label={`Remove connection to ${link.label}`} onClick={(event) => { event.stopPropagation(); unlink(link.id); }}><X size={12} /></button>
          </div>) : <span className="explorer-menu-empty">No connections yet</span>}
        </section>}
      </div>}
    </div>;
  };

  const renderFolder = (folderId: string, depth = 0): React.ReactNode => {
    const folder = workspace.folders.find((item) => item.id === folderId);
    if (!folder) return null;
    const notes = workspace.notes.filter((note) => note.folderId === folder.id);
    const files = workspace.files.filter((file) => file.folderId === folder.id);
    const children = workspace.folders.filter((item) => item.parentId === folder.id).sort((a, b) => a.order - b.order);
    const expanded = expandedFolderIds.has(folder.id);
    const folderRef: ExplorerRef = { kind: "folder", id: folder.id };
    const selectedFolder = selectedExplorer?.kind === "folder" && selectedExplorer.id === folder.id;
    return (
      <div className="folder-group" key={folder.id} role="treeitem" aria-expanded={expanded} aria-selected={selectedFolder} style={{ ["--depth" as string]: depth }}>
        <div
          data-testid={`folder-${folder.id}`} className={`folder-row explorer-row ${focusedFolderId === folder.id ? "focused" : ""} ${selectedFolder ? "selected" : ""} ${draggedExplorer?.kind === "folder" && draggedExplorer.id === folder.id ? "dragging" : ""}`}
          style={{ paddingLeft: 4 + depth * 12 }} tabIndex={selectedFolder ? 0 : -1}
          draggable onDragStart={(event) => startExplorerDrag(event, folderRef)} onDragEnd={() => setDraggedExplorer(null)}
          onDragOver={(event) => { event.preventDefault(); event.currentTarget.classList.add("drop-target"); }}
          onDragLeave={(event) => event.currentTarget.classList.remove("drop-target")}
          onDrop={(event) => { event.preventDefault(); event.currentTarget.classList.remove("drop-target"); dropExplorerItem(folder.id, event); }}
          onClick={() => setSelectedExplorer(folderRef)} onDoubleClick={() => setExpandedFolderIds((current) => { const next = new Set(current); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next; })}
          onKeyDown={(event) => { explorerKeyDown(event, folderRef, folder.name); if (event.key === "ArrowRight") setExpandedFolderIds((current) => new Set(current).add(folder.id)); if (event.key === "ArrowLeft") setExpandedFolderIds((current) => { const next = new Set(current); next.delete(folder.id); return next; }); }}
        >
          <button className="folder-disclosure" aria-label={`${expanded ? "Collapse" : "Expand"} ${folder.name}`} onClick={(event) => { event.stopPropagation(); setExpandedFolderIds((current) => { const next = new Set(current); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next; }); }}>{expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
          <button className="folder-open-button" aria-label={`Open ${folder.name} folder`} onClick={(event) => { event.stopPropagation(); openFileSystem(folder.id, folderRef); }}>
            {expanded ? <FolderOpen className="folder-icon" size={15} /> : <Folder className="folder-icon" size={15} />}
            <span className="explorer-name">{renamingExplorer?.kind === "folder" && renamingExplorer.id === folder.id ? explorerName(folderRef, folder.name) : <strong>{folder.name}</strong>}</span>
          </button><small className="explorer-count" aria-label={`${notes.length + files.length + children.length} items`}>{notes.length + files.length + children.length}</small>
          {explorerActions(folderRef, folder.name, [
            { label: `New folder in ${folder.name}`, text: "New subfolder", icon: <FolderPlus size={14} />, run: () => addFolder(folder.id) },
            { label: `Rename ${folder.name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(folderRef, folder.name) },
            { label: `Move ${folder.name}`, text: "Move", icon: <FolderInput size={14} />, run: () => moveFolderParent(folder.id) },
            ...(folder.name === "Inbox" ? [] : [{ label: `Delete ${folder.name}`, text: "Delete", icon: <Trash2 size={14} />, run: () => deleteFolder(folder.id) }]),
          ])}
        </div>
        {expanded && <div role="group">
          {children.map((child) => renderFolder(child.id, depth + 1))}
          {notes.map((note) => { const ref: ExplorerRef = { kind: "note", id: note.id }; const isSelected = selectedExplorer?.kind === "note" && selectedExplorer.id === note.id; return <div data-testid={`note-${note.id}`} role="treeitem" aria-selected={isSelected} className={`note-row-shell explorer-row ${note.id === activeNote.id ? "active" : ""} ${isSelected ? "selected" : ""}`} key={note.id} style={{ paddingLeft: 25 + depth * 12 }} tabIndex={isSelected ? 0 : -1} draggable onDragStart={(event) => startExplorerDrag(event, ref)} onDragEnd={() => setDraggedExplorer(null)} onClick={() => setSelectedExplorer(ref)} onDoubleClick={() => navigateTo(note.id)} onKeyDown={(event) => { explorerKeyDown(event, ref, note.title); if (event.key === "Enter") navigateTo(note.id); }}>
            <FileText className="note-icon" size={14} /><span className="explorer-name">{explorerName(ref, note.title)}<small>{note.mode} · {shortDateFormatter.format(new Date(note.updatedAt))}</small></span>{explorerActions(ref, note.title, [
              { label: `Link from ${note.title}`, text: "Create link", icon: <Link2 size={14} />, run: () => setLinkDraft({ source: { kind: "note", id: note.id, noteId: note.id } }) },
              { label: `Rename ${note.title}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, note.title) },
              { label: `Move ${note.title} to Trash`, text: "Move to Trash", icon: <Trash2 size={14} />, run: () => removeNote(note.id) },
            ])}
          </div>; })}
          {files.map((file) => { const ref: ExplorerRef = { kind: "file", id: file.id }; const isSelected = selectedExplorer?.kind === "file" && selectedExplorer.id === file.id; return <div role="treeitem" aria-selected={isSelected} className={`file-row-shell explorer-row ${isSelected ? "selected" : ""}`} key={file.id} style={{ paddingLeft: 25 + depth * 12 }} tabIndex={isSelected ? 0 : -1} draggable onDragStart={(event) => startExplorerDrag(event, ref)} onDragEnd={() => setDraggedExplorer(null)} onClick={() => openFileSystem(file.folderId, ref)} onKeyDown={(event) => { explorerKeyDown(event, ref, file.name); if (event.key === "Enter") openFileSystem(file.folderId, ref); }}>
            {file.mime === "application/pdf" ? <FileText className="file-icon" size={14} /> : <ImageIcon className="file-icon" size={14} />}<span className="explorer-name">{explorerName(ref, file.name)}<small>{Math.max(1, Math.round(file.size / 1024))} KB · {file.mime.split("/")[1]?.toUpperCase() || "FILE"}</small></span>{explorerActions(ref, file.name, [
              { label: `Link from ${file.name}`, text: "Create link", icon: <Link2 size={14} />, run: () => setLinkDraft({ source: { kind: "file", id: file.id } }) },
              { label: `Rename ${file.name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, file.name) },
              { label: `Move ${file.name}`, text: "Move", icon: <FolderInput size={14} />, run: () => moveFile(file.id) },
              { label: `Delete ${file.name}`, text: "Delete", icon: <Trash2 size={14} />, run: () => removeFile(file.id) },
            ])}
          </div>; })}
        </div>}
      </div>
    );
  };

  const openExplorerItem = (ref: ExplorerRef) => {
    const current = historyRef.current.present;
    if (ref.kind === "folder") {
      if (!current.folders.some((folder) => folder.id === ref.id)) return;
      openFileSystem(ref.id, ref);
      return;
    }
    if (ref.kind === "note") {
      navigateTo(ref.id);
      setRightOpen(true);
      setInspectorTab("references");
      return;
    }
    const file = current.files.find((candidate) => candidate.id === ref.id);
    if (!file) return;
    setSelectedExplorer(ref);
    if (file.mime === "application/pdf") {
      openPdfViewer(file.assetId, file.name, 1, file.id);
    } else if (file.noteId && file.pageId) {
      navigateTo(file.noteId, file.pageId, file.attachmentId ? {
        kind: file.mime === "application/pdf" ? "pdf" : "image", id: file.attachmentId,
        noteId: file.noteId, pageId: file.pageId,
      } : undefined, { fileId: file.id });
      setRightOpen(true);
      setInspectorTab("references");
    } else if (file.mime.startsWith("image/") && assetUrlsRef.current[file.assetId]) {
      setImageViewerZoom(1);
      setImageViewer({ assetId: file.assetId, name: file.name, fileId: file.id });
    } else if (assetUrlsRef.current[file.assetId]) {
      window.open(assetUrlsRef.current[file.assetId], "_blank", "noopener,noreferrer");
    } else {
      setToast("This file is still loading");
    }
  };

  const fileSystemFolder = fileSystemFolderId ? workspace.folders.find((folder) => folder.id === fileSystemFolderId) : undefined;
  const fileSystemFolders = workspace.folders
    .filter((folder) => fileSystemScope === "all" && folder.parentId === fileSystemFolderId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const fileSystemNotes = fileSystemScope === "recent"
    ? [...workspace.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8)
    : fileSystemScope === "notes" && !fileSystemFolderId
      ? workspace.notes
      : workspace.notes.filter((note) => note.folderId === fileSystemFolderId);
  const fileSystemFiles = fileSystemScope === "recent"
    ? [...workspace.files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8)
    : fileSystemScope === "files" && !fileSystemFolderId
      ? workspace.files
      : workspace.files.filter((file) => file.folderId === fileSystemFolderId);
  const fileSystemQuery = fileSystemSearch.trim().toLowerCase();
  const fileSystemMatches = (name: string, detail = "") => !fileSystemQuery || `${name} ${detail}`.toLowerCase().includes(fileSystemQuery);
  const sortedFileSystemNotes = [...fileSystemNotes].filter((note) => fileSystemScope !== "files" && fileSystemMatches(note.title, "note"))
    .sort((a, b) => fileSystemSort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : a.title.localeCompare(b.title));
  const sortedFileSystemFiles = [...fileSystemFiles].filter((file) => fileSystemScope !== "notes" && fileSystemMatches(file.name, file.mime))
    .sort((a, b) => fileSystemSort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : a.name.localeCompare(b.name));
  const visibleFileSystemFolders = fileSystemFolders.filter((folder) => fileSystemScope !== "notes" && fileSystemScope !== "files" && fileSystemScope !== "recent" && fileSystemMatches(folder.name, "folder"));
  const fileSystemItemCount = visibleFileSystemFolders.length + sortedFileSystemNotes.length + sortedFileSystemFiles.length;
  const fileSystemPath = fileSystemFolderId ? folderPath(workspace, fileSystemFolderId) : [];

  const fileIcon = (mime: string, size = 28) => mime === "application/pdf"
    ? <FileText size={size} />
    : mime.startsWith("image/") ? <ImageIcon size={size} /> : <FileStack size={size} />;

  const renderExplorerCardActions = (ref: ExplorerRef, name: string) => (
    <div className="explorer-card-actions">
      {ref.kind !== "folder" && <button aria-label={`Link from ${name}`} onClick={(event) => { event.stopPropagation(); setLinkDraft({ source: ref.kind === "note" ? { kind: "note", id: ref.id, noteId: ref.id } : ref }); }}><Link2 size={13} /></button>}
      {explorerActions(ref, name, [
        { label: `Rename ${name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, name) },
        ...(ref.kind === "folder" ? [{ label: `Move ${name}`, text: "Move", icon: <FolderInput size={14} />, run: () => moveFolderParent(ref.id) }] : []),
        ...(ref.kind === "note" ? [{ label: `Move ${name}`, text: "Move", icon: <FolderInput size={14} />, run: () => moveExplorerNote(ref.id) }] : []),
        ...(ref.kind === "file" ? [{ label: `Move ${name}`, text: "Move", icon: <FolderInput size={14} />, run: () => moveFile(ref.id) }] : []),
        ...(ref.kind === "folder" && name === "Inbox" ? [] : [{ label: ref.kind === "note" ? `Move ${name} to Trash` : `Delete ${name}`, text: ref.kind === "note" ? "Move to Trash" : "Delete", icon: <Trash2 size={14} />, run: () => ref.kind === "folder" ? deleteFolder(ref.id) : ref.kind === "note" ? removeNote(ref.id) : removeFile(ref.id) }]),
      ])}
    </div>
  );

  const renderExplorerEntry = (ref: ExplorerRef, name: string, detail: string, icon: React.ReactNode, entryRole: "gridcell" | "listitem" = fileSystemView === "icons" ? "gridcell" : "listitem") => {
    const selectedEntry = selectedExplorer?.kind === ref.kind && selectedExplorer.id === ref.id;
    return <article
      key={`${ref.kind}-${ref.id}`}
      data-testid={`explorer-${ref.kind}-${ref.id}`}
      role={entryRole}
      aria-label={name}
      className={`explorer-card ${selectedEntry ? "selected" : ""} ${draggedExplorer?.kind === ref.kind && draggedExplorer.id === ref.id ? "dragging" : ""}`}
      tabIndex={selectedEntry ? 0 : -1}
      draggable
      onDragStart={(event) => startExplorerDrag(event, ref)}
      onDragEnd={() => setDraggedExplorer(null)}
      onDragOver={(event) => { if (ref.kind === "folder") { event.preventDefault(); event.currentTarget.classList.add("drop-target"); } }}
      onDragLeave={(event) => event.currentTarget.classList.remove("drop-target")}
      onDrop={(event) => { if (ref.kind === "folder") { event.preventDefault(); event.currentTarget.classList.remove("drop-target"); dropExplorerItem(ref.id, event); } }}
      onClick={() => setSelectedExplorer(ref)}
      onDoubleClick={() => openExplorerItem(ref)}
      onKeyDown={(event) => { explorerKeyDown(event, ref, name); if (event.key === "Enter") openExplorerItem(ref); }}
    >
      <div className="explorer-card-icon">{icon}</div>
      <div className="explorer-card-copy"><span className="explorer-card-name">{renamingExplorer?.kind === ref.kind && renamingExplorer.id === ref.id ? explorerName(ref, name) : name}</span><small>{detail}</small></div>
      {renderExplorerCardActions(ref, name)}
    </article>;
  };

  const renderFileSystem = () => (
    <section className="file-explorer-workspace" data-testid="file-system-surface" role="region" aria-label="File system">
      <div className="explorer-toolbar">
        <div className="explorer-toolbar-nav">
          <button className="explorer-history-button" aria-label="Back from file system" title="Back" disabled={historyIndex === 0} onClick={() => moveNavigationHistory(-1)}><ArrowLeft size={17} /><span>Back</span></button>
          <button className="explorer-history-button" aria-label="Forward in file system" title="Forward" disabled={historyIndex >= navHistory.length - 1} onClick={() => moveNavigationHistory(1)}><span>Forward</span><ArrowRight size={17} /></button>
        </div>
        <div className="explorer-title-block"><span className="eyebrow">Local workspace</span><h1>{fileSystemFolder?.name ?? (fileSystemScope === "recent" ? "Recents" : fileSystemScope === "notes" ? "All notes" : "All files")}</h1></div>
        <div className="explorer-toolbar-actions">
          <div className="explorer-view-toggle" role="group" aria-label="File system view">
            <button aria-label="Grid view" aria-pressed={fileSystemView === "icons"} className={fileSystemView === "icons" ? "active" : ""} onClick={() => setFileSystemView("icons")}><LayoutGrid size={16} /></button>
            <button aria-label="List view" aria-pressed={fileSystemView === "list"} className={fileSystemView === "list" ? "active" : ""} onClick={() => setFileSystemView("list")}><ListTree size={16} /></button>
          </div>
          <label className="explorer-sort"><span>Sort</span><select aria-label="Sort file system" value={fileSystemSort} onChange={(event) => setFileSystemSort(event.target.value as "name" | "updated")}><option value="name">Name</option><option value="updated">Recently updated</option></select></label>
          <button className="secondary-action" onClick={() => addFolder(fileSystemFolderId)}><FolderPlus size={15} />New folder</button>
          <button className="secondary-action" onClick={() => explorerFileInput.current?.click()}><Upload size={15} />Import</button>
        </div>
      </div>
      <div className="explorer-pathbar">
        <nav aria-label="File path"><button onClick={() => openFileSystem(null, null)}>Workspace</button>{fileSystemPath.map((folder) => <span key={folder.id}><ChevronRight size={13} /><button className={folder.id === fileSystemFolderId ? "current" : ""} onClick={() => openFileSystem(folder.id, { kind: "folder", id: folder.id })}>{folder.name}</button></span>)}</nav>
        <label className="explorer-search"><Search size={15} /><input aria-label="Search current folder" value={fileSystemSearch} onChange={(event) => setFileSystemSearch(event.target.value)} placeholder="Search this location" /></label>
      </div>
      <div className="explorer-body">
        <aside className="explorer-nav" aria-label="File locations">
          <span className="explorer-nav-heading">Favorites</span>
          <button onClick={() => openDashboard()}><LayoutDashboard size={15} />Dashboard</button>
          <button className={fileSystemScope === "recent" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "recent")}><Clock3 size={15} />Recent notes</button>
          <button className={fileSystemScope === "notes" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "notes")}><FileText size={15} />All notes</button>
          <button className={fileSystemScope === "files" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "files")}><FileStack size={15} />All files</button>
          <span className="explorer-nav-heading">Folders</span>
          <div className="explorer-nav-folders">{workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).map((folder) => <button key={folder.id} className={fileSystemFolderId === folder.id && fileSystemScope === "all" ? "active" : ""} onClick={() => openFileSystem(folder.id, { kind: "folder", id: folder.id })}><Folder size={15} />{folder.name}<small>{workspace.notes.filter((note) => note.folderId === folder.id).length + workspace.files.filter((file) => file.folderId === folder.id).length}</small></button>)}</div>
          <span className="explorer-nav-heading">System</span>
          <button onClick={() => addNote({ mode: "notebook" })}><BookOpen size={15} />New notebook</button>
          <button onClick={() => addNote({ mode: "canvas", template: "dots" })}><LayoutGrid size={15} />New canvas</button>
          <button onClick={() => { setRightOpen(true); setInspectorTab("trash"); setFileSystemOpen(false); }}><Trash2 size={15} />Trash<small>{workspace.trash.length}</small></button>
        </aside>
        <div className="explorer-content">
          <div className="explorer-content-heading"><div><span className="eyebrow">{fileSystemSearch ? "Filtered results" : "This location"}</span><h2>{fileSystemItemCount} item{fileSystemItemCount === 1 ? "" : "s"}</h2></div><span className="explorer-hint">Double-click to open · drag to move · F2 to rename</span></div>
          {fileSystemView === "icons" ? <div className="explorer-grid" data-testid="explorer-grid" role="grid" aria-label="Files and folders">
            {visibleFileSystemFolders.map((folder) => renderExplorerEntry({ kind: "folder", id: folder.id }, folder.name, `${workspace.folders.filter((child) => child.parentId === folder.id).length + workspace.notes.filter((note) => note.folderId === folder.id).length + workspace.files.filter((file) => file.folderId === folder.id).length} items`, <FolderOpen size={30} />))}
            {sortedFileSystemNotes.map((note) => renderExplorerEntry({ kind: "note", id: note.id }, note.title, `${note.mode === "canvas" ? "Canvas" : "Notebook"} · ${shortDateFormatter.format(new Date(note.updatedAt))}`, <FileText size={30} />))}
            {sortedFileSystemFiles.map((file) => renderExplorerEntry({ kind: "file", id: file.id }, file.name, `${file.mime.split("/")[1]?.toUpperCase() || "FILE"} · ${Math.max(1, Math.round(file.size / 1024))} KB`, fileIcon(file.mime)))}
            {!fileSystemItemCount && <div className="explorer-empty"><FolderOpen size={30} /><strong>This folder is empty</strong><span>Create a folder or import a file to get started.</span></div>}
          </div> : <div className="explorer-list" data-testid="explorer-list" role="list" aria-label="Files and folders">
            <div className="explorer-list-header"><span>Name</span><span>Details</span><span aria-hidden="true" /></div>
            {visibleFileSystemFolders.map((folder) => renderExplorerEntry({ kind: "folder", id: folder.id }, folder.name, "Folder", <Folder size={22} />))}
            {sortedFileSystemNotes.map((note) => renderExplorerEntry({ kind: "note", id: note.id }, note.title, `${note.mode === "canvas" ? "Canvas" : "Notebook"} · ${shortDateFormatter.format(new Date(note.updatedAt))}`, <FileText size={22} />))}
            {sortedFileSystemFiles.map((file) => renderExplorerEntry({ kind: "file", id: file.id }, file.name, `${file.mime.split("/")[1]?.toUpperCase() || "FILE"} · ${shortDateFormatter.format(new Date(file.updatedAt))}`, fileIcon(file.mime, 22)))}
            {!fileSystemItemCount && <div className="explorer-empty"><FolderOpen size={30} /><strong>This folder is empty</strong><span>Create a folder or import a file to get started.</span></div>}
          </div>}
        </div>
      </div>
      </section>
  );

  const renderObjectHandles = (ref: SelectedObject) => selected?.id === ref.id ? (
    <TransformHandles
      onResize={(event) => startTransform(event, ref, "resize")}
      onRotate={(event) => startTransform(event, ref, "rotate")}
    />
  ) : null;

  const renderPageObjects = () => (
    <>
      <DrawingLayer strokes={activePage.strokes} links={workspace.links} highlightedId={highlightedId} deleteMode={tool === "delete"} onDelete={(id) => deleteObject({ kind: "stroke", id, noteId: activeNote.id, pageId: activePage.id })} onLinkActivate={activateLink} onLinkPressStart={beginLinkPress} onLinkPressEnd={endLinkPress} onLinkPreview={previewLink} />
      {activePage.blocks.map((block) => {
        const ref: SelectedObject = { kind: block.type, id: block.id, noteId: activeNote.id, pageId: activePage.id };
        const sourceLink = workspace.links.find((link) => link.source.id === block.id && !link.broken);
        const renderedBlockHtml = renderDurableTextLinks(block.html, block.id, workspace.links);
        return (
          <div
            data-testid={`object-${block.id}`}
            className={`note-object note-block kind-${block.kind} ${sourceLink ? "linked-object" : ""} ${selected?.id === block.id ? "selected" : ""} ${highlightedId === block.id ? "highlighted" : ""}`}
            key={block.id}
            style={{ left: block.x, top: block.y, width: block.width, height: block.height, transform: `rotate(${block.rotation}deg)`, fontFamily: fontStack(block.fontFamily ?? activeNote.font), fontSize: block.fontSize, lineHeight: block.lineHeight ?? activeNote.lineHeight }}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => { if (["lasso", "draw", "text", "shape"].includes(tool)) return; event.stopPropagation(); setSelected(ref); if (sourceLink && !(event.target as HTMLElement).closest(".block-drag-handle, .resize-handle, .rotate-handle")) beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }); }}
            onPointerUp={sourceLink ? endLinkPress : undefined}
            onPointerCancel={sourceLink ? endLinkPress : undefined}
            onClick={(event) => { if (sourceLink && !(event.target as HTMLElement).closest(".block-drag-handle, .resize-handle, .rotate-handle")) { event.stopPropagation(); activateLink(sourceLink.target); } }}
          >
            <button className="block-drag-handle" aria-label="Move text block" onPointerDown={(event) => startTransform(event, ref, "move")}><GripVertical size={14} /></button>
            <RichTextBlock
              id={block.id}
              html={renderedBlockHtml}
              label={`${block.kind} text block`}
              className="rich-editor"
              onChange={(html) => updatePage((page) => ({ ...page, blocks: page.blocks.map((item) => item.id === block.id ? { ...item, html } : item) }), false)}
              onFocus={(element) => { activeEditorRef.current = element; setActiveEditorId(block.id); formattingRangeRef.current = null; lastNonEmptyTextRangeRef.current = null; setSelected(ref); beginInteraction(); }}
              onBlur={() => finishInteraction()}
              onLinkActivate={activateInlineLink}
              onLinkPressStart={(target, position) => { const ref = resolveInlineLink(target); if (ref) beginLinkPress(ref, position); }}
              onLinkPressEnd={endLinkPress}
              onLinkPreview={(target) => { const ref = resolveInlineLink(target); if (ref) previewLink(ref); }}
              wrapExclusions={rectangularTextWrap ? rectangularTextWrapExclusions(activePage, block) : []}
              availableHeight={block.height}
              onHeightRequest={(height) => { if (height > block.height + 1) updatePage((page) => ({ ...page, blocks: page.blocks.map((item) => item.id === block.id ? { ...item, height } : item) }), false); }}
            />
            {sourceLink && <button className="link-cue" aria-label={`Open linked object: ${sourceLink.label}`} title={`Linked to ${sourceLink.label}`} onPointerDown={(event) => { event.stopPropagation(); beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }); }} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onClick={(event) => { event.stopPropagation(); activateLink(sourceLink.target); }} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(sourceLink.target); } }}><Link2 size={11} /></button>}
            {renderObjectHandles(ref)}
          </div>
        );
      })}
      {activePage.attachments.map((attachment) => {
        const kind: "pdf" | "image" = attachment.mime === "application/pdf" ? "pdf" : "image";
        const ref: SelectedObject = { kind, id: attachment.id, noteId: activeNote.id, pageId: activePage.id };
        const sourceLink = workspace.links.find((link) => link.source.id === attachment.id && !link.broken);
        const url = assetUrls[attachment.assetId];
        return (
          <div
            className={`note-object attachment-card ${sourceLink ? "linked-object" : ""} ${selected?.id === attachment.id ? "selected" : ""} ${highlightedId === attachment.id ? "highlighted" : ""}`}
            key={attachment.id}
            style={{ left: attachment.x, top: attachment.y, width: attachment.width, height: attachment.height, transform: `rotate(${attachment.rotation}deg)` }}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => { if (["lasso", "draw", "text", "shape"].includes(tool)) return; event.stopPropagation(); setSelected(ref); if (sourceLink && !(event.target as HTMLElement).closest(".attachment-drag, .resize-handle, .rotate-handle, .pdf-pager")) beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }); }}
            onPointerUp={sourceLink ? endLinkPress : undefined}
            onPointerCancel={sourceLink ? endLinkPress : undefined}
            onClick={(event) => { if (sourceLink && !(event.target as HTMLElement).closest(".attachment-drag, .resize-handle, .rotate-handle, .pdf-pager")) { event.stopPropagation(); activateLink(sourceLink.target); } }}
          >
            <button className="attachment-drag" aria-label={`Move ${attachment.name}`} onPointerDown={(event) => startTransform(event, ref, "move")}><GripVertical size={13} />{attachment.name}</button>
            {kind === "pdf" && url ? (
              <PdfPreview
                sourceUrl={url}
                page={attachment.pageNumber ?? 1}
                label={attachment.name}
                onPageChange={(pageNumber) => updatePage((page) => ({ ...page, attachments: page.attachments.map((item) => item.id === attachment.id ? { ...item, pageNumber } : item) }))}
                onPageCount={(pageCount) => { if (pageCount !== attachment.pageCount) updatePage((page) => ({ ...page, attachments: page.attachments.map((item) => item.id === attachment.id ? { ...item, pageCount } : item) }), false); }}
              />
            ) : url ? (
              // Object URLs point to user-selected local blobs and cannot use the framework image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={attachment.name} />
            ) : <div className="asset-loading">Loading material…</div>}
            {sourceLink && <button className="link-cue" aria-label={`Open linked object: ${sourceLink.label}`} title={`Linked to ${sourceLink.label}`} onPointerDown={(event) => { event.stopPropagation(); beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }); }} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onClick={(event) => { event.stopPropagation(); activateLink(sourceLink.target); }} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(sourceLink.target); } }}><Link2 size={11} /></button>}
            {renderObjectHandles(ref)}
          </div>
        );
      })}
      {activePage.regions.map((region) => {
        const ref: SelectedObject = { kind: "region", id: region.id, noteId: activeNote.id, pageId: activePage.id };
        const link = workspace.links.find((item) => item.id === region.linkId);
        const points = regionPoints(region);
        const polygon = localPolygon(points, region);
        const svgPoints = points.map((point) => `${point.x - region.x},${point.y - region.y}`).join(" ");
        return (
          <div
            className={`note-object linked-region ${selected?.id === region.id ? "selected" : ""} ${link?.broken ? "broken" : ""}`}
            key={region.id}
            style={{ left: region.x, top: region.y, width: region.width, height: region.height, transform: `rotate(${region.rotation}deg)` }}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => { if (!["lasso", "draw", "text", "shape"].includes(tool)) event.stopPropagation(); }}
          >
            <svg className="linked-region-outline" viewBox={`0 0 ${region.width} ${region.height}`} preserveAspectRatio="none" aria-hidden="true"><polygon points={svgPoints} /></svg>
            <button
              className="region-link-target"
              style={{ clipPath: `polygon(${polygon})` }}
              onPointerDown={(event) => { if (link && !link.broken) beginLinkPress(link.target, { x: event.clientX, y: event.clientY }); }}
              onPointerUp={endLinkPress}
              onPointerCancel={endLinkPress}
              onClick={(event) => { event.stopPropagation(); if (link && !link.broken) activateLink(link.target); else setSelected(ref); }}
              onKeyDown={(event) => { if (link && !link.broken && event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.target); } }}
              aria-label={`${link?.broken ? "Broken link" : "Open linked material"}: ${region.label}`}
            />
            <span><Link2 size={13} />{region.label}</span>
            {renderObjectHandles(ref)}
          </div>
        );
      })}
      {lassoPoints.length > 1 && (() => {
        const bounds = lassoBounds(lassoPoints);
        const points = lassoPoints.map((point) => `${point.x - bounds.x},${point.y - bounds.y}`).join(" ");
        return <svg className="lasso-preview" viewBox={`0 0 ${bounds.width} ${bounds.height}`} preserveAspectRatio="none" style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}><polygon points={points} /></svg>;
      })()}
    </>
  );

  const updateCanvasZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    const zoom = Math.max(.2, Math.min(2.5, nextZoom));
    updateNote(activeNote.id, (note) => {
      if (!rect || !center) return { ...note, canvas: { ...note.canvas, zoom } };
      const worldX = (center.x - rect.left - note.canvas.panX) / note.canvas.zoom;
      const worldY = (center.y - rect.top - note.canvas.panY) / note.canvas.zoom;
      return { ...note, canvas: { zoom, panX: center.x - rect.left - worldX * zoom, panY: center.y - rect.top - worldY * zoom } };
    });
  };

  const updateNotebookZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const scroll = notebookScrollRef.current;
    const wrap = notebookWrapRef.current;
    const zoom = Math.max(40, Math.min(140, nextZoom));
    if (!scroll || !wrap || !center) {
      setNotebookZoom(zoom);
      return;
    }
    const before = wrap.getBoundingClientRect();
    const pageX = (center.x - before.left) / (notebookZoom / 100);
    const pageY = (center.y - before.top) / (notebookZoom / 100);
    setNotebookZoom(zoom);
    window.requestAnimationFrame(() => {
      const after = notebookWrapRef.current?.getBoundingClientRect();
      if (!after) return;
      scroll.scrollBy({
        left: after.left + pageX * (zoom / 100) - center.x,
        top: after.top + pageY * (zoom / 100) - center.y,
      });
    });
  };

  const handleNotebookWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * .01);
    updateNotebookZoom(notebookZoom * factor, { x: event.clientX, y: event.clientY });
  };

  const updateLinkPeekZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const media = linkPeekMediaRef.current;
    const zoom = Math.max(.5, Math.min(4, nextZoom));
    if (!media) {
      setLinkPeekViewport({ zoom });
      return;
    }
    const rect = media.getBoundingClientRect();
    const pointerX = center ? center.x - rect.left : rect.width / 2;
    const pointerY = center ? center.y - rect.top : rect.height / 2;
    const contentX = (media.scrollLeft + pointerX) / linkPeekViewport.zoom;
    const contentY = (media.scrollTop + pointerY) / linkPeekViewport.zoom;
    setLinkPeekViewport({ zoom });
    window.requestAnimationFrame(() => {
      const current = linkPeekMediaRef.current;
      if (!current) return;
      current.scrollLeft = contentX * zoom - pointerX;
      current.scrollTop = contentY * zoom - pointerY;
    });
  };

  const resetLinkPeekViewport = () => {
    setLinkPeekViewport({ zoom: 1 });
    if (linkPeekMediaRef.current) {
      linkPeekMediaRef.current.scrollLeft = 0;
      linkPeekMediaRef.current.scrollTop = 0;
    }
  };

  const handleLinkPeekWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    updateLinkPeekZoom(linkPeekViewport.zoom * Math.exp(-event.deltaY * .01), { x: event.clientX, y: event.clientY });
  };

  const beginLinkPeekResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const rect = linkPeekRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.stopPropagation();
    const frame = {
      width: rect.width,
      height: rect.height,
      right: window.innerWidth - rect.right,
      bottom: window.innerHeight - rect.bottom,
    };
    setLinkPeekExpanded(false);
    setLinkPeekFrame(frame);
    const resize = { ...frame, startX: event.clientX, startY: event.clientY };
    linkPeekResizeRef.current = resize;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const endLinkPeekResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!linkPeekResizeRef.current) return;
    linkPeekResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const updateImageViewerZoom = (nextZoom: number, center?: { x: number; y: number }) => {
    const scroll = imageViewerScrollRef.current;
    const zoom = Math.max(.25, Math.min(5, nextZoom));
    if (!scroll || !center) {
      setImageViewerZoom(zoom);
      return;
    }
    const rect = scroll.getBoundingClientRect();
    const contentX = (scroll.scrollLeft + center.x - rect.left) / imageViewerZoom;
    const contentY = (scroll.scrollTop + center.y - rect.top) / imageViewerZoom;
    setImageViewerZoom(zoom);
    window.requestAnimationFrame(() => {
      const current = imageViewerScrollRef.current;
      if (!current) return;
      current.scrollLeft = contentX * zoom - (center.x - rect.left);
      current.scrollTop = contentY * zoom - (center.y - rect.top);
    });
  };

  const handleImageViewerWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    updateImageViewerZoom(imageViewerZoom * Math.exp(-event.deltaY * .01), { x: event.clientX, y: event.clientY });
  };

  const fitCanvasContent = () => {
    const transforms = [...activePage.blocks, ...activePage.attachments, ...activePage.regions];
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    if (!transforms.length || !rect) return;
    const minX = Math.min(...transforms.map((item) => item.x));
    const minY = Math.min(...transforms.map((item) => item.y));
    const maxX = Math.max(...transforms.map((item) => item.x + item.width));
    const maxY = Math.max(...transforms.map((item) => item.y + item.height));
    const zoom = Math.min(1.2, Math.max(.2, Math.min((rect.width - 120) / (maxX - minX), (rect.height - 120) / (maxY - minY))));
    updateNote(activeNote.id, (note) => ({ ...note, canvas: { zoom, panX: (rect.width - (maxX - minX) * zoom) / 2 - minX * zoom, panY: (rect.height - (maxY - minY) * zoom) / 2 - minY * zoom } }));
  };

  const importedMaterialFolderId = getDefaultFolderId(workspace, "imported-material");
  const newNotesFolderId = getDefaultFolderId(workspace, "new-notes");
  const importedFiles = [...workspace.files].filter((file) => file.folderId === importedMaterialFolderId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const notebookTemplates = newestNotebookTemplates(workspace);
  const recentNotes = [...workspace.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const lastEditedNote = recentNotes[0];
  const awaitingContentNotes = linkedNotesAwaitingContent(workspace);
  const dashboardFolders = workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).slice(0, 5);
  const linkPeekContent = (() => {
    if (!linkPeek) return null;
    const target = linkPeek.target;
    if (target.kind === "folder") {
      const folder = workspace.folders.find((item) => item.id === target.id);
      return folder ? { type: "Folder", title: folder.name, detail: getFolderName(workspace, folder.id), excerpt: `${workspace.notes.filter((note) => note.folderId === folder.id).length} notes · ${workspace.files.filter((file) => file.folderId === folder.id).length} files` } : null;
    }
    if (target.kind === "file") {
      const file = workspace.files.find((item) => item.id === target.id);
      const url = file ? assetUrls[file.assetId] : undefined;
      const pdfPage = file?.mime === "application/pdf" ? target.pdfPage ?? 1 : undefined;
      return file ? { type: file.mime === "application/pdf" ? "PDF file" : file.mime.startsWith("image/") ? "Image file" : "File", title: file.name, detail: `${getFolderName(workspace, file.folderId)}${target.pdfPage ? ` · Page ${target.pdfPage}` : ""}`, excerpt: `${file.mime} · ${Math.max(1, Math.round(file.size / 1024))} KB`, preview: url && (file.mime === "application/pdf" || file.mime.startsWith("image/")) ? { kind: file.mime === "application/pdf" ? "pdf" as const : "image" as const, url, label: file.name, page: pdfPage } : undefined } : null;
    }
    const note = workspace.notes.find((item) => item.id === (target.noteId ?? (target.kind === "note" ? target.id : undefined)));
    const page = note?.pages.find((item) => item.id === (target.pageId ?? (target.kind === "page" ? target.id : undefined))) ?? note?.pages[0];
    if (!note || !page) return null;
    const block = page.blocks.find((item) => item.id === target.id);
    const attachment = page.attachments.find((item) => item.id === target.id);
    const region = page.regions.find((item) => item.id === target.id);
    const type = target.kind === "note" ? (note.mode === "canvas" ? "Canvas" : "Notebook") : target.kind === "page" ? "Page" : target.kind === "pdf" ? "PDF" : target.kind === "image" ? "Image" : target.kind === "stroke" ? "Drawing" : target.kind === "region" ? "Linked region" : "Note content";
    const excerpt = block ? stripHtml(block.html) : attachment?.name ?? region?.label ?? stripHtml(page.blocks.find((item) => item.kind === "body")?.html ?? "");
    const previewUrl = attachment ? assetUrls[attachment.assetId] : undefined;
    const pdfPage = attachment?.mime === "application/pdf" ? target.pdfPage ?? attachment.pageNumber ?? 1 : undefined;
    return { type, title: target.kind === "note" ? note.title : block ? stripHtml(block.html).slice(0, 70) || page.title : attachment?.name ?? region?.label ?? page.title, detail: `${note.title} · ${page.title}${target.pdfPage ? ` · PDF page ${target.pdfPage}` : ""}`, excerpt: excerpt.slice(0, 220) || "Open this destination to view its contents.", preview: attachment && previewUrl && (attachment.mime === "application/pdf" || attachment.mime.startsWith("image/")) ? { kind: attachment.mime === "application/pdf" ? "pdf" as const : "image" as const, url: previewUrl, label: attachment.name, page: pdfPage } : undefined };
  })();
  const selectedTextBlock = selected?.kind === "text" || selected?.kind === "shape"
    ? activePage.blocks.find((block) => block.id === selected.id)
    : undefined;
  useEffect(() => {
    const editor = activeEditorRef.current;
    if (!editor || editor.dataset.editorId !== selectedTextBlock?.id) return;
    setFormatState(currentFormatState(editor));
  }, [selectedTextBlock?.fontFamily, selectedTextBlock?.fontSize, selectedTextBlock?.html, selectedTextBlock?.id]);
  const selectedFont = selectedTextBlock?.fontFamily ?? activeNote.font;
  const selectedFontSize = activeEditorId === selectedTextBlock?.id && formatState.fontSize
    ? formatState.fontSize
    : selectedTextBlock?.fontSize ?? (selectedTextBlock ? defaultBlockFontSize(selectedTextBlock.kind) : 16);
  const selectedLineHeight = selectedTextBlock?.lineHeight ?? activeNote.lineHeight;
  const activeEditorMatchesSelection = !!selectedTextBlock && activeEditorId === selectedTextBlock.id;
  const openDashboard = (record = true) => {
    if (record && !dashboardOpen) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      setNavHistory([...base, { kind: "dashboard" }]);
      setHistoryIndex(base.length);
    }
    setDashboardOpen(true);
    setFileSystemOpen(false);
    setOpenedFileId(null);
    setSidebarNear(false);
    setSelected(undefined);
    setLinkTrace([]);
    setNavigationTraceOpen(false);
    setSidebarTab("files");
  };

  const runMenuAction = (action: () => void) => {
    setWorkspaceMenuOpen(false);
    action();
  };

  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    setSidebarNear(next);
  };

  const showSidebar = (tab: SidebarTab = sidebarTab) => {
    setSidebarOpen(true);
    setSidebarNear(true);
    setSidebarTab(tab);
  };

  const unlink = (linkId: string) => {
    endLinkPress();
    setLinkPeek(null);
    applyWorkspace((current) => unlinkWorkspaceLink(current, linkId));
    setToast("Link removed; embedded material preserved");
  };

  const openSettings = () => {
    setDashboardOpen(false);
    setFileSystemOpen(false);
    setRightOpen(true);
    setInspectorTab("properties");
  };

  const renderOutgoingConnection = (link: LinkRecord) => <div className={`connection-row outgoing-connection ${link.broken ? "broken" : ""}`} key={link.id}>
    <button className={`outgoing-row ${link.broken ? "broken" : ""}`} onPointerDown={link.broken ? undefined : (event) => beginLinkPress(link.target, { x: event.clientX, y: event.clientY })} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onKeyDown={(event) => { if (!link.broken && event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.target); } }} onClick={() => link.broken ? setLinkDraft({ source: link.source, repairLinkId: link.id }) : activateLink(link.target)}><Link2 size={14} /><span><strong>{link.label}</strong><small>{link.broken ? "Destination missing · click to repair" : link.context}</small></span><ChevronRight size={14} /></button>
    <button className="connection-unlink" aria-label={`Remove link to ${link.label}`} title="Remove link only" onClick={() => unlink(link.id)}><X size={13} /></button>
  </div>;

  const trapDialogFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = [...(linkDialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled])") ?? [])];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  return (
    <main className="app-shell" dir="ltr">
      <header className={`topbar ${fileSystemOpen ? "is-file-system" : ""}`} aria-label="Workspace utilities">
        {!fileSystemOpen && <button ref={workspaceMenuButtonRef} className="icon-button menu-button" aria-label="Workspace menu" aria-haspopup="menu" aria-controls="workspace-menu" aria-expanded={workspaceMenuOpen} onPointerDown={(event) => { event.stopPropagation(); setWorkspaceMenuOpen((open) => !open); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setWorkspaceMenuOpen((open) => !open); } }}><Menu size={18} /></button>}
        <div className="brand-lockup">
          <div className="brand-mark"><span /><span /><span /></div><strong>Lattice</strong><span className="version-pill">V1</span>
        </div>
        <div className="top-actions">
          <div className={`save-state is-${saveState}`} role="status"><span />{saveState === "saved" ? "Saved locally" : saveState === "saving" ? "Saving…" : "Save failed"}</div>
          <button className="icon-button" aria-label="Help" onClick={() => setHelpOpen(true)}><CircleHelp size={18} /></button><button className="icon-button" aria-label="Note settings" onClick={openSettings}><Settings2 size={18} /></button><div className="avatar" aria-label="Local profile">GG</div>
        </div>
      </header>
      {workspaceMenuOpen && <div id="workspace-menu" ref={workspaceMenuRef} className="workspace-menu" role="menu" aria-label="Workspace menu">
        <button role="menuitem" onClick={() => runMenuAction(openDashboard)}><LayoutDashboard size={15} />Dashboard</button>
        <button role="menuitem" onClick={() => runMenuAction(() => openFileSystem())}><FolderOpen size={15} />File system</button>
        <button role="menuitem" onClick={() => runMenuAction(toggleSidebar)}><ListTree size={15} />{sidebarOpen ? "Hide workspace sheet" : "Show workspace sheet"}</button>
        <button role="menuitem" onClick={() => runMenuAction(() => addNote())}><FilePlus2 size={15} />New note</button>
        <button role="menuitem" onClick={() => runMenuAction(addFolder)}><FolderPlus size={15} />New folder</button>
        <button className="wrap-preference" role="menuitemcheckbox" aria-checked={rectangularTextWrap} onClick={() => setRectangularTextWrap((enabled) => !enabled)}><span className="menu-check" aria-hidden="true">{rectangularTextWrap ? "✓" : ""}</span><span><strong>Wrap text around overlaps</strong><small>Visible text pixels</small></span></button>
        <button role="menuitem" onClick={() => runMenuAction(() => void exportWorkspace())}><Download size={15} />Export workspace</button>
        <button role="menuitem" onClick={() => runMenuAction(() => workspaceImportInput.current?.click())}><Upload size={15} />Import workspace</button>
      </div>}

      <section
        className={`commandbar ${dashboardOpen || fileSystemOpen ? "is-global" : "is-contextual"} ${formatToolbarCollapsed ? "is-collapsed" : ""}`}
        aria-label="Formatting toolbar"
        style={formatToolbarPosition ? { left: formatToolbarPosition.x, top: formatToolbarPosition.y, transform: "none" } : undefined}
      >
        <button className="command-drag-handle" aria-label="Move formatting toolbar" title="Drag to move formatting toolbar" onPointerDown={beginFormatToolbarDrag}><GripVertical size={16} /></button>
        <button className="command-collapse" aria-label={formatToolbarCollapsed ? "Expand formatting toolbar" : "Collapse formatting toolbar"} aria-expanded={!formatToolbarCollapsed} onClick={() => setFormatToolbarCollapsed((collapsed) => !collapsed)}>{formatToolbarCollapsed ? <Type size={16} /> : <Minimize2 size={15} />}</button>
        <div className="commandbar-content">
        {!fileSystemOpen && <button className="icon-button sidebar-toggle" aria-label="Toggle sidebar" onClick={toggleSidebar}>{sidebarOpen ? <PanelLeftClose size={18} /> : <ListTree size={18} />}</button>}
        <div className="global-search"><Search size={17} /><input aria-label="Search workspace" value={searchQuery} onFocus={() => { if (!fileSystemOpen) showSidebar("search"); }} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, pages, and material…" /></div>
        <div className="command-divider" />
        <button className="command-icon" aria-label="Undo" disabled={!history.past.length} onClick={undo}><Undo2 size={17} /></button>
        <button className="command-icon" aria-label="Redo" disabled={!history.future.length} onClick={redo}><Redo2 size={17} /></button>
        {!dashboardOpen && !fileSystemOpen && <>
        <div className="command-divider" />
        <select aria-label="Font" value={selectedFont} disabled={!selectedTextBlock} onChange={(event) => applyTextStyle("font-family", event.target.value)}><option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option></select>
        <label className="font-size-control"><span>Size</span><input aria-label="Font size" type="number" min="8" max="96" step="1" value={Math.round(selectedFontSize)} disabled={!selectedTextBlock} onChange={(event) => { const size = Math.max(8, Math.min(96, Number(event.target.value))); if (Number.isFinite(size)) applyTextStyle("font-size", `${size}px`); }} /></label>
        <button className="format-button" aria-label="Bold" aria-pressed={formatState.bold} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("bold"); }}><strong>B</strong></button>
        <button className="format-button italic" aria-label="Italic" aria-pressed={formatState.italic} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("italic"); }}>I</button>
        <button className="format-button underline" aria-label="Underline" aria-pressed={formatState.underline} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("underline"); }}>U</button>
        <button className="format-button" aria-label="Highlight" disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); applyInlineStyle("background-color", "#fff0a8"); }}><Highlighter size={16} /></button>
        <label className="color-control" aria-label="Text color"><input type="color" defaultValue="#354153" disabled={!activeEditorMatchesSelection} onChange={(event) => applyInlineStyle("color", event.target.value)} /></label>
        <div className="command-divider" />
        <select aria-label="Line spacing" value={selectedLineHeight} disabled={!selectedTextBlock} onChange={(event) => { const lineHeight = Number(event.target.value); updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id === selectedTextBlock?.id ? { ...block, lineHeight } : block) })); }}><option value="1.4">Compact</option><option value="1.55">Balanced</option><option value="1.6">Comfortable</option><option value="1.65">Relaxed</option><option value="1.7">Airy</option><option value="1.8">Spacious</option></select>
        <button className="command-icon" aria-label="Create deep link" title="Link selected text or the selected object" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={openLinkDialog}><Link2 size={17} /></button>
        </>}
        <div className="command-spacer" />
        {!dashboardOpen && !fileSystemOpen && <div className="mode-indicator" aria-label={`${activeNote.mode === "notebook" ? "Notebook" : "Canvas"} note; surface is fixed`} title="The surface is chosen when the note is created">
          {activeNote.mode === "notebook" ? <BookOpen size={15} /> : <LayoutGrid size={15} />}{activeNote.mode === "notebook" ? "Notebook" : "Canvas"}<span>Fixed</span>
        </div>}
        </div>
      </section>

      <input ref={explorerFileInput} aria-label="Explorer file input" hidden multiple type="file" onChange={(event) => { if (event.target.files?.length) void importExplorerFiles(event.target.files); event.currentTarget.value = ""; }} />
      <div className={`workspace-grid ${sidebarOpen && !fileSystemOpen ? "with-sidebar" : ""} ${!dashboardOpen && !fileSystemOpen && rightOpen ? "with-inspector" : ""} ${fileSystemOpen ? "file-system-mode" : ""}`}>
        {!fileSystemOpen && sidebarOpen && <aside ref={sidebarRef} className={`left-panel ${!dashboardOpen && activeNote.mode === "notebook" ? "is-notebook-autohide" : ""} ${sidebarNear ? "is-proximity-visible" : ""}`} aria-label="Workspace">
          <div className="workspace-sheet-header"><strong>Workspace</strong><button aria-label="Close workspace" onClick={() => setSidebarOpen(false)}><X size={16} /></button></div>
          <label className="workspace-sheet-search"><Search size={14} /><input aria-label="Search notes, pages, and files" value={searchQuery} onFocus={() => setSidebarTab("search")} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, pages, files…" /><kbd>⌘ K</kbd></label>
          <div className="side-tabs" role="tablist" aria-label="Workspace panels">
            {(["files", "pages", "search"] as SidebarTab[]).map((tab) => <button key={tab} role="tab" aria-selected={sidebarTab === tab} className={sidebarTab === tab ? "active" : ""} onClick={() => setSidebarTab(tab)}>{tab === "files" ? <Folder size={15} /> : tab === "pages" ? <StickyNote size={15} /> : <Search size={15} />}{tab[0].toUpperCase() + tab.slice(1)}</button>)}
          </div>
          {sidebarTab === "files" && <div className="panel-content file-panel" role="tabpanel">
            <section className="workspace-locations" aria-label="Locations"><span className="sheet-section-label">Locations</span><button onClick={() => openDashboard()}><LayoutDashboard size={14} />Dashboard</button><button onClick={() => openFileSystem(null, null, true, "recent")}><Clock3 size={14} />Recent Notes</button><button onClick={() => openFileSystem(newNotesFolderId, { kind: "folder", id: newNotesFolderId })}><FilePlus2 size={14} />New Notes</button><button onClick={() => openFileSystem(importedMaterialFolderId, { kind: "folder", id: importedMaterialFolderId })}><FileStack size={14} />Imported Material</button><button onClick={() => openDashboard()}><StickyNote size={14} />External Templates</button><button onClick={() => openFileSystem(null, null, true, "files")}><FolderOpen size={14} />All Files</button></section>
            <section className="surface-discovery" aria-label="Note surfaces"><button onClick={() => addNote({ mode: "notebook" })}><BookOpen size={14} />Notebooks<small>{workspace.notes.filter((note) => note.mode === "notebook").length}</small></button><button onClick={() => addNote({ mode: "canvas", template: "dots" })}><LayoutGrid size={14} />Canvases<small>{workspace.notes.filter((note) => note.mode === "canvas").length}</small></button></section>
            <div className="panel-heading file-panel-heading"><div><span className="sheet-section-label">Folders</span></div><div className="heading-actions" aria-label="File shortcuts"><button className="square-add" aria-label="Import files" title="Import files" onClick={() => explorerFileInput.current?.click()}><Upload size={14} /></button><button className="square-add" aria-label="New folder" title="New folder" onClick={() => addFolder()}><Plus size={15} /></button><button data-testid="new-note-button" className="square-add" aria-label="New note" title="New note" onClick={() => addNote()}><FilePlus2 size={15} /></button></div></div>
            <div className="file-tree" role="tree" aria-label="Files and folders">{workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).map((folder) => renderFolder(folder.id))}</div>
            <section className="workspace-files"><span className="sheet-section-label">Files</span><button onClick={() => openFileSystem(null, null, true, "files")}><FileText size={14} />All Files</button><button onClick={() => { setRightOpen(true); setInspectorTab("trash"); }}><Trash2 size={14} />Trash<small>{workspace.trash.length}</small></button></section>
            <button className="open-file-system" aria-label="Open file system" onClick={() => openFileSystem()}><span>Open File System</span><ArrowUpRight size={14} /></button>
          </div>}
          {sidebarTab === "pages" && <div className="panel-content page-panel" role="tabpanel">
            <div className="panel-heading"><div><span className="eyebrow">{activeNote.pages.length} pages</span><h2>Page overview</h2></div><button data-testid="new-page-button" className="square-add" aria-label="Add page" onClick={addPage}><Plus size={17} /></button></div>
            <div className="thumbnail-list">
              {activeNote.pages.map((page, index) => <div
                className={`page-thumbnail-wrap ${page.id === activePage.id ? "active" : ""}`}
                key={page.id}
                draggable
                onDragStart={() => setDraggedPageId(page.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => { if (draggedPageId) updateNote(activeNote.id, (note) => reorderPage(note, draggedPageId, index)); setDraggedPageId(null); }}
              >
                <button data-testid={`page-${page.id}`} className="page-thumbnail-button" onClick={() => navigateTo(activeNote.id, page.id)}>
                  <span className="page-index">{String(index + 1).padStart(2, "0")}</span>
                  <div className={`page-thumbnail template-${page.template}`}><div className="thumb-title">{stripHtml(page.blocks.find((block) => block.kind === "title")?.html ?? page.title)}</div><div className="thumb-lines"><i /><i /><i /><i /></div>{!!page.attachments.length && <ImageIcon size={12} />}</div>
                  <span className="thumb-name">{page.title}</span>
                </button>
                <div className="page-actions"><button aria-label={`Duplicate ${page.title}`} onClick={() => duplicatePage(page.id)}><Copy size={12} /></button><button aria-label={`Delete ${page.title}`} onClick={() => removePage(page.id)}><Trash2 size={12} /></button></div>
              </div>)}
            </div>
            <button className="new-page-card" onClick={addPage}><Plus size={17} /><span><strong>Add page</strong><small>Uses the current template</small></span></button>
          </div>}
          {sidebarTab === "search" && <div className="panel-content search-panel" role="tabpanel">
            <div className="panel-heading"><div><span className="eyebrow">{searchResults.length} results</span><h2>{searchQuery ? `“${searchQuery}”` : "All material"}</h2></div></div>
            <div className="search-results">{searchResults.map(({ note, page }) => <button key={`${note.id}-${page.id}`} onClick={() => navigateTo(note.id, page.id)}><FileText size={16} /><span><strong>{note.title}</strong><small>{page.title} · {getFolderName(workspace, note.folderId)}</small></span><ChevronRight size={15} /></button>)}</div>
          </div>}
        </aside>}

        {fileSystemOpen ? renderFileSystem() : <section
          className={`note-workspace ${dashboardOpen ? "dashboard-workspace" : `mode-${activeNote.mode}`}`}
          onPointerMove={(event) => {
            if (dashboardOpen || activeNote.mode !== "notebook") return;
            const near = (element: HTMLElement | null) => {
              if (!element) return false;
              const rect = element.getBoundingClientRect();
              return event.clientX >= rect.left - 80 && event.clientX <= rect.right + 80 && event.clientY >= rect.top - 80 && event.clientY <= rect.bottom + 80;
            };
            setToolRailNear((current) => { const next = near(toolRailRef.current); return current === next ? current : next; });
            setFilmstripNear((current) => { const next = near(filmstripRef.current); return current === next ? current : next; });
          }}
          onPointerLeave={() => { setToolRailNear(false); setFilmstripNear(false); }}
        >
          {!dashboardOpen && <>
            <div ref={toolRailRef} className={`tool-rail ${toolRailNear || activeNote.mode === "canvas" || tool !== "select" ? "is-proximity-visible" : ""}`} aria-label="Note tools">{toolItems.map((item) => { const Icon = item.icon; return <button data-testid={`tool-${item.id}`} key={item.id} className={`${tool === item.id ? "active" : ""} ${item.id === "delete" ? "delete-object-tool" : ""}`} aria-pressed={tool === item.id} onClick={() => { const activatingDelete = item.id === "delete" && tool !== "delete"; setTool(item.id === "delete" && tool === "delete" ? "select" : item.id); if (item.id === "delete") setSelected(undefined); if (activatingDelete) setToast("Quick delete on — click an object to move it to Trash. Press Esc to stop."); }} aria-label={item.id === "delete" ? "Quick delete objects" : item.label} title={`${item.id === "delete" ? "Toggle quick delete" : item.label} (${item.key})`}><Icon size={19} /><span>{item.label}</span></button>; })}<button aria-label="Import PDF or image" onClick={() => stickerInput.current?.click()}><Upload size={19} /><span>Import</span></button></div>
            {tool === "delete" && <div className="quick-delete-hint" role="status"><Trash2 size={13} />Quick delete on · click an object · Esc to stop</div>}
            {tool === "draw" && <div className="brush-popover"><span>Brush</span>{["#2d4058", "#2166d1", "#d2553f", "#c8892f"].map((color) => <button key={color} aria-label={`Brush color ${color}`} className={brushColor === color ? "active" : ""} style={{ background: color }} onClick={() => setBrushColor(color)} />)}<input aria-label="Brush size" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} /></div>}
          </>}
          <input ref={stickerInput} aria-label="Material file input" hidden type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) chooseMaterialImport(file, dashboardOpen ? "dashboard" : "note"); event.currentTarget.value = ""; }} />
          <input ref={templateInput} aria-label="Notebook template file input" hidden type="file" accept="image/png,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importMaterial(file, true); event.currentTarget.value = ""; }} />
          <input ref={workspaceImportInput} hidden type="file" accept=".lattice,application/x-lattice+json,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importWorkspace(file); event.currentTarget.value = ""; }} />
          {dashboardOpen ? <div className="dashboard-content" aria-busy={!ready}>
            {!ready && <div className="dashboard-loading-screen" role="status"><span className="dashboard-loading-mark" /><strong>Loading workspace…</strong><small>Restoring your local notes and material</small></div>}
            <header className="dashboard-hero">
              <div>
                <span className="dashboard-kicker"><LayoutDashboard size={14} /> Knowledge overview</span>
                <h1>Welcome back.</h1>
                <p>Continue a thought, review the notes that need substance, or bring new material into your local workspace.</p>
              </div>
              <div className="dashboard-hero-actions"><label className="dashboard-search" onClick={(event) => event.stopPropagation()}><Search size={15} /><input aria-label="Search dashboard" value={searchQuery} onFocus={() => showSidebar("search")} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, pages, files…" /></label><button className="primary-action" onClick={() => addNote()}><Plus size={17} />New note</button><button className="secondary-action dashboard-action" onClick={() => stickerInput.current?.click()}><Upload size={15} />Import material</button></div>
            </header>

            <div className="dashboard-lead-grid">
              <section className="dashboard-panel continue-panel" aria-labelledby="continue-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Pick up where you left off</span><h2 id="continue-heading">Continue working</h2></div><button className="text-action" onClick={() => openFileSystem(null, null, true, "recent")}>Recent notes <ArrowUpRight size={14} /></button></div>
                <button className="continue-feature" onClick={() => navigateTo(activeNote.id, activePage.id)}>
                  <span className={`continue-page-preview template-${activePage.template}`} aria-hidden="true"><FileText size={24} /><i /><i /><i /></span>
                  <span className="continue-copy"><span className="card-eyebrow">{getFolderName(workspace, activeNote.folderId)} · {activePage.title}</span><strong>{activeNote.title}</strong><p>{stripHtml(activePage.blocks.find((block) => block.kind === "body")?.html ?? "A quiet place to continue the thread.").slice(0, 180)}</p><small><Clock3 size={13} /> Continue on {activePage.title}</small></span>
                  <ArrowUpRight size={19} />
                </button>
                {lastEditedNote && <button className="last-edited-row" onClick={() => navigateTo(lastEditedNote.id)}><Clock3 size={15} /><span><small>Last edited</small><strong>{lastEditedNote.title}</strong></span><time dateTime={lastEditedNote.updatedAt}>{shortDateFormatter.format(new Date(lastEditedNote.updatedAt))}</time><ChevronRight size={15} /></button>}
              </section>

              <section className="dashboard-panel workspace-entry-panel" aria-labelledby="entry-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Direct destinations</span><h2 id="entry-heading">Workspace at a glance</h2></div><button className="text-action" onClick={() => openFileSystem()}>Open files <ArrowUpRight size={14} /></button></div>
                <div className="workspace-entry-list">
                  <button onClick={() => openFileSystem(newNotesFolderId, { kind: "folder", id: newNotesFolderId })}><span className="entry-icon"><FilePlus2 size={16} /></span><span><strong>New Notes</strong><small>Default destination for new notes</small></span><b>{workspace.notes.filter((note) => note.folderId === newNotesFolderId).length}</b><ChevronRight size={15} /></button>
                  <button onClick={() => openFileSystem(importedMaterialFolderId, { kind: "folder", id: importedMaterialFolderId })}><span className="entry-icon"><FileStack size={16} /></span><span><strong>Imported Material</strong><small>Sources stored in the workspace</small></span><b>{importedFiles.length}</b><ChevronRight size={15} /></button>
                  <button onClick={() => { setDashboardOpen(false); setRightOpen(true); setInspectorTab("references"); }}><span className="entry-icon"><Link2 size={16} /></span><span><strong>References</strong><small>Backlinks, outgoing links, and repair</small></span><b>{workspace.links.length}</b><ChevronRight size={15} /></button>
                </div>
              </section>
            </div>

            <div className="dashboard-middle-grid">
              <section className="dashboard-panel recent-panel" aria-labelledby="recent-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Recently updated</span><h2 id="recent-heading">Recent notes</h2></div><button className="text-action" onClick={() => openFileSystem(null, null, true, "notes")}>View all <ArrowUpRight size={14} /></button></div>
                <div className="recent-note-table">
                  <div className="recent-note-header" aria-hidden="true"><span>Title</span><span>Folder</span><span>Updated</span><span>Links</span></div>
                  {recentNotes.map((note) => <button key={note.id} onClick={() => navigateTo(note.id)}><span className="recent-title"><FileText size={14} /><strong>{note.title}</strong></span><span>{getFolderName(workspace, note.folderId)}</span><time dateTime={note.updatedAt}>{shortDateFormatter.format(new Date(note.updatedAt))}</time><span>{backlinksFor(workspace, { kind: "note", id: note.id }).length}</span></button>)}
                  {!recentNotes.length && <div className="empty-dashboard-state"><FileText size={18} /><p>No notes yet.</p><button onClick={() => addNote()}>Create the first note</button></div>}
                </div>
              </section>

              <section className="dashboard-panel awaiting-panel" aria-labelledby="awaiting-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Deterministic completeness check</span><h2 id="awaiting-heading">Linked notes awaiting content</h2></div><span className="panel-count">{awaitingContentNotes.length}</span></div>
                <p className="panel-description">Existing link targets with no non-title material beyond the standard new-note prompt. Broken links stay in References.</p>
                {awaitingContentNotes.length ? <div className="awaiting-list">{awaitingContentNotes.slice(0, 4).map((note) => <button key={note.id} onClick={() => navigateTo(note.id)}><span className="awaiting-icon"><Link2 size={15} /></span><span><strong>{note.title}</strong><small>{getFolderName(workspace, note.folderId)}</small></span><ChevronRight size={15} /></button>)}</div> : <div className="empty-dashboard-state awaiting-empty"><Link2 size={18} /><p>Every linked target has authored content.</p></div>}
              </section>
            </div>

            <div className="dashboard-library-grid">
              <section className="dashboard-panel sources-panel" aria-labelledby="sources-heading">
                <div className="dashboard-panel-title"><h2 id="sources-heading">Sources &amp; imports</h2><button className="text-action" onClick={() => openFileSystem(importedMaterialFolderId, { kind: "folder", id: importedMaterialFolderId })}>View all</button></div>
                {importedFiles.length ? <div className="source-list">{importedFiles.slice(0, 4).map((file) => <button aria-label={`Open ${file.name}`} key={file.id} onClick={() => openFileSystem(importedMaterialFolderId, { kind: "file", id: file.id })}><span className="source-type">{file.mime === "application/pdf" ? <FileText size={15} /> : <ImageIcon size={15} />}</span><span><strong>{file.name}</strong><small>{file.mime} · {shortDateFormatter.format(new Date(file.updatedAt))}</small></span><ArrowUpRight size={15} /></button>)}</div> : <div className="empty-dashboard-state"><ImageIcon size={18} /><p>No imported material yet.</p><button onClick={() => stickerInput.current?.click()}>Bring in a source</button></div>}
              </section>

              <section className="dashboard-panel templates-panel" aria-labelledby="templates-heading">
                <div className="dashboard-panel-title"><h2 id="templates-heading">Start from a template</h2><button className="text-action" onClick={() => templateInput.current?.click()}><Upload size={14} />Import template</button></div>
                <div className="template-grid">
                  {notebookTemplates.map((template) => <button className="template-card template-custom" key={template.id} onClick={() => createNoteFromTemplate(template)}><span className="template-preview custom-template-preview" style={{ backgroundImage: template.mime === "image/png" && assetUrls[template.assetId] ? `url(${assetUrls[template.assetId]})` : undefined }}>{template.mime === "application/pdf" ? <FileText size={22} /> : <ImageIcon size={22} />}</span><span><strong>{template.name}</strong><small>{template.mime === "application/pdf" ? `${template.pageCount} PDF page${template.pageCount === 1 ? "" : "s"}` : "PNG page skin"}</small></span></button>)}
                  <button className="template-card template-blank" onClick={() => addNote()}><span className="template-preview"><Plus size={22} /></span><span><strong>Blank note</strong><small>Choose its permanent surface</small></span></button>
                  <button className="template-card template-ruled" onClick={() => addNote({ mode: "notebook", template: "ruled" })}><span className="template-preview"><i /><i /><i /><i /></span><span><strong>Ruled notebook</strong><small>Notebook surface</small></span></button>
                  <button className="template-card template-canvas" onClick={() => addNote({ mode: "canvas", template: "dots" })}><span className="template-preview"><i /><i /><i /></span><span><strong>Canvas board</strong><small>Open spatial surface</small></span></button>
                </div>
              </section>

              <section className="dashboard-panel folders-panel" aria-labelledby="folders-heading">
                <div className="dashboard-panel-title"><h2 id="folders-heading">Folders</h2><button className="text-action" onClick={() => openFileSystem()}>View all</button></div>
                <div className="dashboard-folder-list">{dashboardFolders.map((folder) => <button key={folder.id} onClick={() => openFileSystem(folder.id, { kind: "folder", id: folder.id })}><Folder size={15} /><span>{folder.name}</span><b>{workspace.notes.filter((note) => note.folderId === folder.id).length}</b><ChevronRight size={14} /></button>)}</div>
              </section>
            </div>
          </div> : <>
          {activeNote.mode === "notebook" ? <div ref={notebookScrollRef} className="editor-surface notebook-scroll" onWheel={handleNotebookWheel}>
            <div ref={notebookWrapRef} className="canvas-wrap" style={{ ["--zoom" as string]: notebookZoom / 100 }}>
              <div
                ref={stageRef}
                data-testid="note-stage"
                className={`page-stage template-${activePage.template} tool-${tool} ${activePage.backgroundAssetId && activePage.backgroundMime === "image/png" ? "has-bitmap-template" : ""}`}
                style={{ backgroundImage: activePage.backgroundAssetId && activePage.backgroundMime !== "application/pdf" && assetUrls[activePage.backgroundAssetId] ? `url(${assetUrls[activePage.backgroundAssetId]})` : undefined, fontFamily: fontStack(activeNote.font), lineHeight: activeNote.lineHeight }}
                onPointerDown={handleSurfacePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endPointerGesture}
              >
                {activePage.backgroundAssetId && activePage.backgroundMime === "application/pdf" && assetUrls[activePage.backgroundAssetId] && <PdfPreview
                  sourceUrl={assetUrls[activePage.backgroundAssetId]}
                  page={activePage.backgroundPageNumber ?? 1}
                  label={workspace.notebookTemplates.find((item) => item.id === activePage.notebookTemplateId)?.name ?? "Notebook template"}
                  presentation="template"
                  onPageChange={() => undefined}
                  onPageCount={(pageCount) => activePage.notebookTemplateId && updateTemplatePageCount(activePage.notebookTemplateId, pageCount)}
                />}
                {renderPageObjects()}
              </div>
            </div>
          </div> : <div
            ref={canvasAreaRef}
            className={`editor-surface infinite-canvas-area tool-${tool} ${spaceDown ? "is-pannable" : ""}`}
            data-testid="note-stage"
            onPointerDown={handleSurfacePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerGesture}
            onWheel={(event) => {
              event.preventDefault();
              if (event.ctrlKey || event.metaKey) updateCanvasZoom(activeNote.canvas.zoom * (event.deltaY > 0 ? .92 : 1.08), { x: event.clientX, y: event.clientY });
              else updateNote(activeNote.id, (note) => ({ ...note, canvas: { ...note.canvas, panX: note.canvas.panX - event.deltaX, panY: note.canvas.panY - event.deltaY } }));
            }}
          ><div className="canvas-world" style={{ transform: `translate(${activeNote.canvas.panX}px,${activeNote.canvas.panY}px) scale(${activeNote.canvas.zoom})`, fontFamily: fontStack(activeNote.font), lineHeight: activeNote.lineHeight }}>{renderPageObjects()}</div><div className="canvas-origin" style={{ left: activeNote.canvas.panX, top: activeNote.canvas.panY }} /></div>}

          <div className="zoom-controls">
            <button aria-label="Zoom out" onClick={() => activeNote.mode === "canvas" ? updateCanvasZoom(activeNote.canvas.zoom - .1) : updateNotebookZoom(notebookZoom - 10)}><ZoomOut size={15} /></button>
            <button className="zoom-value" onClick={() => activeNote.mode === "canvas" ? updateNote(activeNote.id, (note) => ({ ...note, canvas: { panX: 60, panY: 60, zoom: .82 } })) : updateNotebookZoom(78)}>{activeNote.mode === "canvas" ? Math.round(activeNote.canvas.zoom * 100) : notebookZoom}%</button>
            <button aria-label="Zoom in" onClick={() => activeNote.mode === "canvas" ? updateCanvasZoom(activeNote.canvas.zoom + .1) : updateNotebookZoom(notebookZoom + 10)}><ZoomIn size={15} /></button>
            {activeNote.mode === "canvas" && <button aria-label="Fit canvas content" onClick={fitCanvasContent}><Maximize2 size={15} /></button>}
          </div>
          {activeNote.mode === "notebook" && <div ref={filmstripRef} className={`page-filmstrip ${filmstripNear ? "is-proximity-visible" : ""}`} aria-label="Notebook pages">
            <div ref={filmstripPagesRef} className="filmstrip-pages">{activeNote.pages.map((page, index) => <div className={`filmstrip-page ${page.id === activePage.id ? "active" : ""}`} key={page.id} draggable onDragStart={() => setDraggedPageId(page.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (draggedPageId) updateNote(activeNote.id, (note) => reorderPage(note, draggedPageId, index)); setDraggedPageId(null); }}><button data-testid={`filmstrip-page-${page.id}`} aria-label={`Open ${page.title}`} aria-current={page.id === activePage.id ? "page" : undefined} onClick={() => navigateTo(activeNote.id, page.id)}><span className={`filmstrip-preview template-${page.template}`}><strong>{stripHtml(page.blocks.find((block) => block.kind === "title")?.html ?? page.title)}</strong><i /><i /><i />{!!page.attachments.length && <ImageIcon size={11} />}</span><small>{index + 1}</small></button><span className="filmstrip-actions"><button aria-label={`Duplicate ${page.title}`} onClick={() => duplicatePage(page.id)}><Copy size={11} /></button><button aria-label={`Delete ${page.title}`} onClick={() => removePage(page.id)}><Trash2 size={11} /></button></span></div>)}</div>
            <div className="filmstrip-navigation"><span className="filmstrip-position" aria-label="Notebook page position">Page {activeNote.pages.findIndex((page) => page.id === activePage.id) + 1} of {activeNote.pages.length}</span><button aria-label="Previous notebook page" disabled={activeNote.pages[0].id === activePage.id} onClick={() => { const index = activeNote.pages.findIndex((page) => page.id === activePage.id); if (index > 0) navigateTo(activeNote.id, activeNote.pages[index - 1].id); }}><ChevronLeft size={16} /></button><button aria-label="Next notebook page" disabled={activeNote.pages.at(-1)?.id === activePage.id} onClick={() => { const index = activeNote.pages.findIndex((page) => page.id === activePage.id); if (index < activeNote.pages.length - 1) navigateTo(activeNote.id, activeNote.pages[index + 1].id); }}><ChevronRight size={16} /></button><button data-testid="filmstrip-new-page" aria-label="Add page" onClick={addPage}><Plus size={16} /></button></div>
          </div>}
          </>}
        </section>}

        {!fileSystemOpen && !dashboardOpen && rightOpen && <aside className="right-panel">
          <div className="inspector-tabs">
            <div className="inspector-tablist" role="tablist" aria-label="Inspector">
              {(["references", "properties", "trash"] as InspectorTab[]).map((tab) => <button key={tab} role="tab" aria-selected={inspectorTab === tab} className={inspectorTab === tab ? "active" : ""} onClick={() => setInspectorTab(tab)}>{tab === "references" ? "Connections" : tab === "properties" ? "Properties" : "Trash"}</button>)}
            </div>
            <button aria-label="Close inspector" onClick={() => setRightOpen(false)}><X size={16} /></button>
          </div>
          <div className="inspector-scroll">
            {inspectorTab === "references" && <>
              {openedFile && <section className="inspector-section file-connection-context" aria-label={`Connections for ${openedFile.name}`}><div className="inspector-heading"><span>File</span></div><strong>{openedFile.name}</strong><small>Connections created from this file</small></section>}
              <section className="inspector-section"><div className="inspector-heading"><span>Linked from</span><small>{incomingLinks.length}</small></div>{incomingLinks.length ? incomingLinks.map((link) => { const source = workspace.notes.find((note) => note.id === link.source.noteId); return <div className="connection-row reference-connection" key={link.id}><button className="reference-card" onPointerDown={(event) => beginLinkPress(link.source, { x: event.clientX, y: event.clientY })} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.source); } }} onClick={() => activateLink(link.source)}><div><FileText size={15} /><span>{source?.title ?? "Missing source"}</span></div><p>{link.context}</p><small>{link.source.kind}<ArrowRight size={12} /></small></button><button className="connection-unlink" aria-label={`Remove incoming link from ${source?.title ?? "missing source"}`} title="Remove link only" onClick={() => unlink(link.id)}><X size={13} /></button></div>; }) : <div className="empty-references"><Link2 size={19} /><p>No material points here yet.</p><span>Select an object or text and press ⌘K.</span></div>}</section>
              {!openedFile && noteOutgoingLinks.length > 0 && <section className="inspector-section" aria-label={`Links from note ${activeNote.title}`}><div className="inspector-heading"><span>Links from this note</span><small>{noteOutgoingLinks.length}</small></div>{noteOutgoingLinks.map(renderOutgoingConnection)}</section>}
              <section className="inspector-section"><div className="inspector-heading"><span>{openedFile ? "Links from this file" : "Links on this page"}</span><small>{outgoingLinks.length}</small></div>{outgoingLinks.map(renderOutgoingConnection)}</section>
            </>}
            {inspectorTab === "properties" && <>
              <section className="inspector-section settings-section"><div className="inspector-heading"><span>Note</span></div><label>Folder<select value={activeNote.folderId} onChange={(event) => applyWorkspace((current) => moveNote(current, activeNote.id, event.target.value))}>{workspace.folders.map((folder) => <option key={folder.id} value={folder.id}>{getFolderName(workspace, folder.id)}</option>)}</select></label><label>Page title<input value={activePage.title} onChange={(event) => updatePage((page) => ({ ...page, title: event.target.value }))} /></label><label>Template<select value={activePage.template} onChange={(event) => updatePage((page) => ({ ...page, template: event.target.value as PageTemplate, backgroundAssetId: undefined }))}><option value="plain">Plain</option><option value="ruled">Ruled</option><option value="grid">Grid</option><option value="dots">Dotted</option></select></label><button className="secondary-action" onClick={() => templateInput.current?.click()}><ImageIcon size={15} />Use image as template</button>{activePage.backgroundAssetId && <button className="remove-background" onClick={() => updatePage((page) => ({ ...page, backgroundAssetId: undefined }))}><Trash2 size={14} />Remove custom template</button>}</section>
              {selected && selectedTransform && <section className="inspector-section transform-properties"><div className="inspector-heading"><span>Selected {selected.kind}</span></div>{(["x", "y", "width", "height", "rotation"] as const).map((key) => <label key={key}>{key[0].toUpperCase() + key.slice(1)}<input type="number" value={Math.round(selectedTransform[key])} onChange={(event) => updateSelectedTransform(selected, { [key]: Number(event.target.value) }, true)} /></label>)}</section>}
              <section className="inspector-section local-card"><div className="local-icon"><Sparkles size={18} /></div><div><strong>Durable and local</strong><p>Notes use IndexedDB; attachments are separate blobs. Export a .lattice file for backup or transfer.</p></div></section>
            </>}
            {inspectorTab === "trash" && <section className="inspector-section trash-section"><div className="inspector-heading"><span>Recycle bin</span><small>{workspace.trash.length}</small></div>{workspace.trash.length ? workspace.trash.map((item) => <div className="trash-row" key={item.id}><div><Trash2 size={14} /><span><strong>{item.kind}</strong><small>{dateTimeFormatter.format(new Date(item.deletedAt))}</small></span></div><div><button aria-label="Restore item" onClick={() => restoreItem(item.id)}><ArchiveRestore size={14} /></button><button aria-label="Delete permanently" onClick={() => void permanentlyDelete(item.id)}><X size={14} /></button></div></div>) : <div className="empty-references"><Trash2 size={19} /><p>Trash is empty.</p></div>}</section>}
          </div>
        </aside>}
      </div>

      {!fileSystemOpen && <footer className={`bottom-navigation ${navigationTraceOpen ? "trace-open" : ""}`} aria-label="File path and navigation">
        <div className="navigation-cluster">
        <div className="bottom-history" aria-label="Navigation history">
          <button data-testid="back-button" className="history-bauble" aria-label="Back" title="Back" disabled={historyIndex === 0} onClick={() => moveNavigationHistory(-1)}><ArrowLeft size={16} /><span>Back</span></button>
          <button data-testid="forward-button" className="history-bauble" aria-label="Forward" title="Forward" disabled={historyIndex >= navHistory.length - 1} onClick={() => moveNavigationHistory(1)}><span>Forward</span><ArrowRight size={16} /></button>
        </div>
        <nav className={`breadcrumbs ${linkTrace.length ? "has-navigation-trace" : ""}`} aria-label="Current location">
          <button onClick={() => openDashboard()}>{workspace.title}</button><ChevronRight size={14} />
          {dashboardOpen ? <button className="current-crumb" onClick={() => openDashboard()}>Dashboard</button> : <>
            {path.map((folder) => <span className="crumb-part" key={folder.id}><button onClick={() => { showSidebar("files"); setFocusedFolderId(folder.id); }}>{folder.name}</button><ChevronRight size={14} /></span>)}
            {linkOriginNote && linkOriginStep && <span className="crumb-part linked-source-crumb" data-testid="link-origin-crumb"><button className="linked-source-button" title={`Linked from ${linkOriginNote.title}`} onClick={() => navigateTo(linkOriginNote.id, linkOriginStep.pageId, undefined, { linkTrace: linkTrace.slice(0, Math.max(0, linkTrace.lastIndexOf(linkOriginStep))) })}><Link2 size={11} /><span>{linkOriginNote.title}</span></button><ChevronRight size={14} /></span>}
            <span className="current-crumb">{activeNote.title}</span><ChevronRight size={14} /><span className="page-crumb">{activePage.title}</span>
            {linkTrace.length > 0 && <button ref={navigationTraceButtonRef} className="navigation-trace-trigger" aria-label={`Open navigation trace, ${navigationTraceSteps.length} steps`} aria-haspopup="dialog" aria-expanded={navigationTraceOpen} aria-controls="navigation-trace-popover" title="Show complete navigation trace" onClick={() => setNavigationTraceOpen((open) => !open)}><ListTree size={13} /><small>{navigationTraceSteps.length}</small></button>}
          </>}
        </nav>
        {navigationTraceOpen && linkTrace.length > 0 && <div ref={navigationTracePopoverRef} id="navigation-trace-popover" className="navigation-trace-popover" role="dialog" aria-modal="false" aria-labelledby="navigation-trace-title">
          <header><div><span>Linked journey</span><strong id="navigation-trace-title">Navigation trace</strong></div><button aria-label="Close navigation trace" onClick={() => { setNavigationTraceOpen(false); navigationTraceButtonRef.current?.focus(); }}><X size={14} /></button></header>
          <ol ref={navigationTraceListRef} className="navigation-trace-list" aria-label="Complete navigation trace">
            {navigationTraceSteps.map((step) => <li className={step.current ? "current" : ""} key={`${step.noteId}-${step.pageId}-${step.index}`}>
              <span className="trace-node" aria-hidden="true" />
              {step.current ? <span className="trace-current" aria-current="location"><strong>{activeNote.title}</strong><small>{getFolderName(workspace, activeNote.folderId)} · {activePage.title}</small></span> : step.note ? <button onClick={() => navigateTo(step.noteId, step.pageId, undefined, { linkTrace: linkTrace.slice(0, step.index) })}><strong>{step.note.title}</strong><small>{getFolderName(workspace, step.note.folderId)} · {step.page?.title ?? "Page unavailable"}</small></button> : <span className="trace-unavailable" aria-disabled="true"><strong>Unavailable note</strong><small>This earlier destination no longer exists</small></span>}
            </li>)}
          </ol>
          <footer><span>{navigationTraceSteps.length} steps</span><span>Newest location shown</span></footer>
        </div>}
        </div>
      </footer>}

      {linkPeek && linkPeekContent && <aside
        ref={linkPeekRef}
        className={`link-peek ${linkPeek.pinned ? "is-pinned" : ""} ${linkPeekExpanded ? "is-expanded" : ""} ${linkPeekFrame ? "is-custom-sized" : ""}`}
        style={linkPeekFrame ? { width: linkPeekFrame.width, height: linkPeekFrame.height, right: linkPeekFrame.right, bottom: linkPeekFrame.bottom } : undefined}
        role={linkPeek.pinned ? "dialog" : "status"}
        aria-label={`Link preview: ${linkPeekContent.title}`}
      >
        <button type="button" className="link-peek-resize-handle" aria-label="Resize link preview" title="Drag to resize preview" onPointerDown={beginLinkPeekResize} onPointerUp={endLinkPeekResize} onPointerCancel={endLinkPeekResize} />
        <header><span><Link2 size={14} />Focus preview</span><span className="link-peek-header-actions"><small>{linkPeekContent.type}</small><button aria-label={linkPeekExpanded ? "Restore link preview size" : "Expand link preview"} onClick={() => { setLinkPeekFrame(null); setLinkPeekExpanded((expanded) => !expanded); }}>{linkPeekExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button></span></header>
        <div className="link-peek-media-shell">
          <div ref={linkPeekMediaRef} className="link-peek-media" onWheel={handleLinkPeekWheel}>
            <div className="link-peek-viewport" style={{ width: `${linkPeekViewport.zoom * 100}%`, height: `${linkPeekViewport.zoom * 100}%`, marginInline: linkPeekViewport.zoom <= 1 ? "auto" : 0 }}>
              {linkPeekContent.preview
                ? linkPeekContent.preview.kind === "pdf" ? <PdfPreview sourceUrl={linkPeekContent.preview.url} page={linkPeekContent.preview.page ?? 1} label={linkPeekContent.preview.label} presentation="peek" onPageChange={() => undefined} /> : <div className="link-peek-image" role="img" aria-label={`Preview of ${linkPeekContent.preview.label}`} style={{ backgroundImage: `url(${linkPeekContent.preview.url})` }} />
                : <ModelFocusPreview workspace={workspace} target={linkPeek.target} assetUrls={assetUrls} label={linkPeekContent.title} />}
            </div>
          </div>
          <div className="link-peek-zoom" aria-label="Focus preview zoom controls">
            <button aria-label="Zoom out of focus preview" onClick={() => updateLinkPeekZoom(linkPeekViewport.zoom - .2)}><ZoomOut size={14} /></button>
            <button aria-label="Reset focus preview view" onClick={resetLinkPeekViewport}>{Math.round(linkPeekViewport.zoom * 100)}%</button>
            <button aria-label="Zoom into focus preview" onClick={() => updateLinkPeekZoom(linkPeekViewport.zoom + .2)}><ZoomIn size={14} /></button>
          </div>
        </div>
        <div className="link-peek-copy"><strong>{linkPeekContent.title}</strong><span>{linkPeekContent.detail}</span></div>
        <footer>
          <button onClick={() => setLinkPeek((current) => current ? { ...current, pinned: !current.pinned } : current)} aria-label={linkPeek.pinned ? "Unpin link preview" : "Pin link preview"}><Pin size={14} />{linkPeek.pinned ? "Unpin" : "Pin"}</button>
          <button onClick={() => { suppressNextLinkActivationRef.current = false; activateLink(linkPeek.target); }}>Open <ArrowUpRight size={14} /></button>
          <button aria-label="Close link preview" onClick={() => setLinkPeek(null)}><X size={14} /></button>
        </footer>
      </aside>}

      {pdfViewer && <div className="modal-backdrop pdf-viewer-backdrop" role="presentation" onMouseDown={() => setPdfViewer(null)}>
        <section className="pdf-viewer-modal" role="dialog" aria-modal="true" aria-label={`View ${pdfViewer.name}`} onMouseDown={(event) => event.stopPropagation()}>
          <header><span><FileText size={18} /><strong>{pdfViewer.name}</strong></span><div className="pdf-viewer-actions">{pdfViewer.fileId && explorerActions({ kind: "file", id: pdfViewer.fileId }, pdfViewer.name, [])}<button type="button" aria-label="Close PDF viewer" onClick={() => setPdfViewer(null)}><X size={18} /></button></div></header>
          {assetUrls[pdfViewer.assetId] ? <PdfPreview
            sourceUrl={assetUrls[pdfViewer.assetId]}
            page={pdfViewer.page}
            label={pdfViewer.name}
            presentation="viewer"
            onPageChange={(page) => setPdfViewer((current) => current ? { ...current, page } : current)}
          /> : <div className="asset-loading">Loading PDF…</div>}
        </section>
      </div>}

      {imageViewer && <div className="modal-backdrop media-viewer-backdrop" role="presentation" onMouseDown={() => setImageViewer(null)}>
        <section className="media-viewer-modal" role="dialog" aria-modal="true" aria-label={`View ${imageViewer.name}`} onMouseDown={(event) => event.stopPropagation()}>
          <header><span><ImageIcon size={18} /><strong>{imageViewer.name}</strong></span><div className="media-viewer-actions">
            <div className="media-viewer-zoom" aria-label="Image zoom controls">
              <button type="button" aria-label="Zoom out of image" onClick={() => updateImageViewerZoom(imageViewerZoom - .2)}><ZoomOut size={15} /></button>
              <button type="button" aria-label="Reset image zoom" onClick={() => { setImageViewerZoom(1); if (imageViewerScrollRef.current) { imageViewerScrollRef.current.scrollLeft = 0; imageViewerScrollRef.current.scrollTop = 0; } }}>{Math.round(imageViewerZoom * 100)}%</button>
              <button type="button" aria-label="Zoom into image" onClick={() => updateImageViewerZoom(imageViewerZoom + .2)}><ZoomIn size={15} /></button>
            </div>
            {imageViewer.fileId && explorerActions({ kind: "file", id: imageViewer.fileId }, imageViewer.name, [])}
            <button type="button" aria-label="Close image viewer" onClick={() => setImageViewer(null)}><X size={18} /></button>
          </div></header>
          <div ref={imageViewerScrollRef} className="media-viewer-scroll" onWheel={handleImageViewerWheel}>
            {/* Object URLs are device-local workspace assets, so framework image optimization is neither available nor desirable here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {assetUrls[imageViewer.assetId] ? <img src={assetUrls[imageViewer.assetId]} alt={imageViewer.name} style={{ width: `${imageViewerZoom * 100}%`, marginInline: imageViewerZoom <= 1 ? "auto" : 0 }} /> : <div className="asset-loading">Loading image…</div>}
          </div>
        </section>
      </div>}

      {linkDraft && <div className="modal-backdrop" role="presentation" onMouseDown={closeLinkDialog}>
        <div ref={linkDialogRef} className="link-modal" role="dialog" aria-modal="true" aria-labelledby="link-dialog-title" onKeyDown={trapDialogFocus} onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon"><Link2 size={20} /></div><div className="modal-copy"><span className="eyebrow">{pdfLinkDestination ? "PDF destination" : linkDraft.selections ? `${linkDraft.selections.length} content selection${linkDraft.selections.length === 1 ? "" : "s"}` : linkDraft.inlineBlockId ? "Text selection" : `${linkDraft.source.kind} object`}</span><h2 id="link-dialog-title">{pdfLinkDestination ? `Choose a page in ${pdfLinkDestination.label}` : "Choose a destination"}</h2><p>{pdfLinkDestination ? "Save an exact citation or keep a whole-document link." : "The selected content becomes the link. Backlinks are created automatically."}</p></div><button className="modal-close" aria-label="Close" onClick={closeLinkDialog}><X size={17} /></button>
          {pdfLinkDestination ? <div className="pdf-link-destination">
            <button type="button" className="pdf-link-back" onClick={() => setPdfLinkDestination(null)}><ChevronLeft size={15} />Back to destinations</button>
            {assetUrls[pdfLinkDestination.assetId] ? <PdfPreview
              sourceUrl={assetUrls[pdfLinkDestination.assetId]}
              page={pdfLinkDestination.page}
              label={pdfLinkDestination.label}
              onPageChange={(page) => setPdfLinkDestination((current) => current ? { ...current, page: Math.max(1, Math.min(current.pageCount ?? Number.MAX_SAFE_INTEGER, Math.floor(page))) } : current)}
              onPageCount={(pageCount) => setPdfLinkDestination((current) => current ? { ...current, pageCount, page: Math.min(current.page, pageCount) } : current)}
            /> : <div className="asset-loading">Loading PDF…</div>}
            <label className="pdf-link-page-input">PDF page number<input type="number" min={1} max={pdfLinkDestination.pageCount} value={pdfLinkDestination.page} onChange={(event) => { const requested = Number.parseInt(event.target.value, 10); if (!Number.isFinite(requested)) return; setPdfLinkDestination((current) => current ? { ...current, page: Math.max(1, Math.min(current.pageCount ?? Number.MAX_SAFE_INTEGER, requested)) } : current); }} /></label>
            <div className="pdf-link-actions"><button type="button" onClick={() => createLink(pdfLinkDestination.ref, pdfLinkDestination.label)}>Link whole document</button><button type="button" className="primary" onClick={() => createLink({ ...pdfLinkDestination.ref, pdfPage: pdfLinkDestination.page }, `${pdfLinkDestination.label} · Page ${pdfLinkDestination.page}`)}>Link to page {pdfLinkDestination.page}</button></div>
          </div> : <>
            <div className="modal-search"><Search size={16} /><input autoFocus value={linkSearch} onChange={(event) => setLinkSearch(event.target.value)} placeholder="Search notes and pages…" /></div>
            <div className="link-targets">{linkTargets.map((target) => <button key={`${target.ref.kind}-${target.ref.id}`} onClick={() => chooseLinkTarget(target)}>{target.ref.kind === "folder" ? <Folder size={17} /> : target.ref.kind === "image" ? <ImageIcon size={17} /> : <FileText size={17} />}<span><strong>{target.label}</strong><small>{target.detail}</small></span><ArrowRight size={15} /></button>)}</div>
            <button className="create-target" onClick={() => { const title = deriveLinkedNoteTitle(linkDraft.sourceText); const note = createEmptyNote(getDefaultFolderId(workspace, "new-notes"), title, "notebook"); createLink({ kind: "page", id: note.pages[0].id, noteId: note.id, pageId: note.pages[0].id }, note.title, note); }}><Plus size={16} />Create and link a notebook note</button>
          </>}
        </div>
      </div>}

      {noteDraft && <div className="modal-backdrop" role="presentation" onMouseDown={() => setNoteDraft(null)}>
        <form className="note-create-modal" role="dialog" aria-modal="true" aria-labelledby="note-create-title" onSubmit={(event) => { event.preventDefault(); createNote(noteDraft); }} onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon"><FilePlus2 size={20} /></div>
          <div className="modal-copy"><span className="eyebrow">Choose once</span><h2 id="note-create-title">Create a note</h2><p>The surface is permanent after creation, keeping each note focused.</p></div>
          <button type="button" className="modal-close" aria-label="Close" onClick={() => setNoteDraft(null)}><X size={17} /></button>
          <label className="create-field">Name<input autoFocus value={noteDraft.title} onChange={(event) => setNoteDraft({ ...noteDraft, title: event.target.value })} placeholder="Untitled note" /></label>
          <label className="create-field">Save in<select value={noteDraft.folderId} onChange={(event) => setNoteDraft({ ...noteDraft, folderId: event.target.value })}>{workspace.folders.map((folder) => <option key={folder.id} value={folder.id}>{getFolderName(workspace, folder.id)}</option>)}</select></label>
          <fieldset className="surface-choice"><legend>Permanent surface</legend><button type="button" className={noteDraft.mode === "notebook" ? "active" : ""} aria-pressed={noteDraft.mode === "notebook"} onClick={() => setNoteDraft({ ...noteDraft, mode: "notebook" })}><BookOpen size={19} /><span><strong>Notebook</strong><small>Ordered pages and reading flow</small></span></button><button type="button" className={noteDraft.mode === "canvas" ? "active" : ""} aria-pressed={noteDraft.mode === "canvas"} onClick={() => setNoteDraft({ ...noteDraft, mode: "canvas" })}><LayoutGrid size={19} /><span><strong>Canvas</strong><small>Open spatial workspace</small></span></button></fieldset>
          <label className="create-field">First page<select value={noteDraft.template} onChange={(event) => setNoteDraft({ ...noteDraft, template: event.target.value as PageTemplate })}><option value="plain">Plain</option><option value="ruled">Ruled</option><option value="grid">Grid</option><option value="dots">Dotted</option></select></label>
          <div className="create-actions"><button type="button" className="secondary-action" onClick={() => setNoteDraft(null)}>Cancel</button><button className="primary-action" type="submit">Create {noteDraft.mode === "notebook" ? "notebook" : "canvas"}</button></div>
        </form>
      </div>}

      {pendingMaterialImport && <div className="modal-backdrop" role="presentation" onMouseDown={() => setPendingMaterialImport(null)}>
        <div className="material-import-modal" role="dialog" aria-modal="true" aria-labelledby="material-import-title" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon">{pendingMaterialImport.file.type === "application/pdf" ? <FileText size={20} /> : <ImageIcon size={20} />}</div>
          <div className="modal-copy"><span className="eyebrow">Import into notebook</span><h2 id="material-import-title">How should this material be used?</h2><p>{pendingMaterialImport.file.name}</p></div>
          <button type="button" className="modal-close" aria-label="Close import choices" onClick={() => setPendingMaterialImport(null)}><X size={17} /></button>
          <div className="material-import-choices">
            {(pendingMaterialImport.file.type === "application/pdf" || pendingMaterialImport.file.type === "image/png") && <button type="button" onClick={() => { const { file } = pendingMaterialImport; setPendingMaterialImport(null); void importMaterial(file, true); }}><span className="import-choice-icon"><BookOpen size={21} /></span><span><strong>Use as notebook template</strong><small>Fill the page as a writable background. Multi-page PDFs continue across notebook pages.</small></span><ChevronRight size={16} /></button>}
            <button type="button" onClick={() => { const { file } = pendingMaterialImport; setPendingMaterialImport(null); void importMaterial(file); }}><span className="import-choice-icon"><BoxSelect size={21} /></span><span><strong>Place as a separate element</strong><small>Move, resize, rotate, link, or remove it like any other notebook object.</small></span><ChevronRight size={16} /></button>
          </div>
        </div>
      </div>}

      {helpOpen && <div className="modal-backdrop" role="presentation" onMouseDown={() => setHelpOpen(false)}><div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-icon"><CircleHelp size={20} /></div><div className="modal-copy"><span className="eyebrow">Lattice basics</span><h2 id="help-title">Work locally, link deeply.</h2><p>Use the File system surface for folders and imported material. Select text or an object and press ⌘K to create a durable connection. Hold a link to peek without navigating.</p></div><button className="modal-close" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={17} /></button><div className="help-grid"><span><kbd>V</kbd>Select</span><span><kbd>T</kbd>Text</span><span><kbd>D</kbd>Draw</span><span><kbd>L</kbd>Lasso link</span><span><kbd>⌘ K</kbd>Deep link</span><span><kbd>⇧ Enter</kbd>Pin link peek</span><span><kbd>⌥ ←/→</kbd>History</span><span><kbd>Esc</kbd>Close</span></div></div></div>}

      {saveError && <div className="save-error-banner" role="alert">{saveError}<button onClick={() => setSaveError(null)} aria-label="Dismiss save error"><X size={14} /></button></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
