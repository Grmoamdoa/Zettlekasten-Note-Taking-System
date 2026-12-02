"use client";

import {
  Activity, ArchiveRestore, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, BoxSelect, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  Circle, CircleHelp, Clock3, Copy, Download, Eye, FilePlus2, FileStack, FileText, Folder, FolderOpen, Globe2, Info,
  FolderInput, FolderPlus, GripVertical, Highlighter, Image as ImageIcon, LayoutGrid, Link2, List as ListIcon, ListOrdered, ListTree,
  LayoutDashboard, Maximize2, Menu, Minimize2, MoreHorizontal, MousePointer2, PanelLeftClose, PenLine, Pin, Plus, Redo2,
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Columns3, CopyPlus, MoveDiagonal2, RotateCw, Rows3, Search, Settings, Settings2, Shapes, Sparkles, Square, StickyNote, Trash2, Triangle, Type, Undo2,
  Upload, X, ZoomIn, ZoomOut,
} from "lucide-react";
import {
  CSSProperties, Fragment, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from "react";
import { PdfPreview } from "./pdf-preview";
import { RichTextBlock, InlineLinkTarget, sanitizeRichText } from "./rich-text-block";
import { formatElementAtRange, inlineCaretRangeAtBoundary, listTypeAtRange, toggleListAtRange } from "./rich-text-format";
import { contiguousHitTextSlices, expandHitIndexesToWholeWords, lassoContainsTextCharacter, rectangularTextWrapExclusions } from "./text-layout";
import { clampGroupTranslation, clampTransformPositionToBounds, clampTransformToBounds, DEFAULT_TRANSFORM_MINIMUM, NOTEBOOK_PAGE_BOUNDS, pointInPolygon, polylineIntersectsPolygon, resizeDimensionsFromWorldDelta, TEXT_BOX_MINIMUM } from "./geometry";
import { starterWorkspace } from "./starter-workspace";
import { createFreshWorkspace } from "./fresh-workspace";
import {
  addNotebookTemplate, applyNotebookTemplate, expandNotebookTemplatePages, ArrowGeometry, Attachment, backlinksFor, commitHistory, createEmptyNote, createFolder, createHistory, createId,
  createPage as createModelPage, directOutgoingFor, duplicatePage as duplicateModelPage, folderPath, getFolderName,
  getDefaultFolderId, HistoryState, isWorkspaceDocument, ensureWorkspaceDefaults, assignUnassignedNoteOrigins, LinkRecord, migrateLegacyWorkspace, migrateWorkspaceV2, migrateWorkspaceV3, moveWorkspaceItems, normalizeNoteTitle,
  mostActiveNote, moveNote, Note, noteActivity, ObjectRef, outgoingFor, Page, PageTemplate, recordNoteEditSession, recordNoteOpen, redoHistory, validateWorkspaceMove,
  deriveLinkedNoteTitle, linkedNotesAwaitingContent, nameLinkedNote, newestNotebookTemplates, normalizeWebLink, NotebookTemplate, removeTrashItem, renameFile, renameFolder, renameNote, renamePage, reorderPage, restoreTrashItem, stripHtml, TextBlock, webLinkLabel,
  Transform, trashFile, trashFolder, trashNote, trashPage, trashWorkspaceItems, undoHistory, unlinkWorkspaceLink,
  FolderTrashPayload, ViewMode, WORKSPACE_SCHEMA_VERSION, WorkspaceDocument, WorkspaceFile,
  DEFAULT_ARROW_GEOMETRY, ShapeType,
} from "./workspace-model";
import { AttachmentWrite, createWorkspaceStorage, dataUrlToBlob } from "./workspace-storage";
import { renderedFirstLineBaselineOffset } from "./baseline-metrics";
import { objectSnapGuides, pageSnapGuides, resolveResizeSnap, resolveSnap, SnapGuide } from "./snap-engine";
import { alignGeometry, distributeGeometry, equalizeGeometry, repeatGeometry } from "./multi-selection";
import { builtInTemplateGuides, deleteTemplateLayout, detachOrRemoveMissingLayoutFields, fieldsForPage, layoutHasSourcePage, layoutSynchronizationConflicts, TemplateFieldDefinition, TemplateGuide } from "./template-layout-model";
import { applyTemplateLayout, instantiateLayoutsForNewPage, previewTemplateLayoutApplication, saveTemplateLayout, TemplateLayout } from "./template-layout-model";
import { TemplateLayoutDesigner, TemplateLayoutDraft } from "./template-layout-designer";
import { analyzeImageTemplate, analyzePdfTemplate, FieldSuggestion, formatFieldSuggestions, SuggestionFormat } from "./template-analysis";
import { PathWeaveDialog } from "./path-weave-dialog";
import { ActiveProjectTrace, appendProjectTrace, repairProjectTrace, seedTraceFromOrigin, TraceNavigation, traceNavigationForFile, updateCurrentTraceStation } from "./navigation-trace-model";
import { centeredNavigationCollides, constrainNavigationAroundSheet } from "./navigation-chrome-geometry";
import { canvasWheelIntent, zoomCanvasAtPoint, zoomCanvasWithWheel } from "./canvas-viewport";
import { ZoomControls } from "./zoom-controls";
import { canvasContentBounds, fitCanvasViewport, notebookFitZoomPercent } from "./zoom-geometry";
import { buildReferencesGraph } from "./references-graph";
import { ReferencesMap, type ReferencesMapConnection, type ReferencesMapNode } from "./references-map";
import { ApplicationSettingsDialog } from "./application-settings";
import { ColorTheme, readColorTheme, readUiSize, UiSize, writeColorTheme, writeUiSize } from "./interface-settings";
import {
  DEFAULT_TOOLBAR_PREFERENCES, lineSpacingOptionsFor, readToolbarPreferences, TOOLBAR_CONTROL_GROUP,
  ToolbarControlId, ToolbarPreferences, writeToolbarPreferences,
} from "./toolbar-settings";
import { readWorkspaceLocation, writeWorkspaceLocation } from "./workspace-location";
import { primitiveArrowHeadPath, primitiveArrowPath, primitiveArrowVisiblePath, reframeArrowControl, type ArrowControlName } from "./shape-geometry";

const shortDateFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
const dateTimeFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const documentKind = (note: Pick<Note, "mode">) => note.mode === "canvas" ? "canvas" : "note";
const documentKindTitle = (note: Pick<Note, "mode">) => note.mode === "canvas" ? "Canvas" : "Note";

type Tool = "select" | "text" | "draw" | "shape" | "lasso" | "delete";
type SidebarTab = "files" | "pages" | "search";
type InspectorTab = "references" | "properties";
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
type LinkTraceStep = { noteId: string; pageId: string; linkId?: string; label?: string; sourceKind?: string; targetKind?: string };
type NoteNavEntry = { kind: "note"; noteId: string; pageId: string; selected?: SelectedObject; fileId?: string; canvas: Note["canvas"]; notebookZoom: number; scrollX: number; scrollY: number; linkTrace: LinkTraceStep[]; activeTrace?: ActiveProjectTrace };
type DirectoryNavEntry = { kind: "directory"; folderId: string | null; selection: ExplorerRef | null; scope: ExplorerScope; activeTrace?: ActiveProjectTrace };
type DashboardNavEntry = { kind: "dashboard" };
type ReferencesNavEntry = { kind: "references" };
type NavEntry = NoteNavEntry | DirectoryNavEntry | DashboardNavEntry | ReferencesNavEntry;
type TransformGesture = {
  ref: SelectedObject;
  action: "move" | "resize" | "rotate";
  start: { x: number; y: number };
  original: Transform;
  originals: Map<string, Transform>;
  textIds: string[];
  guides: SnapGuide[];
  baselineOffset: number;
};
type ArrowHandleGesture = {
  ref: SelectedObject;
  handle: ArrowHandle;
  block: TextBlock;
};
type TextCreationGesture = { start: { x: number; y: number }; current: { x: number; y: number }; preview?: Transform; guides: SnapGuide[]; bypass: boolean };
type SelectionMarquee = { start: { x: number; y: number }; current: { x: number; y: number } };
type PrecisionMeasurement = { x: number; y: number; width: number; height: number };
type LayoutSampleStyle = "notes" | "lorem" | "labels";
type LayoutApplyDialog = { layoutId: string; scope: "current" | "selected" | "matching"; pageIds: string[]; sampleWriting: boolean; sampleStyle: LayoutSampleStyle };
type LayoutAction = "edit" | "apply";
type NoteDraft = { title: string; folderId: string; mode: ViewMode; template: PageTemplate };
type PendingMaterialImport = {
  files: File[];
  source: "dashboard" | "note";
  kind: "material" | "template";
  templateStep?: "choices" | "saved-layout" | "suggest-format";
  layoutId?: string;
  layoutScope?: "current" | "all";
};
type TemplateImportOptions = { asTemplate?: boolean; savedLayoutId?: string; layoutScope?: "current" | "all"; analyze?: boolean; suggestionFormat?: SuggestionFormat };
type PdfViewerState = { assetId: string; name: string; page: number; fileId?: string };
type ImageViewerState = { assetId: string; name: string; fileId?: string };
type PdfLinkDestination = { ref: ObjectRef; label: string; assetId: string; page: number; pageCount?: number };
type LinkPeekState = { target: ObjectRef; authoredLink?: LinkRecord; pinned: boolean; x: number; y: number };
type LinkPeekFrame = { width: number; height: number; right: number; bottom: number };
type LinkPeekResize = LinkPeekFrame & { startX: number; startY: number };

const LAYOUT_SAMPLE_LINES = [
  "Capture the useful detail.",
  "Connect it to the next idea.",
  "Leave room for a question.",
  "Review this at the end of the week.",
  "Follow up with a concrete next step.",
];
const LAYOUT_LOREM_LINES = [
  "Lorem ipsum dolor sit amet.",
  "Consectetur adipiscing elit.",
  "Sed do eiusmod tempor.",
  "Ut labore et dolore magna aliqua.",
  "Viverra maecenas accumsan lacus.",
];

const sampleWritingForField = (field: TemplateFieldDefinition, index: number, style: LayoutSampleStyle) => {
  if (style === "labels") return [field.name];
  const lineHeight = (field.fontSize ?? 17) * (field.lineHeight ?? 1.6);
  const lineCount = Math.max(1, Math.min(LAYOUT_SAMPLE_LINES.length, Math.floor((field.rect.height - field.padding.top - field.padding.bottom) / Math.max(1, lineHeight))));
  if (style === "lorem") {
    if (!field.multiline) return [LAYOUT_LOREM_LINES[index % LAYOUT_LOREM_LINES.length]];
    return Array.from({ length: lineCount }, (_, offset) => LAYOUT_LOREM_LINES[(index + offset) % LAYOUT_LOREM_LINES.length]);
  }
  const name = field.name.toLowerCase();
  if (name.includes("date")) return ["May 12, 2026"];
  if (name.includes("week")) return ["Week 20"];
  if (!field.multiline) return [name.includes("habit") ? ["Drink water", "Read 20 pages", "Take a walk"][index % 3] : "Sample entry"];
  return Array.from({ length: lineCount }, (_, offset) => LAYOUT_SAMPLE_LINES[(index + offset) % LAYOUT_SAMPLE_LINES.length]);
};
type FormatToolbarPosition = { x: number; y: number };
type ExplorerRef = { kind: "folder" | "note" | "file"; id: string };
type ExplorerRename = ExplorerRef & { value: string };
type ExplorerView = "icons" | "list";
type ExplorerScope = "all" | "folders" | "notes" | "files" | "recent" | "trash";
type ExplorerMoveDialog = { items: ExplorerRef[]; destinationFolderId: string };
type FormatState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  highlight: boolean;
  fontSize?: number;
};
type EditorRange = { editorId: string; range: Range };
type EditorTextOffsets = { editorId: string; start: number; end: number };

function ExplorerConnectionsMenu({ name, connections, onClose, onRepair, onOpen, onUnlink }: {
  name: string;
  connections: LinkRecord[];
  onClose: () => void;
  onRepair: (link: LinkRecord) => void;
  onOpen: (target: ObjectRef, link?: LinkRecord) => void;
  onUnlink: (linkId: string) => void;
}) {
  return <section className="explorer-menu-connections" aria-label={`Connections for ${name}`}>
    <header><span>Connections</span><small>{connections.length}</small></header>
    {connections.length ? connections.map((link) => <div className={`explorer-menu-connection ${link.broken ? "broken" : ""}`} key={link.id}>
      <button role="menuitem" aria-label={`${link.broken ? "Repair" : "Open"} connection to ${link.label}`} onClick={(event) => { event.stopPropagation(); onClose(); if (link.broken) onRepair(link); else onOpen(link.target, link); }}><Link2 size={13} /><span>{link.label}</span></button>
      <button className="explorer-menu-unlink" role="menuitem" aria-label={`Remove connection to ${link.label}`} onClick={(event) => { event.stopPropagation(); onUnlink(link.id); }}><X size={12} /></button>
    </div>) : <span className="explorer-menu-empty">No connections yet</span>}
  </section>;
}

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

export const workspaceStorage = createWorkspaceStorage<WorkspaceDocument>({
  schemaVersion: WORKSPACE_SCHEMA_VERSION,
  validate: isWorkspaceDocument,
  migrations: [
    { from: 1, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateLegacyWorkspace },
    { from: 2, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateWorkspaceV2 },
    { from: 3, to: WORKSPACE_SCHEMA_VERSION, migrate: migrateWorkspaceV3 },
  ],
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

const emptyFormatState = (): FormatState => ({ bold: false, italic: false, underline: false, unorderedList: false, orderedList: false, highlight: false, fontSize: undefined });

const rangeIsInsideEditor = (range: Range, editor: HTMLElement) => editor.contains(range.startContainer)
  && editor.contains(range.endContainer);

const editorForNode = (node: Node | null): HTMLDivElement | null => {
  const element = node instanceof Element ? node : node?.parentElement;
  return element?.closest<HTMLDivElement>("[data-editor-id]") ?? null;
};

const editorRangeBelongsTo = (saved: EditorRange | null, editor: HTMLElement) => !!saved
  && saved.editorId === editor.dataset.editorId
  && rangeIsInsideEditor(saved.range, editor);

const currentFormatState = (editor?: HTMLElement | null): FormatState => {
  if (!editor) return emptyFormatState();
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || !rangeIsInsideEditor(range, editor)) return emptyFormatState();
  const anchorElement = formatElementAtRange(editor, range);
  const fontSize = anchorElement && editor.contains(anchorElement)
    ? Number.parseFloat(window.getComputedStyle(anchorElement).fontSize)
    : undefined;
  const commandState = (command: string) => {
    if (typeof document.queryCommandState !== "function") return false;
    try { return document.queryCommandState(command); }
    catch { return false; }
  };
  const closestFormat = (selector: string) => {
    const match = anchorElement?.closest(selector);
    return !!match && editor.contains(match);
  };
  const hasHighlight = (() => {
    let element: HTMLElement | null = anchorElement;
    while (element && element !== editor) {
      const background = element.style.backgroundColor.trim().toLowerCase();
      if (background && background !== "transparent" && background !== "rgba(0, 0, 0, 0)") return true;
      element = element.parentElement;
    }
    return false;
  })();
  return {
    bold: closestFormat("strong, b") || commandState("bold"),
    italic: closestFormat("em, i") || commandState("italic"),
    underline: closestFormat("u") || commandState("underline"),
    unorderedList: closestFormat("ul") || commandState("insertUnorderedList"),
    orderedList: closestFormat("ol") || commandState("insertOrderedList"),
    highlight: hasHighlight,
    fontSize: Number.isFinite(fontSize) ? fontSize : undefined,
  };
};

const nonEmptyRangeBelongsToEditor = (range: Range, editor: HTMLElement) => !range.collapsed
  && rangeIsInsideEditor(range, editor);

const authoredTextLength = (node: Node): number => {
  if (node instanceof Element && node.closest("[data-wrap-exclusion]")) return 0;
  if (node instanceof Text) return node.data.length;
  return [...node.childNodes].reduce((total, child) => total + authoredTextLength(child), 0);
};

const authoredTextOffsetAtBoundary = (editor: HTMLElement, container: Node, offset: number) => {
  let total = 0;
  let found = false;
  const visit = (node: Node) => {
    if (found || (node instanceof Element && node.closest("[data-wrap-exclusion]"))) return;
    if (node === container) {
      if (node instanceof Text) total += Math.max(0, Math.min(offset, node.data.length));
      else [...node.childNodes].slice(0, Math.max(0, offset)).forEach((child) => { total += authoredTextLength(child); });
      found = true;
      return;
    }
    if (node instanceof Text) {
      total += node.data.length;
      return;
    }
    [...node.childNodes].forEach(visit);
  };
  visit(editor);
  return found ? total : null;
};

const selectionTextOffsets = (range: Range, editor: HTMLElement) => {
  if (!rangeIsInsideEditor(range, editor)) return null;
  const start = authoredTextOffsetAtBoundary(editor, range.startContainer, range.startOffset);
  const end = authoredTextOffsetAtBoundary(editor, range.endContainer, range.endOffset);
  return start === null || end === null ? null : { start, end };
};

const editorBoundaryAtTextOffset = (editor: HTMLElement, requestedOffset: number) => {
  let remaining = Math.max(0, requestedOffset);
  let lastText: Text | null = null;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest("[data-wrap-exclusion]")) continue;
    lastText = node;
    if (remaining <= node.data.length) return { node, offset: remaining };
    remaining -= node.data.length;
  }
  return lastText ? { node: lastText, offset: lastText.data.length } : null;
};

const editorRangeAtTextOffsets = (editor: HTMLElement, offsets: EditorTextOffsets) => {
  const start = editorBoundaryAtTextOffset(editor, offsets.start);
  const end = editorBoundaryAtTextOffset(editor, offsets.end);
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
};

const applyStyleToTextRange = (editor: HTMLElement, range: Range, property: string, value: string) => {
  const offsets = selectionTextOffsets(range, editor);
  if (!offsets || offsets.start === offsets.end) return null;
  const segments: Array<{ node: Text; start: number; end: number }> = [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest("[data-wrap-exclusion]")) continue;
    let intersects = false;
    try { intersects = range.intersectsNode(node); }
    catch { intersects = false; }
    if (!intersects) continue;
    const start = node === range.startContainer ? Math.max(0, Math.min(range.startOffset, node.data.length)) : 0;
    const end = node === range.endContainer ? Math.max(0, Math.min(range.endOffset, node.data.length)) : node.data.length;
    if (end > start) segments.push({ node, start, end });
  }
  if (!segments.length) return null;

  [...segments].reverse().forEach(({ node, start, end }) => {
    let selectedNode = node;
    if (end < selectedNode.data.length) selectedNode.splitText(end);
    if (start > 0) selectedNode = selectedNode.splitText(start);
    const parent = selectedNode.parentElement;
    if (parent?.tagName === "SPAN" && parent.childNodes.length === 1) {
      parent.style.setProperty(property, value);
      return;
    }
    const span = document.createElement("span");
    span.style.setProperty(property, value);
    selectedNode.replaceWith(span);
    span.appendChild(selectedNode);
  });

  return editorRangeAtTextOffsets(editor, { editorId: editor.dataset.editorId ?? "", ...offsets });
};

const isTextBlockFrameHit = (event: ReactPointerEvent<HTMLDivElement>) => {
  const target = event.target as HTMLElement;
  if (target.closest(".rich-editor, .inline-deep-link, .block-drag-handle, .resize-handle, .rotate-handle, .link-cue")) return false;
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  // The selectable frame includes its visible border and padded gutter while
  // leaving the complete authored editing surface to normal text interaction.
  const frame = 8;
  return event.clientX - rect.left <= frame || rect.right - event.clientX <= frame
    || event.clientY - rect.top <= frame || rect.bottom - event.clientY <= frame;
};

const fontStack = (font: string) => font === "Monospace"
  ? "var(--font-geist-mono), monospace"
  : font === "Source Serif 4"
    ? '"Source Serif 4", Georgia, "Times New Roman", serif'
    : font === "Georgia"
      ? 'Georgia, "Times New Roman", serif'
      : "var(--font-geist-sans), Inter, sans-serif";

const defaultBlockFontSize = (kind: TextBlock["kind"]) => kind === "title" ? 54 : kind === "body" ? 24 : 17;

// The filmstrip uses a tighter reveal radius and a deliberately smaller hide
// radius so a near miss does not pop it open, while leaving it does not require
// a long pointer journey away from the rail.
const FILMSTRIP_REVEAL_DISTANCE = 44;
const FILMSTRIP_HIDE_DISTANCE = 20;
const FILMSTRIP_HIDE_HORIZONTAL_DISTANCE = 8;
const CONTINUOUS_PAGE_OVERSCROLL_THRESHOLD = 234;
const CONTINUOUS_PAGE_OVERSCROLL_WINDOW = 480;
const CONTINUOUS_PAGE_OVERSCROLL_ARM_DELAY = 90;
const CONTINUOUS_PAGE_OVERSCROLL_GESTURE_PAUSE = 180;
const CONTINUOUS_PAGE_OVERSCROLL_UNLOCK_DELAY = 700;

type ProximityRect = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

const unionElementRects = (...elements: Array<HTMLElement | null>): ProximityRect | null => {
  const rects = elements
    .map((element) => element?.getBoundingClientRect())
    .filter((rect): rect is DOMRect => !!rect && rect.width > 0 && rect.height > 0);
  if (!rects.length) return null;
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
    top: Math.min(...rects.map((rect) => rect.top)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  };
};

const pointIsNearRect = (
  point: { clientX: number; clientY: number },
  rect: ProximityRect | null,
  horizontalDistance: number,
  verticalDistance = horizontalDistance,
) => !!rect
  && point.clientX >= rect.left - horizontalDistance && point.clientX <= rect.right + horizontalDistance
  && point.clientY >= rect.top - verticalDistance && point.clientY <= rect.bottom + verticalDistance;

const fieldGuides = (field: TemplateFieldDefinition, layoutId: string): SnapGuide[] => [
  { id: `${layoutId}-${field.id}-left`, axis: "x", position: field.rect.x, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-center-x`, axis: "x", position: field.rect.x + field.rect.width / 2, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-right`, axis: "x", position: field.rect.x + field.rect.width, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-top`, axis: "y", position: field.rect.y, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-center-y`, axis: "y", position: field.rect.y + field.rect.height / 2, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-bottom`, axis: "y", position: field.rect.y + field.rect.height, kind: "field", priority: 0 },
  { id: `${layoutId}-${field.id}-baseline`, axis: "baseline", position: field.rect.y + renderedFirstLineBaselineOffset({ fontFamily: field.fontFamily ?? "Inter", fontSize: field.fontSize ?? 17, lineHeight: field.lineHeight ?? 1.6, paddingTop: field.padding.top }), kind: "field", priority: 0 },
];

const objectTransform = (page: Page, ref: SelectedObject): Transform | undefined => {
  if (ref.kind === "text" || ref.kind === "shape") return page.blocks.find((item) => item.id === ref.id);
  if (ref.kind === "image" || ref.kind === "pdf") return page.attachments.find((item) => item.id === ref.id);
  return page.regions.find((item) => item.id === ref.id);
};

const sameTransform = (first: Transform, second: Transform) => first.x === second.x && first.y === second.y
  && first.width === second.width && first.height === second.height && first.rotation === second.rotation;

/** Move controls inward only when an already-stored object crosses a page edge. */
const notebookControlStyle = (transform: Transform, enabled: boolean): CSSProperties | undefined => {
  if (!enabled) return undefined;
  const inset = 4;
  const fit = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));
  const value = (number: number) => `${Math.round(number * 1000) / 1000}px`;
  return {
    ["--drag-handle-left" as string]: value(fit(-20, inset - transform.x, NOTEBOOK_PAGE_BOUNDS.width - inset - transform.x - 19)),
    ["--drag-handle-top" as string]: value(fit(8, inset - transform.y, NOTEBOOK_PAGE_BOUNDS.height - inset - transform.y - 24)),
    ["--resize-handle-right" as string]: value(fit(-9, transform.x + transform.width - (NOTEBOOK_PAGE_BOUNDS.width - inset), transform.x + transform.width - (inset + 18))),
    ["--resize-handle-bottom" as string]: value(fit(-9, transform.y + transform.height - (NOTEBOOK_PAGE_BOUNDS.height - inset), transform.y + transform.height - (inset + 18))),
    ["--rotate-handle-top" as string]: value(fit(-31, inset - transform.y, NOTEBOOK_PAGE_BOUNDS.height - inset - transform.y - 18)),
  } as CSSProperties;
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

const textFlowContainer = (node: Text, editor: HTMLElement) => {
  const blockTags = new Set(["ADDRESS", "BLOCKQUOTE", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "P", "PRE"]);
  for (let element = node.parentElement; element && element !== editor; element = element.parentElement) {
    if (blockTags.has(element.tagName)) return element;
  }
  return editor;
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
    const segments: Array<{ node: Text; start: number; end: number }> = [];
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const next = cursor + node.data.length;
      const start = Math.max(0, slice.start - cursor);
      const end = Math.min(node.data.length, slice.end - cursor);
      if (start < end && !node.parentElement?.closest("a.inline-deep-link")) segments.push({ node, start, end });
      cursor = next;
      if (cursor >= slice.end) break;
    }
    segments.reverse().forEach(({ node, start, end }) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      range.surroundContents(makeInlineAnchor(target, selection.source.id));
    });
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
  onLinkActivate: (target: ObjectRef, link?: LinkRecord) => void;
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
            stroke={["#2d4058", "#000", "#000000", "#111", "#111111", "#171717", "#242424"].includes(stroke.color.toLowerCase()) ? "var(--default-stroke, #2d4058)" : stroke.color}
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
              onClick={(event) => { event.stopPropagation(); onLinkActivate(link.target, link); }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); onLinkPreview?.(link.target); }
                else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onLinkActivate(link.target, link); }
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

type PrimitiveShapeSvgProps = {
  shapeType: ShapeType;
  arrow?: ArrowGeometry;
  width?: number;
  height?: number;
};

/** Pure SVG renderer shared by authored shapes and Focus Preview. */
function PrimitiveShapeSvg({ shapeType, arrow = DEFAULT_ARROW_GEOMETRY, width = 100, height = 100 }: PrimitiveShapeSvgProps) {
  return <svg className="shape-primitive-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {shapeType === "circle" && <ellipse cx="50" cy="50" rx="43" ry="43" />}
    {shapeType === "square" && <rect x="8" y="8" width="84" height="84" rx="3" />}
    {shapeType === "triangle" && <polygon points="50,7 93,91 7,91" />}
    {shapeType === "arrow" && <>
      <path d={primitiveArrowVisiblePath(arrow, width, height)} />
      <path className="shape-arrowhead" d={primitiveArrowHeadPath(arrow, width, height)} />
    </>}
  </svg>;
}

function ModelFocusPreview({ workspace, target, assetUrls, label, darkMode }: {
  workspace: WorkspaceDocument;
  target: ObjectRef;
  assetUrls: Record<string, string>;
  label: string;
  darkMode: boolean;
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
  if (target.kind === "web") {
    return <div ref={previewRef} className="model-focus-preview file-focus-preview web-focus-preview" role="img" aria-label={`Preview of ${label}`}>
      <Globe2 size={68} /><span>Opens safely in a new browser tab</span>
    </div>;
  }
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
  const linkedPrimitiveIds = new Set(workspace.links.filter((link) => !link.broken).map((link) => link.source.id));
  return <div ref={previewRef} className={`model-focus-preview page-focus-preview ${subject ? "object-focus-preview" : "whole-page-focus-preview"}`} role="img" aria-label={`Preview of ${label}`}>
    {!subject && <span className="focus-preview-scroll-extent" aria-hidden="true" style={{ width: 820 * scale, height: 1060 * scale }} />}
    <div className={`focus-preview-page template-${page.template} ${darkMode && !page.backgroundAssetId ? "dark-page" : ""}`} style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}>
      {page.blocks.map((block) => {
        const focused = block.id === target.id;
        const linkedPrimitive = !!block.shapeType && linkedPrimitiveIds.has(block.id);
        return <div
          key={block.id}
          className={`focus-preview-block ${focused ? "focused" : ""} ${block.shapeType ? `focus-preview-primitive focus-preview-primitive-${block.shapeType}` : ""} ${linkedPrimitive ? "linked-object" : ""}`}
          style={{ left: block.x, top: block.y, width: block.width, height: block.height, transform: `rotate(${block.rotation}deg)`, fontFamily: fontStack(block.fontFamily ?? note.font), fontSize: block.fontSize, lineHeight: block.lineHeight ?? note.lineHeight }}
          {...(block.shapeType ? {} : { dangerouslySetInnerHTML: { __html: block.html } })}
        >
          {block.shapeType && <div className={`shape-primitive shape-primitive-${block.shapeType}`}>
            <PrimitiveShapeSvg
              shapeType={block.shapeType}
              arrow={block.arrow}
              width={block.width}
              height={block.height}
            />
          </div>}
        </div>;
      })}
      <svg viewBox="0 0 820 1060" aria-hidden="true">{page.strokes.map((item) => <polyline key={item.id} points={item.points.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke={item.id === target.id ? "var(--link)" : item.color} strokeWidth={item.size} strokeLinecap="round" strokeLinejoin="round" />)}</svg>
      {page.attachments.map((attachment) => <div key={attachment.id} className={`focus-preview-attachment ${attachment.id === target.id ? "focused" : ""}`} style={{ left: attachment.x, top: attachment.y, width: attachment.width, height: attachment.height, transform: `rotate(${attachment.rotation}deg)`, backgroundImage: attachment.mime.startsWith("image/") && assetUrls[attachment.assetId] ? `url(${assetUrls[attachment.assetId]})` : undefined }}>{attachment.mime === "application/pdf" && <FileText size={48} />}</div>)}
    </div>
  </div>;
}

function TransformHandles({ onResize, onRotate, onGestureMove, onGestureEnd }: {
  onResize: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onRotate: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onGestureMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onGestureEnd: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <>
      <button type="button" className="rotate-handle" aria-label="Rotate selected object" onPointerDown={onRotate} onPointerMoveCapture={(event) => { event.stopPropagation(); onGestureMove(event); }} onPointerUp={onGestureEnd} onPointerCancel={onGestureEnd} onLostPointerCapture={onGestureEnd}><RotateCw size={12} /></button>
      <button type="button" className="resize-handle" aria-label="Resize selected object" title="Drag to resize" onPointerDown={onResize} onPointerMoveCapture={(event) => { event.stopPropagation(); onGestureMove(event); }} onPointerUp={onGestureEnd} onPointerCancel={onGestureEnd} onLostPointerCapture={onGestureEnd} />
    </>
  );
}

type ArrowHandle = ArrowControlName;

function PrimitiveShape({ block, selected, onArrowHandlePointerDown, onArrowHandlePointerMove, onArrowHandlePointerEnd, onArrowHandleKeyDown, onArrowStrokePointerDown }: {
  block: TextBlock;
  selected: boolean;
  onArrowHandlePointerDown: (event: ReactPointerEvent<HTMLButtonElement>, handle: ArrowHandle) => void;
  onArrowHandlePointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onArrowHandlePointerEnd: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onArrowHandleKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>, handle: ArrowHandle) => void;
  onArrowStrokePointerDown: (event: ReactPointerEvent<SVGPathElement>) => void;
}) {
  if (!block.shapeType) return null;
  const arrow = block.arrow ?? DEFAULT_ARROW_GEOMETRY;
  const pointStyle = (point: { x: number; y: number }): CSSProperties => ({ left: `${point.x * 100}%`, top: `${point.y * 100}%` });
  const label = `${block.shapeType[0].toUpperCase()}${block.shapeType.slice(1)} shape`;
  return <div className={`shape-primitive shape-primitive-${block.shapeType}`} role="group" aria-label={label}>
    <PrimitiveShapeSvg shapeType={block.shapeType} arrow={arrow} width={block.width} height={block.height} />
    {block.shapeType === "arrow" && !arrow.bend && <svg className="shape-arrow-hit-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path data-testid={`arrow-shaft-hit-${block.id}`} d={primitiveArrowPath(arrow)} onPointerDown={onArrowStrokePointerDown} onClick={(event) => event.stopPropagation()} /></svg>}
    {block.shapeType === "arrow" && selected && (Object.keys(arrow) as ArrowHandle[]).filter((handle) => !!arrow[handle]).map((handle) => <button
      key={handle}
      type="button"
      className={`arrow-point-handle arrow-point-${handle}`}
      style={pointStyle(arrow[handle]!)}
      aria-label={`Move arrow ${handle}`}
      title={`Move arrow ${handle}`}
      onPointerDown={(event) => onArrowHandlePointerDown(event, handle)}
      onPointerMoveCapture={(event) => { event.stopPropagation(); onArrowHandlePointerMove(event); }}
      onPointerUp={(event) => { event.stopPropagation(); onArrowHandlePointerEnd(event); }}
      onPointerCancel={(event) => { event.stopPropagation(); onArrowHandlePointerEnd(event); }}
      onLostPointerCapture={(event) => { event.stopPropagation(); onArrowHandlePointerEnd(event); }}
      onKeyDown={(event) => onArrowHandleKeyDown(event, handle)}
    />)}
  </div>;
}

function PendingArrowPreview({ start, end }: { start: { x: number; y: number }; end: { x: number; y: number } }) {
  return <svg className="pending-arrow-preview" width="1" height="1" aria-label="Arrow placement preview">
    <defs><marker id="pending-arrow-marker" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
    <path d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`} markerEnd="url(#pending-arrow-marker)" />
    <circle cx={start.x} cy={start.y} r="6" />
  </svg>;
}

export function Workspace() {
  const [history, setHistory] = useState<HistoryState<WorkspaceDocument>>(() => createHistory(starterWorkspace));
  const historyRef = useRef(history);
  useEffect(() => { historyRef.current = history; }, [history]);
  const workspace = history.present;
  const [ready, setReady] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(true);
  const [referencesMapOpen, setReferencesMapOpen] = useState(false);
  const [fileSystemOpen, setFileSystemOpen] = useState(false);
  const [fileSystemFolderId, setFileSystemFolderId] = useState<string | null>(null);
  const [fileSystemView, setFileSystemView] = useState<ExplorerView>("icons");
  const [fileSystemScope, setFileSystemScope] = useState<ExplorerScope>("all");
  const [fileSystemSearch, setFileSystemSearch] = useState("");
  const [fileSystemSort, setFileSystemSort] = useState<"name" | "updated">("name");
  const [activeNoteId, setActiveNoteId] = useState("systems-note");
  const [activePageId, setActivePageId] = useState("systems-1");
  const [selected, setSelected] = useState<SelectedObject | undefined>();
  const [selectedTextIds, setSelectedTextIds] = useState<string[]>([]);
  const [activeEditorId, setActiveEditorId] = useState<string | null>(null);
  const [focusedEditorId, setFocusedEditorId] = useState<string | null>(null);
  const [fontSizeDraft, setFontSizeDraft] = useState<string | null>(null);
  const [editorSelectionRestore, setEditorSelectionRestore] = useState<{ id: string; start: number; end: number; version: number; focus: boolean } | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | undefined>();
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("files");
  // Keep the Workspace Sheet mounted so its dashboard/notebook proximity
  // reveal works immediately after a reload. CSS supplies its hidden state.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("references");
  const [tool, setTool] = useState<Tool>("select");
  const [shapeType, setShapeType] = useState<ShapeType>("square");
  const [pendingArrowStart, setPendingArrowStart] = useState<{ x: number; y: number } | null>(null);
  const [pendingArrowPoint, setPendingArrowPoint] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!pendingArrowStart) return;
    const cancel = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); setPendingArrowStart(null); setPendingArrowPoint(null); } };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [pendingArrowStart]);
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
  const [pdfExportNote, setPdfExportNote] = useState<Note | null>(null);
  const [navHistory, setNavHistory] = useState<NavEntry[]>([{ kind: "dashboard" }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [linkTrace, setLinkTrace] = useState<LinkTraceStep[]>([]);
  const [activeProjectTrace, setActiveProjectTrace] = useState<ActiveProjectTrace | undefined>();
  const [navigationTraceOpen, setNavigationTraceOpen] = useState(false);
  const [navigationTraceOpenedByKeyboard, setNavigationTraceOpenedByKeyboard] = useState(false);
  const [transformGesture, setTransformGesture] = useState<TransformGesture | null>(null);
  const transformGestureRef = useRef<TransformGesture | null>(null);
  const [arrowHandleGesture, setArrowHandleGesture] = useState<ArrowHandleGesture | null>(null);
  const arrowHandleGestureRef = useRef<ArrowHandleGesture | null>(null);
  const [textCreationGesture, setTextCreationGesture] = useState<TextCreationGesture | null>(null);
  const [selectionMarquee, setSelectionMarquee] = useState<SelectionMarquee | null>(null);
  const [activeSnapGuides, setActiveSnapGuides] = useState<SnapGuide[]>([]);
  const [precisionMeasurement, setPrecisionMeasurement] = useState<PrecisionMeasurement | null>(null);
  const [drawingStrokeId, setDrawingStrokeId] = useState<string | null>(null);
  const [lassoPoints, setLassoPoints] = useState<LassoPoint[]>([]);
  const [panning, setPanning] = useState<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const assetUrlsRef = useRef<Record<string, string>>({});
  const assetRefreshGenerationRef = useRef(0);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [activitySessionId] = useState(() => createId("activity-session"));
  const [applicationSettingsOpen, setApplicationSettingsOpen] = useState(false);
  const [uiSize, setUiSize] = useState<UiSize>("standard");
  const [colorTheme, setColorTheme] = useState<ColorTheme>("light");
  const [toolbarPreferences, setToolbarPreferences] = useState<ToolbarPreferences>(DEFAULT_TOOLBAR_PREFERENCES);
  const [clearWorkspaceDialogOpen, setClearWorkspaceDialogOpen] = useState(false);
  const [workspaceResetting, setWorkspaceResetting] = useState(false);
  const [workspaceResetError, setWorkspaceResetError] = useState<string | null>(null);
  const [directoryMenuCollision, setDirectoryMenuCollision] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingMaterialImport, setPendingMaterialImport] = useState<PendingMaterialImport | null>(null);
  const [queuedTemplateAnalysis, setQueuedTemplateAnalysis] = useState<{ templateId: string; format: SuggestionFormat } | null>(null);
  const [suggestionFormatDialogOpen, setSuggestionFormatDialogOpen] = useState(false);
  const [layoutDesigner, setLayoutDesigner] = useState<{ layout?: TemplateLayout; suggestionsBySourcePage?: Record<number, FieldSuggestion[]>; guidesBySourcePage?: Record<number, TemplateGuide[]> } | null>(null);
  const [templateAnalysis, setTemplateAnalysis] = useState<{ progress: number; completed: number; total: number; controller: AbortController } | null>(null);
  const [layoutApplyDialog, setLayoutApplyDialog] = useState<LayoutApplyDialog | null>(null);
  const [writingLayoutsOpen, setWritingLayoutsOpen] = useState(false);
  const [writingLayoutMenuOpen, setWritingLayoutMenuOpen] = useState<string | null>(null);
  const [savedLayoutChooserOpen, setSavedLayoutChooserOpen] = useState(false);
  const [pdfViewer, setPdfViewer] = useState<PdfViewerState | null>(null);
  const [imageViewer, setImageViewer] = useState<ImageViewerState | null>(null);
  const [imageViewerZoom, setImageViewerZoom] = useState(1);
  const [pdfLinkDestination, setPdfLinkDestination] = useState<PdfLinkDestination | null>(null);
  const [focusedFolderId, setFocusedFolderId] = useState<string | null>(null);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(() => new Set(starterWorkspace.folders.map((folder) => folder.id)));
  const [selectedExplorer, setSelectedExplorer] = useState<ExplorerRef | null>(null);
  const [selectedExplorerItems, setSelectedExplorerItems] = useState<ExplorerRef[]>([]);
  const [openedFileId, setOpenedFileId] = useState<string | null>(null);
  const [renamingExplorer, setRenamingExplorer] = useState<ExplorerRename | null>(null);
  const [explorerActionMenu, setExplorerActionMenu] = useState<ExplorerRef | null>(null);
  const [draggedExplorer, setDraggedExplorer] = useState<ExplorerRef | null>(null);
  const [draggedExplorerItems, setDraggedExplorerItems] = useState<ExplorerRef[]>([]);
  const [explorerMoveDialog, setExplorerMoveDialog] = useState<ExplorerMoveDialog | null>(null);
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [formatState, setFormatState] = useState<FormatState>(emptyFormatState);
  const [formatToolbarCollapsed, setFormatToolbarCollapsed] = useState(true);
  const [formatToolbarPosition, setFormatToolbarPosition] = useState<FormatToolbarPosition | null>(null);
  const [toolRailNear, setToolRailNear] = useState(false);
  const [filmstripNear, setFilmstripNear] = useState(false);
  const [sidebarNear, setSidebarNear] = useState(false);
  const [continuousPagePullProgress, setContinuousPagePullProgress] = useState(0);
  const [continuousPageCreated, setContinuousPageCreated] = useState(false);
  const [continuousPagePullNoteId, setContinuousPagePullNoteId] = useState<string | null>(null);
  const interactionStart = useRef<WorkspaceDocument | null>(null);
  const [interactionStartSnapshot, setInteractionStartSnapshot] = useState<WorkspaceDocument | null>(null);
  const suggestWritingFieldsRef = useRef<(format?: SuggestionFormat) => Promise<void>>(() => Promise.resolve());
  const lassoStart = useRef<LassoPoint | null>(null);
  const activeEditorRef = useRef<HTMLDivElement | null>(null);
  const fontSizeLiveValueRef = useRef<number | null>(null);
  const lastAppliedInlineFontSizeRef = useRef<{ editorId: string; value: number } | null>(null);
  const inlineRangeRef = useRef<Range | null>(null);
  const formattingRangeRef = useRef<EditorRange | null>(null);
  const lastNonEmptyTextRangeRef = useRef<EditorRange | null>(null);
  const lastNonEmptyTextOffsetsRef = useRef<EditorTextOffsets | null>(null);
  const editorSelectionRestoreVersionRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const canvasViewportRef = useRef<{ noteId: string; viewport: Note["canvas"] } | null>(null);
  const notebookScrollRef = useRef<HTMLDivElement>(null);
  const notebookWrapRef = useRef<HTMLDivElement>(null);
  const continuousPageOverscrollRef = useRef(0);
  const continuousPageOverscrollLastWheelRef = useRef(0);
  const continuousPageOverscrollEligibleRef = useRef(false);
  const continuousPageOverscrollPreviousDeltaRef = useRef(0);
  const continuousPageOverscrollRisingDeltaCountRef = useRef(0);
  const continuousPageOverscrollSawDecayAtEndRef = useRef(false);
  const continuousPageOverscrollLockedRef = useRef(false);
  const continuousPageOverscrollTimerRef = useRef<number | null>(null);
  const continuousPageOverscrollArmTimerRef = useRef<number | null>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const zoomShortcutRef = useRef<(event: KeyboardEvent) => boolean>(() => false);
  const imageViewerScrollRef = useRef<HTMLDivElement>(null);
  const filmstripPagesRef = useRef<HTMLDivElement>(null);
  const filmstripNavigationRef = useRef<HTMLDivElement>(null);
  const toolRailRef = useRef<HTMLDivElement>(null);
  const filmstripRef = useRef<HTMLDivElement>(null);
  const exportUrlRef = useRef<string | null>(null);
  const pdfExportRef = useRef<HTMLElement>(null);
  const stickerInput = useRef<HTMLInputElement>(null);
  const templateInput = useRef<HTMLInputElement>(null);
  const workspaceImportInput = useRef<HTMLInputElement>(null);
  const explorerFileInput = useRef<HTMLInputElement>(null);
  const workspaceMaterialInput = useRef<HTMLInputElement>(null);
  const linkDialogRef = useRef<HTMLDivElement>(null);
  const workspaceMenuButtonRef = useRef<HTMLButtonElement>(null);
  const applicationSettingsButtonRef = useRef<HTMLButtonElement>(null);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const clearWorkspaceDialogRef = useRef<HTMLElement>(null);
  const clearWorkspaceCancelRef = useRef<HTMLButtonElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const navigationClusterRef = useRef<HTMLDivElement>(null);
  const naturalNavigationWidthRef = useRef(0);
  const navigationTraceButtonRef = useRef<HTMLButtonElement>(null);
  const navigationTracePopoverRef = useRef<HTMLDivElement>(null);
  const navigationTraceListRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const linkPeekTimerRef = useRef<number | null>(null);
  const linkPeekRef = useRef<HTMLElement>(null);
  const linkPeekMediaRef = useRef<HTMLDivElement>(null);
  const linkPeekResizeRef = useRef<LinkPeekResize | null>(null);
  const linkPeekViewportOperationRef = useRef(0);
  const suppressNextLinkActivationRef = useRef(false);
  const formatToolbarDragRef = useRef<{ offsetX: number; offsetY: number; width: number } | null>(null);
  const surfacePointerIdRef = useRef<number | null>(null);
  const surfacePointerCaptureRef = useRef<HTMLElement | null>(null);
  const materialImportQueueRef = useRef(Promise.resolve());
  const workspaceSaveGenerationRef = useRef(0);
  const workspaceSaveQueueRef = useRef(Promise.resolve());
  const workspaceResetInProgressRef = useRef(false);
  const workspaceMenuCloseTimerRef = useRef<number | null>(null);

  const closeApplicationSettings = useCallback(() => {
    setApplicationSettingsOpen(false);
    window.requestAnimationFrame(() => workspaceMenuButtonRef.current?.focus());
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setUiSize(readUiSize());
      setColorTheme(readColorTheme());
      setToolbarPreferences(readToolbarPreferences());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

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
      if (workspaceMenuCloseTimerRef.current !== null) window.clearTimeout(workspaceMenuCloseTimerRef.current);
    };
  }, []);

  const activeNote = workspace.notes.find((note) => note.id === activeNoteId) ?? workspace.notes[0];
  const activePage = activeNote.pages.find((page) => page.id === activePageId) ?? activeNote.pages[0];

  const sidebarShown = sidebarOpen && sidebarNear;

  useEffect(() => {
    canvasViewportRef.current = { noteId: activeNote.id, viewport: activeNote.canvas };
  }, [activeNote.canvas, activeNote.id]);

  const applyWorkspace = useCallback((updater: (current: WorkspaceDocument) => WorkspaceDocument, record = true) => {
    setSaveState("saving");
    setHistory((current) => {
      const next = updater(current.present);
      if (next === current.present) return current;
      // Gestures and a focused rich-text edit own one deliberate history boundary.
      // Individual model updates inside that interaction must not create a second
      // Undo step before finishInteraction records its initial document.
      return record && !interactionStart.current ? commitHistory(current, next) : { ...current, present: next };
    });
  }, []);

  const commitNoteName = (input: HTMLInputElement) => {
    const cleanName = normalizeNoteTitle(input.value, "");
    if (!cleanName) {
      input.value = activeNote.title;
      return;
    }
    input.value = cleanName;
    if (cleanName !== activeNote.title) applyWorkspace((current) => renameNote(current, activeNote.id, cleanName));
  };

  const updateNoteActivity = useCallback((noteId: string, updater: (note: Note) => Note) => {
    const preview = historyRef.current.present.notes.find((note) => note.id === noteId);
    if (!preview || updater(preview) === preview) return;
    setSaveState("saving");
    setHistory((current) => {
      const currentNote = current.present.notes.find((note) => note.id === noteId);
      if (!currentNote) return current;
      const updated = updater(currentNote);
      if (updated === currentNote) return current;
      const activity = noteActivity(updated);
      const synchronize = (document: WorkspaceDocument): WorkspaceDocument => {
        let changed = false;
        const notes = document.notes.map((note) => {
          if (note.id !== noteId || JSON.stringify(noteActivity(note)) === JSON.stringify(activity)) return note;
          changed = true;
          return { ...note, activity };
        });
        return changed ? { ...document, notes } : document;
      };
      return {
        past: current.past.map(synchronize),
        present: synchronize(current.present),
        future: current.future.map(synchronize),
      };
    });
  }, []);

  const beginInteraction = useCallback(() => {
    if (!interactionStart.current) {
      const snapshot = structuredClone(historyRef.current.present);
      interactionStart.current = snapshot;
      setInteractionStartSnapshot(snapshot);
    }
  }, []);

  const finishInteraction = useCallback(() => {
    const before = interactionStart.current;
    interactionStart.current = null;
    setInteractionStartSnapshot(null);
    if (!before) return;
    setHistory((current) => {
      // Focusing and blurring an editor without a mutation is not an Undo step.
      if (JSON.stringify(before) === JSON.stringify(current.present)) return current;
      return { past: [...current.past, before].slice(-80), present: current.present, future: [] };
    });
  }, []);

  const updateNote = useCallback((noteId: string, updater: (note: Note) => Note, record = true, trackActivity = true) => {
    if (trackActivity) updateNoteActivity(noteId, (note) => recordNoteEditSession(note, activitySessionId));
    applyWorkspace((current) => ({
      ...current, updatedAt: new Date().toISOString(),
      notes: current.notes.map((note) => note.id === noteId ? updater(note) : note),
    }), record);
  }, [activitySessionId, applyWorkspace, updateNoteActivity]);

  const updatePage = useCallback((updater: (page: Page) => Page, record = true, trackActivity = true) => {
    if (trackActivity) updateNoteActivity(activeNote.id, (note) => recordNoteEditSession(note, activitySessionId));
    applyWorkspace((current) => {
      const note = current.notes.find((item) => item.id === activeNote.id);
      const page = note?.pages.find((item) => item.id === activePage.id);
      if (!note || !page) return current;
      const nextPage = updater(page);
      if (nextPage === page) return current;
      return {
        ...current,
        updatedAt: new Date().toISOString(),
        notes: current.notes.map((item) => item.id !== note.id ? item : {
            ...item,
            updatedAt: new Date().toISOString(),
            pages: item.pages.map((candidate) => candidate.id === page.id ? nextPage : candidate),
          }),
      };
    }, record);
  }, [activeNote.id, activePage.id, activitySessionId, applyWorkspace, updateNoteActivity]);

  const refreshAssetUrls = useCallback(async (document = historyRef.current.present) => {
    const refreshGeneration = ++assetRefreshGenerationRef.current;
    const ids = new Set<string>();
    document.notes.forEach((note) => note.pages.forEach((page) => {
      if (page.backgroundAssetId) ids.add(page.backgroundAssetId);
      page.attachments.forEach((attachment) => ids.add(attachment.assetId));
    }));
    document.files.forEach((file) => ids.add(file.assetId));
    const next: Record<string, string> = {};
    await Promise.all([...ids].map(async (id) => {
      const attachment = await workspaceStorage.getAttachment(id);
      // The durable IndexedDB blob is the source of truth after reload/import;
      // don't rebuild a URL from transient File objects here.
      if (attachment) next[id] = URL.createObjectURL(attachment.blob);
    }));
    if (refreshGeneration !== assetRefreshGenerationRef.current) {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
      return;
    }
    setAssetUrls((current) => {
      if (refreshGeneration !== assetRefreshGenerationRef.current) {
        Object.values(next).forEach((url) => URL.revokeObjectURL(url));
        return current;
      }
      Object.values(current).forEach((url) => URL.revokeObjectURL(url));
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void workspaceStorage.loadWorkspace(starterWorkspace).then((result) => {
      if (cancelled) return;
      const loadedWorkspace = ensureWorkspaceDefaults(result.workspace);
      setHistory(createHistory(loadedWorkspace));
      const firstNote = loadedWorkspace.notes[0];
      const restoredLocation = readWorkspaceLocation(loadedWorkspace);
      if (restoredLocation?.kind === "note") {
        const restoredNote = loadedWorkspace.notes.find((note) => note.id === restoredLocation.noteId)!;
        setActiveNoteId(restoredLocation.noteId);
        setActivePageId(restoredLocation.pageId);
        setDashboardOpen(false);
        setReferencesMapOpen(false);
        setFileSystemOpen(false);
        setRightOpen(restoredLocation.rightOpen);
        setInspectorTab(restoredLocation.inspectorTab);
        setNavHistory([{ kind: "note", noteId: restoredLocation.noteId, pageId: restoredLocation.pageId, canvas: { ...restoredNote.canvas }, notebookZoom, scrollX: 0, scrollY: 0, linkTrace: [] }]);
      } else if (restoredLocation?.kind === "directory") {
        setDashboardOpen(false);
        setReferencesMapOpen(false);
        setFileSystemOpen(true);
        setFileSystemFolderId(restoredLocation.folderId);
        setFileSystemScope(restoredLocation.scope);
        setFileSystemView(restoredLocation.view);
        setFileSystemSort(restoredLocation.sort);
        setRightOpen(false);
        setNavHistory([{ kind: "directory", folderId: restoredLocation.folderId, selection: null, scope: restoredLocation.scope }]);
      } else if (restoredLocation?.kind === "references") {
        setDashboardOpen(false);
        setReferencesMapOpen(true);
        setFileSystemOpen(false);
        setRightOpen(false);
        setNavHistory([{ kind: "references" }]);
      } else {
        setDashboardOpen(true);
        setReferencesMapOpen(false);
        setFileSystemOpen(false);
        setRightOpen(false);
        setNavHistory([{ kind: "dashboard" }]);
      }
      setHistoryIndex(0);
      if (restoredLocation?.kind !== "note" && !loadedWorkspace.notes.some((note) => note.id === activeNoteId)) {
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
    if (!ready || workspaceResetting) return;
    const generation = workspaceSaveGenerationRef.current;
    const timer = window.setTimeout(() => {
      if (workspaceResetInProgressRef.current || generation !== workspaceSaveGenerationRef.current) return;
      const save = workspaceSaveQueueRef.current.then(async () => {
        if (workspaceResetInProgressRef.current || generation !== workspaceSaveGenerationRef.current) return false;
        await workspaceStorage.saveWorkspace(workspace);
        return true;
      });
      workspaceSaveQueueRef.current = save.then(() => undefined, () => undefined);
      void save.then((didSave) => {
        if (!didSave || generation !== workspaceSaveGenerationRef.current) return;
        setSaveState("saved");
        setSaveError(null);
      }).catch((error: unknown) => {
        if (generation !== workspaceSaveGenerationRef.current) return;
        setSaveState("error");
        setSaveError(error instanceof Error ? error.message : "Changes could not be saved.");
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [workspace, ready, workspaceResetting]);

  useEffect(() => {
    if (!clearWorkspaceDialogOpen || workspaceResetting) return;
    const frame = window.requestAnimationFrame(() => clearWorkspaceCancelRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [clearWorkspaceDialogOpen, workspaceResetting]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!pdfExportNote) return;
    let cancelled = false;
    const pause = (milliseconds = 0) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
    const printWhenReady = async () => {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      await document.fonts?.ready;
      const exportRoot = pdfExportRef.current;
      if (!exportRoot || cancelled) return;
      await Promise.all(Array.from(exportRoot.querySelectorAll("img")).map((image) => image.decode?.().catch(() => undefined)));
      const deadline = Date.now() + 8000;
      while (!cancelled && exportRoot.querySelector(".pdf-loading") && Date.now() < deadline) await pause(80);
      if (cancelled) return;
      const previousTitle = document.title;
      document.title = pdfExportNote.title || "Lattice note";
      try {
        window.print();
        setToast("PDF export opened in the print dialog");
      } finally {
        document.title = previousTitle;
        setPdfExportNote(null);
      }
    };
    void printWhenReady();
    return () => { cancelled = true; };
  }, [pdfExportNote]);

  useEffect(() => {
    const strip = filmstripPagesRef.current;
    const activeThumbnail = strip?.querySelector<HTMLElement>(".filmstrip-page.active");
    if (!strip || !activeThumbnail) return;
    const itemLeft = activeThumbnail.offsetLeft;
    const centeredLeft = itemLeft - (strip.clientWidth - activeThumbnail.offsetWidth) / 2;
    const targetLeft = Math.max(0, Math.min(centeredLeft, strip.scrollWidth - strip.clientWidth));
    if (Math.abs(strip.scrollLeft - targetLeft) > 1) strip.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeNoteId, activePageId, activeNote.pages.length]);

  useEffect(() => {
    const rememberSelection = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      const selectionEditor = editorForNode(selection.anchorNode);
      const editor = selectionEditor ?? activeEditorRef.current;
      if (!editor || !rangeIsInsideEditor(range, editor)) return;
      const editorId = editor.dataset.editorId;
      if (!editorId) return;
      if (activeEditorRef.current !== editor) {
        formattingRangeRef.current = null;
        lastNonEmptyTextRangeRef.current = null;
        lastNonEmptyTextOffsetsRef.current = null;
        activeEditorRef.current = editor;
        setActiveEditorId(editorId);
        if (document.activeElement === editor) setFocusedEditorId(editorId);
      }
      formattingRangeRef.current = { editorId, range: range.cloneRange() };
      // Safari can collapse the live selection while focus moves toward the
      // link controls. Preserve the last deliberate text range separately.
      if (!range.collapsed) {
        lastNonEmptyTextRangeRef.current = { editorId, range: range.cloneRange() };
        const offsets = selectionTextOffsets(range, editor);
        if (offsets) lastNonEmptyTextOffsetsRef.current = { editorId, ...offsets };
      }
      setFormatState(currentFormatState(editor));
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
      if (target && topbarRef.current?.contains(target)) return;
      setWorkspaceMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutsideMenu);
    return () => document.removeEventListener("pointerdown", closeOutsideMenu);
  }, [workspaceMenuOpen]);

  useLayoutEffect(() => {
    const cluster = navigationClusterRef.current;
    const sidebar = sidebarRef.current;
    const topbar = topbarRef.current;
    if (!cluster) return;

    const resetConstraint = () => {
      cluster.style.removeProperty("left");
      cluster.style.removeProperty("right");
      cluster.style.removeProperty("width");
      cluster.style.removeProperty("max-width");
      cluster.style.removeProperty("transform");
    };
    const measure = () => {
      resetConstraint();
      if (!sidebarShown || !sidebar || window.innerWidth <= 760) return;

      const naturalRect = cluster.getBoundingClientRect();
      const sheetRect = sidebar.getBoundingClientRect();
      const topbarLeft = topbar?.getBoundingClientRect().left ?? window.innerWidth;
      const constraint = constrainNavigationAroundSheet({
        naturalLeft: naturalRect.left,
        naturalWidth: naturalRect.width,
        sheetRight: sheetRect.right,
        rightBoundary: Math.min(window.innerWidth - 12, topbarLeft - 12),
      });
      if (!constraint.adjusted) return;

      cluster.style.left = `${constraint.left}px`;
      cluster.style.right = "auto";
      cluster.style.width = `${constraint.width}px`;
      cluster.style.maxWidth = "none";
      cluster.style.transform = "none";
    };
    let frame = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };

    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(scheduleMeasure);
    if (sidebar) observer?.observe(sidebar);
    if (topbar) observer?.observe(topbar);
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      resetConstraint();
    };
  }, [sidebarShown, uiSize, workspaceMenuOpen]);

  useEffect(() => {
    const cluster = navigationClusterRef.current;
    const topbar = topbarRef.current;
    if (!cluster || !topbar) return;
    let frame = 0;
    const measure = () => {
      const clusterRect = cluster.getBoundingClientRect();
      if (!workspaceMenuOpen && !sidebarShown && clusterRect.width > 0) naturalNavigationWidthRef.current = clusterRect.width;
      const naturalClusterWidth = naturalNavigationWidthRef.current || clusterRect.width;
      const nextCollision = workspaceMenuOpen && centeredNavigationCollides({
        viewportWidth: window.innerWidth,
        naturalClusterWidth,
        obstacleLeft: topbar.getBoundingClientRect().left,
      });
      setDirectoryMenuCollision((current) => current === nextCollision ? current : nextCollision);
    };
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };
    scheduleMeasure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(scheduleMeasure);
    observer?.observe(cluster);
    observer?.observe(topbar);
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [sidebarShown, workspaceMenuOpen]);

  useEffect(() => {
    if (!sidebarOpen || fileSystemOpen) return;
    const closeOutsideSidebar = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && sidebarRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[aria-label="Toggle sidebar"]')) return;
      if (target instanceof Element && target.closest("#workspace-menu")) return;
      if (target instanceof Element && target.closest(".workspace-sheet-reveal-zone")) return;
      if (target instanceof Element && target.closest(".dashboard-search")) return;
      setSidebarNear(false);
    };
    document.addEventListener("click", closeOutsideSidebar);
    return () => document.removeEventListener("click", closeOutsideSidebar);
  }, [fileSystemOpen, sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen || fileSystemOpen) return;
    const updateSidebarProximity = (event: PointerEvent) => {
      const rect = sidebarRef.current?.getBoundingClientRect();
      const navigationRect = navigationClusterRef.current?.getBoundingClientRect();
      const nearDirectoryBar = !!navigationRect
        && event.clientX >= navigationRect.left - 24 && event.clientX <= navigationRect.right + 24
        && event.clientY >= navigationRect.top - 16 && event.clientY <= navigationRect.bottom + 16;
      const inRevealZone = event.clientX <= 48 && !nearDirectoryBar;
      setSidebarNear((wasNear) => {
        const insideVisiblePanel = wasNear && !!rect
          && event.clientX >= rect.left - 10 && event.clientX <= rect.right + 10
          && event.clientY >= rect.top - 10 && event.clientY <= rect.bottom + 10;
        return !nearDirectoryBar && (inRevealZone || insideVisiblePanel);
      });
    };
    document.addEventListener("pointermove", updateSidebarProximity);
    return () => document.removeEventListener("pointermove", updateSidebarProximity);
  }, [fileSystemOpen, sidebarOpen]);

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

  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => {
      if (disposed) return;
      setActiveProjectTrace((current) => {
        if (!current || current.projectId !== workspace.id) return current;
        const repaired = repairProjectTrace(workspace, current);
        return JSON.stringify(repaired) === JSON.stringify(current) ? current : repaired;
      });
      setNavHistory((current) => {
        let changed = false;
        const repaired = current.map((entry) => {
          if (!("activeTrace" in entry) || !entry.activeTrace || entry.activeTrace.projectId !== workspace.id) return entry;
          const nextTrace = repairProjectTrace(workspace, entry.activeTrace);
          if (JSON.stringify(nextTrace) === JSON.stringify(entry.activeTrace)) return entry;
          changed = true;
          return { ...entry, activeTrace: nextTrace };
        });
        return changed ? repaired : current;
      });
    });
    return () => { disposed = true; };
  }, [workspace]);

  useEffect(() => () => {
    if (linkPeekTimerRef.current !== null) window.clearTimeout(linkPeekTimerRef.current);
    if (continuousPageOverscrollTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollTimerRef.current);
    if (continuousPageOverscrollArmTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollArmTimerRef.current);
    Object.values(assetUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    workspaceStorage.close();
  }, []);

  const currentNavEntry = useCallback((traceOverride?: ActiveProjectTrace): NavEntry => {
    const trace = traceOverride ?? activeProjectTrace;
    if (fileSystemOpen) return { kind: "directory", folderId: fileSystemFolderId, selection: selectedExplorer, scope: fileSystemScope, activeTrace: trace };
    if (referencesMapOpen) return { kind: "references" };
    if (dashboardOpen) return { kind: "dashboard" };
    return {
        kind: "note", noteId: activeNote.id, pageId: activePage.id, selected, fileId: openedFileId ?? undefined, canvas: { ...activeNote.canvas },
        notebookZoom, scrollX: notebookScrollRef.current?.scrollLeft ?? 0, scrollY: notebookScrollRef.current?.scrollTop ?? 0,
        linkTrace: [...linkTrace], activeTrace: trace,
      };
  }, [activeNote, activePage.id, activeProjectTrace, dashboardOpen, fileSystemFolderId, fileSystemOpen, fileSystemScope, linkTrace, notebookZoom, openedFileId, referencesMapOpen, selected, selectedExplorer]);

  useEffect(() => {
    if (!ready || workspaceResetting) return;
    if (fileSystemOpen) {
      writeWorkspaceLocation(workspace.id, { kind: "directory", folderId: fileSystemFolderId, scope: fileSystemScope, view: fileSystemView, sort: fileSystemSort });
      return;
    }
    if (referencesMapOpen) {
      writeWorkspaceLocation(workspace.id, { kind: "references" });
      return;
    }
    if (dashboardOpen) {
      writeWorkspaceLocation(workspace.id, { kind: "dashboard" });
      return;
    }
    writeWorkspaceLocation(workspace.id, { kind: "note", noteId: activeNote.id, pageId: activePage.id, rightOpen, inspectorTab });
  }, [activeNote.id, activePage.id, dashboardOpen, fileSystemFolderId, fileSystemOpen, fileSystemScope, fileSystemSort, fileSystemView, inspectorTab, ready, referencesMapOpen, rightOpen, workspace.id, workspaceResetting]);

  const navigateTo = useCallback((noteId: string, pageId?: string, object?: ObjectRef, options?: { record?: boolean; viaLinkFrom?: LinkTraceStep; linkTrace?: LinkTraceStep[]; fileId?: string }) => {
    const note = historyRef.current.present.notes.find((item) => item.id === noteId);
    if (!note) return;
    const record = options?.record ?? true;
    const nextLinkTrace = options?.linkTrace !== undefined
      ? [...options.linkTrace]
      : options?.viaLinkFrom && options.viaLinkFrom.noteId !== note.id
        ? [...linkTrace, options.viaLinkFrom]
        : note.id === activeNote.id ? [...linkTrace] : [];
    const destinationPage = note.pages.find((page) => page.id === pageId) ?? note.pages[0];
    const isSavedContinuation = Boolean(options?.viaLinkFrom);
    const recordsVisit = note.id !== activeNote.id || dashboardOpen || fileSystemOpen || referencesMapOpen;
    if (recordsVisit) updateNoteActivity(note.id, (candidate) => recordNoteOpen(candidate));
    const destinationNavigation: TraceNavigation = {
        canonicalId: `note:${note.id}`,
        kind: "note",
        label: note.title,
        pageId: destinationPage.id,
        pageLabel: destinationPage.title,
        pageOrdinal: note.pages.findIndex((page) => page.id === destinationPage.id) + 1,
        location: folderPath(historyRef.current.present, note.folderId),
        mode: isSavedContinuation ? "saved-link" : "filesystem",
        action: isSavedContinuation ? "followed-link" : fileSystemOpen ? "opened-from-folder" : "direct-open",
        labelForTransition: isSavedContinuation ? (options?.viaLinkFrom?.label ? `via “${options.viaLinkFrom.label}”` : `via “${note.title}”`) : fileSystemOpen ? "Opened in folder" : "Opened directly",
        viaLinkIds: isSavedContinuation ? (options?.viaLinkFrom?.linkId ? [options.viaLinkFrom.linkId] : undefined) : undefined,
        sourceKind: options?.viaLinkFrom?.sourceKind,
        targetKind: options?.viaLinkFrom?.targetKind,
      };
    const nextProjectTrace = !isSavedContinuation && note.id === activeNote.id
      ? updateCurrentTraceStation(activeProjectTrace ?? seedTraceFromOrigin(historyRef.current.present, historyRef.current.present.id, activeNote, activePage), destinationNavigation, historyRef.current.present.id)
      : isSavedContinuation
        ? appendProjectTrace(activeProjectTrace?.stations.length
          ? activeProjectTrace
          : seedTraceFromOrigin(historyRef.current.present, historyRef.current.present.id, activeNote, activePage), destinationNavigation, historyRef.current.present.id)
        : seedTraceFromOrigin(historyRef.current.present, historyRef.current.present.id, note, destinationPage);
    setActiveProjectTrace(nextProjectTrace);
    setDashboardOpen(false);
    setReferencesMapOpen(false);
    setFileSystemOpen(false);
    setOpenedFileId(options?.fileId ?? null);
    setActiveNoteId(note.id);
    setActivePageId(destinationPage.id);
    if (note.id !== activeNote.id) setWritingLayoutsOpen(false);
    setWritingLayoutMenuOpen(null);
    setSavedLayoutChooserOpen(false);
    const selectableKinds: TransformableKind[] = ["text", "shape", "image", "pdf", "region"];
    const nextSelection = object && selectableKinds.includes(object.kind as TransformableKind) ? object as SelectedObject : undefined;
    setSelected(nextSelection);
    setHighlightedId(object?.id);
    setLinkTrace(nextLinkTrace);
    setNavigationTraceOpen(false);
    if (record) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      const next: NavEntry = { kind: "note", noteId: note.id, pageId: destinationPage.id, selected: nextSelection, canvas: { ...note.canvas }, notebookZoom: 78, scrollX: 0, scrollY: 0, linkTrace: nextLinkTrace, activeTrace: nextProjectTrace };
      setNavHistory([...base, next]);
      setHistoryIndex(base.length);
    }
    window.setTimeout(() => setHighlightedId(undefined), 1600);
  }, [activeNote, activePage, activeProjectTrace, currentNavEntry, dashboardOpen, fileSystemOpen, historyIndex, linkTrace, navHistory, referencesMapOpen, updateNoteActivity]);

  const openFileSystem = useCallback((folderId?: string | null, selection?: ExplorerRef | null, record = true, scope: ExplorerScope = "all", continueTrace = false, traceNavigation?: TraceNavigation) => {
    const current = historyRef.current.present;
    const validFolder = folderId && current.folders.some((folder) => folder.id === folderId) ? folderId : null;
    const nextSelection = selection ?? null;
    const folder = validFolder ? current.folders.find((item) => item.id === validFolder) : undefined;
    const shouldContinueTrace = continueTrace || (record && !dashboardOpen && !referencesMapOpen && !!activeProjectTrace?.stations.length);
    const nextProjectTrace = traceNavigation
      ? appendProjectTrace(dashboardOpen || referencesMapOpen || !activeProjectTrace?.stations.length ? undefined : activeProjectTrace, traceNavigation, current.id)
      : shouldContinueTrace && folder
      ? appendProjectTrace(activeProjectTrace, {
        canonicalId: `folder:${folder.id}`,
        kind: "folder",
        label: folder.name,
        pageLabel: "Folder",
        location: folderPath(current, folder.id),
        mode: "filesystem",
        action: "opened-from-folder",
        labelForTransition: "Opened in folder",
      }, current.id)
      : activeProjectTrace;
    if (record) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      const next: DirectoryNavEntry = { kind: "directory", folderId: validFolder, selection: nextSelection, scope, activeTrace: nextProjectTrace };
      setNavHistory([...base, next]);
      setHistoryIndex(base.length);
    }
    setActiveProjectTrace(nextProjectTrace);
    setFileSystemOpen(true);
    setDashboardOpen(false);
    setReferencesMapOpen(false);
    setOpenedFileId(null);
    setSidebarNear(false);
    setRightOpen(false);
    setWorkspaceMenuOpen(false);
    setFileSystemFolderId(validFolder);
    setFileSystemScope(scope);
    setFileSystemSearch("");
    setSelectedExplorer(nextSelection);
    setSelectedExplorerItems(nextSelection ? [nextSelection] : []);
    setLinkTrace([]);
    setNavigationTraceOpen(false);
    if (validFolder) {
      setExpandedFolderIds((expanded) => new Set([...expanded, ...folderPath(current, validFolder).map((folder) => folder.id)]));
    }
  }, [activeProjectTrace, currentNavEntry, dashboardOpen, historyIndex, navHistory, referencesMapOpen]);

  const openPdfViewer = useCallback((assetId: string, name: string, page = 1, fileId?: string) => {
    if (!assetUrlsRef.current[assetId]) {
      setToast("This PDF is still loading");
      return;
    }
    setPdfViewer({ assetId, name, page: Math.max(1, page), fileId });
  }, [setPdfViewer]);

  const followRef = useCallback((target: ObjectRef, authoredLink?: LinkRecord) => {
    if (target.kind === "web") {
      const href = normalizeWebLink(target.id);
      if (!href) { setToast("That web link is invalid or uses an unsupported scheme."); return; }
      const opened = window.open(href, "_blank", "noopener,noreferrer");
      if (opened) opened.opener = null;
      return;
    }
    if (target.kind === "folder") {
      const folder = historyRef.current.present.folders.find((item) => item.id === target.id);
      if (folder) openFileSystem(folder.id, null, true, "all", true, authoredLink ? {
        canonicalId: `folder:${folder.id}`, kind: "folder", label: folder.name, pageLabel: "Folder", location: folderPath(historyRef.current.present, folder.id), mode: "saved-link", action: "followed-link", labelForTransition: authoredLink.label, viaLinkIds: [authoredLink.id], sourceKind: authoredLink.source.kind, targetKind: authoredLink.target.kind,
      } : undefined);
      else setToast("That folder no longer exists");
      return;
    }
    if (target.kind === "file") {
      const file = historyRef.current.present.files.find((item) => item.id === target.id);
      if (!file) { setToast("That file no longer exists"); return; }
      if (file.mime === "application/pdf") {
        if (authoredLink) setActiveProjectTrace(appendProjectTrace(dashboardOpen || referencesMapOpen || !activeProjectTrace?.stations.length ? undefined : activeProjectTrace, {
          canonicalId: `file:${file.id}`, kind: "file", label: file.name, pageLabel: file.mime === "application/pdf" ? "PDF" : "File", location: folderPath(historyRef.current.present, file.folderId), mode: "saved-link", action: "followed-link", labelForTransition: authoredLink.label, viaLinkIds: [authoredLink.id], sourceKind: authoredLink.source.kind, targetKind: authoredLink.target.kind,
        }, historyRef.current.present.id));
        openPdfViewer(file.assetId, file.name, target.pdfPage ?? 1, file.id);
        return;
      }
      openFileSystem(file.folderId, { kind: "file", id: file.id }, true, "files", true, authoredLink ? {
        canonicalId: `file:${file.id}`, kind: "file", label: file.name, pageLabel: "File", location: folderPath(historyRef.current.present, file.folderId), mode: "saved-link", action: "followed-link", labelForTransition: authoredLink.label, viaLinkIds: [authoredLink.id], sourceKind: authoredLink.source.kind, targetKind: authoredLink.target.kind,
      } : undefined);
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
    navigateTo(noteId, target.pageId ?? (target.kind === "page" ? target.id : undefined), target, { viaLinkFrom: { noteId: activeNote.id, pageId: activePage.id, linkId: authoredLink?.id, label: authoredLink?.label, sourceKind: authoredLink?.source.kind, targetKind: authoredLink?.target.kind } });
  }, [activeNote.id, activePage.id, activeProjectTrace, dashboardOpen, navigateTo, openFileSystem, openPdfViewer, referencesMapOpen]);

  const positionLinkPeek = useCallback((position?: { x: number; y: number }) => ({
    x: Math.max(16, Math.min((typeof window === "undefined" ? 1200 : window.innerWidth) - 376, (position?.x ?? (typeof window === "undefined" ? 800 : window.innerWidth - 390)) + 14)),
    y: Math.max(16, Math.min((typeof window === "undefined" ? 800 : window.innerHeight) - 250, (position?.y ?? 96) + 14)),
  }), []);

  useEffect(() => {
    const moveToolbar = (event: PointerEvent) => {
      const drag = formatToolbarDragRef.current;
      if (!drag) return;
      setFormatToolbarPosition({
        x: Math.max(12, Math.min(window.innerWidth - Math.min(drag.width, window.innerWidth - 24), event.clientX - drag.offsetX)),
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
  }, []);

  const beginFormatToolbarDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const toolbar = event.currentTarget.closest<HTMLElement>(".commandbar");
    const rect = toolbar?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    formatToolbarDragRef.current = { offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, width: rect.width };
    if (!formatToolbarPosition) setFormatToolbarPosition({ x: rect.left, y: rect.top });
  };

  const beginLinkPress = useCallback((target: ObjectRef, position: { x: number; y: number }, authoredLink?: LinkRecord) => {
    if (linkPeekTimerRef.current !== null) window.clearTimeout(linkPeekTimerRef.current);
    suppressNextLinkActivationRef.current = false;
    linkPeekTimerRef.current = window.setTimeout(() => {
      suppressNextLinkActivationRef.current = true;
      setLinkPeekExpanded(false);
      setLinkPeekViewport({ zoom: 1 });
      setLinkPeekFrame(null);
      setLinkPeek({ target, authoredLink, pinned: false, ...positionLinkPeek(position) });
      linkPeekTimerRef.current = null;
    }, 420);
  }, [positionLinkPeek]);

  const endLinkPress = useCallback(() => {
    if (linkPeekTimerRef.current !== null) {
      window.clearTimeout(linkPeekTimerRef.current);
      linkPeekTimerRef.current = null;
    }
  }, []);

  const previewLink = useCallback((target: ObjectRef, authoredLink?: LinkRecord) => {
    setLinkPeekExpanded(false);
    setLinkPeekViewport({ zoom: 1 });
    setLinkPeekFrame(null);
    setLinkPeek({ target, authoredLink, pinned: true, ...positionLinkPeek() });
  }, [positionLinkPeek]);

  const activateLink = useCallback((target: ObjectRef, authoredLink?: LinkRecord) => {
    if (suppressNextLinkActivationRef.current) {
      suppressNextLinkActivationRef.current = false;
      return;
    }
    setLinkPeek((current) => current?.pinned ? current : null);
    followRef(target, authoredLink);
  }, [followRef]);

  const moveNavigationHistory = useCallback((direction: -1 | 1) => {
    const index = historyIndex + direction;
    const entry = navHistory[index];
    if (!entry) return;
    setHistoryIndex(index);
    if (entry.kind === "directory") {
      setLinkTrace([]);
      setActiveProjectTrace(entry.activeTrace);
      setNavigationTraceOpen(false);
      openFileSystem(entry.folderId, entry.selection, false, entry.scope);
      setActiveProjectTrace(entry.activeTrace);
      return;
    }
    if (entry.kind === "dashboard") {
      setLinkTrace([]);
      setNavigationTraceOpen(false);
      setDashboardOpen(true);
      setReferencesMapOpen(false);
      setFileSystemOpen(false);
      setOpenedFileId(null);
      setSelected(undefined);
      setSidebarTab("files");
      return;
    }
    if (entry.kind === "references") {
      setLinkTrace([]);
      setNavigationTraceOpen(false);
      setDashboardOpen(false);
      setReferencesMapOpen(true);
      setFileSystemOpen(false);
      setOpenedFileId(null);
      setSelected(undefined);
      setSidebarTab("files");
      return;
    }
    setDashboardOpen(false);
    setReferencesMapOpen(false);
    setFileSystemOpen(false);
    setOpenedFileId(entry.fileId ?? null);
    setActiveNoteId(entry.noteId);
    setActivePageId(entry.pageId);
    setSelected(entry.selected);
    setLinkTrace(entry.linkTrace ?? []);
    setActiveProjectTrace(entry.activeTrace);
    setNavigationTraceOpen(false);
    setNotebookZoom(entry.notebookZoom);
    updateNote(entry.noteId, (note) => ({ ...note, canvas: entry.canvas }), false, false);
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

  const selectTextBlock = useCallback((ref: SelectedObject, extend = false) => {
    if (activeEditorRef.current && activeEditorRef.current.dataset.editorId !== ref.id) {
      activeEditorRef.current = null;
      formattingRangeRef.current = null;
      lastNonEmptyTextRangeRef.current = null;
      lastNonEmptyTextOffsetsRef.current = null;
      setActiveEditorId(null);
      setFocusedEditorId(null);
      setFormatState(emptyFormatState());
    }
    if (ref.kind !== "text" && ref.kind !== "shape") { setSelected(ref); setSelectedTextIds([]); return; }
    setSelected(ref);
    setSelectedTextIds((current) => extend
      ? current.includes(ref.id) ? current.filter((id) => id !== ref.id) : [...current, ref.id]
      : [ref.id]);
  }, []);

  const precisionGuides = useCallback((excludingIds: readonly string[] = []): SnapGuide[] => {
    const base: SnapGuide[] = pageSnapGuides();
    const builtIn = builtInTemplateGuides(activePage.template).map((guide) => ({
      id: `built-in-${guide.id}`,
      axis: guide.kind === "baseline" ? "baseline" as const : guide.axis,
      position: guide.position,
      kind: "template" as const,
      priority: 1,
      label: guide.label,
    }));
    const saved = workspace.templateLayouts.flatMap((layout) => !layoutHasSourcePage(layout, activePage) ? [] : [
      ...layout.pages.flatMap((pageLayout) => pageLayout.guides.map((guide) => ({ id: `${layout.id}-${guide.id}`, axis: guide.kind === "baseline" ? "baseline" as const : guide.axis, position: guide.position, kind: "template" as const, priority: 0, label: guide.label }))),
      ...fieldsForPage(layout, activePage).flatMap(({ field }) => fieldGuides(field, layout.id)),
    ]);
    const excluded = new Set(excludingIds);
    const objectGuides = objectSnapGuides(activePage.blocks.filter((block) => !excluded.has(block.id)).map((block) => ({
      ...block,
      baseline: block.y + renderedFirstLineBaselineOffset({ fontFamily: block.fontFamily ?? activeNote.font, fontSize: block.fontSize ?? defaultBlockFontSize(block.kind), lineHeight: block.lineHeight ?? activeNote.lineHeight, paddingTop: block.padding?.top ?? 8 }),
    })));
    return [...base, ...builtIn, ...saved, ...objectGuides];
  }, [activeNote.font, activeNote.lineHeight, activePage, workspace.templateLayouts]);

  const snapTransform = useCallback((rect: Transform, options: { excludingIds?: readonly string[]; guides?: readonly SnapGuide[]; bypass?: boolean; axes?: readonly ("x" | "y")[]; baselineOffset?: number } = {}) => {
    const styleBlock = selected?.kind === "text" || selected?.kind === "shape" ? activePage.blocks.find((block) => block.id === selected.id) : undefined;
    const baselineOffset = renderedFirstLineBaselineOffset({ fontFamily: styleBlock?.fontFamily ?? activeNote.font, fontSize: styleBlock?.fontSize ?? 17, lineHeight: styleBlock?.lineHeight ?? activeNote.lineHeight, paddingTop: styleBlock?.padding?.top ?? 8 });
    const result = resolveSnap(rect, options.guides ?? precisionGuides(options.excludingIds), {
      zoom: activeNote.mode === "canvas" ? activeNote.canvas.zoom : notebookZoom / 100,
      enabled: !options.bypass,
      baselineOffset: options.baselineOffset ?? baselineOffset,
      axes: options.axes,
    });
    setActiveSnapGuides(result.guides);
    return result.rect;
  }, [activeNote, activePage.blocks, notebookZoom, precisionGuides, selected]);

  const updateSelectedTransform = useCallback((ref: SelectedObject, transform: Partial<Transform>, record = false, textOverflow?: TextBlock["overflow"], preserveSize = false) => {
    updatePage((page) => {
      const minimum = ref.kind === "text" ? TEXT_BOX_MINIMUM : DEFAULT_TRANSFORM_MINIMUM;
      const resolve = <T extends Transform>(item: T) => {
        const next = { ...item, ...transform };
        // Stored pages continue to render verbatim. Only a deliberate object
        // transform recovers the item to a fully reachable notebook footprint.
        return activeNote.mode === "notebook"
          ? { ...item, ...(preserveSize ? clampTransformPositionToBounds(next) : clampTransformToBounds(next, NOTEBOOK_PAGE_BOUNDS, minimum)) }
          : next;
      };
      if (ref.kind === "text" || ref.kind === "shape") return { ...page, blocks: page.blocks.map((item) => {
        if (item.id !== ref.id) return item;
        const resolved = resolve(item);
        return textOverflow ? { ...resolved, overflow: textOverflow } : resolved;
      }) };
      if (ref.kind === "image" || ref.kind === "pdf") return { ...page, attachments: page.attachments.map((item) => item.id === ref.id ? resolve(item) : item) };
      return { ...page, regions: page.regions.map((item) => item.id === ref.id ? resolve(item) : item) };
    }, record);
  }, [activeNote.mode, updatePage]);

  const startTransform = (event: ReactPointerEvent, ref: SelectedObject, action: TransformGesture["action"]) => {
    event.preventDefault();
    event.stopPropagation();
    const stored = objectTransform(activePage, ref);
    if (!stored) return;
    const minimum = ref.kind === "text" ? TEXT_BOX_MINIMUM : DEFAULT_TRANSFORM_MINIMUM;
    const original = activeNote.mode === "notebook"
      ? action === "move" ? clampTransformPositionToBounds(stored) : clampTransformToBounds(stored, NOTEBOOK_PAGE_BOUNDS, minimum)
      : stored;
    if (!sameTransform(stored, original)) updateSelectedTransform(ref, original, false, undefined, action === "move");
    beginInteraction();
    setSelected(ref);
    surfacePointerIdRef.current = event.pointerId;
    surfacePointerCaptureRef.current = event.currentTarget as HTMLElement;
    const textIds = (ref.kind === "text" || ref.kind === "shape") && selectedTextIds.includes(ref.id) ? selectedTextIds : [ref.id];
    const originals = new Map(activePage.blocks.filter((block) => textIds.includes(block.id)).map((block) => [block.id, { x: block.x, y: block.y, width: block.width, height: block.height, rotation: block.rotation }]));
    const baselineOffset = renderedFirstLineBaselineOffset({ fontFamily: (ref.kind === "text" || ref.kind === "shape" ? activePage.blocks.find((block) => block.id === ref.id)?.fontFamily : undefined) ?? activeNote.font, fontSize: (ref.kind === "text" || ref.kind === "shape" ? activePage.blocks.find((block) => block.id === ref.id)?.fontSize : undefined) ?? 17, lineHeight: (ref.kind === "text" || ref.kind === "shape" ? activePage.blocks.find((block) => block.id === ref.id)?.lineHeight : undefined) ?? activeNote.lineHeight, paddingTop: (ref.kind === "text" || ref.kind === "shape" ? activePage.blocks.find((block) => block.id === ref.id)?.padding?.top : undefined) ?? 8 });
    const gesture = { ref, action, start: toWorld(event.clientX, event.clientY), original: { ...original }, originals, textIds, guides: precisionGuides(textIds), baselineOffset };
    // Keep the gesture available synchronously. Safari can deliver the first
    // captured move before React has committed the state update that mounted
    // this handle after an existing text box was reselected.
    transformGestureRef.current = gesture;
    setTransformGesture(gesture);
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  };

  const startArrowHandle = (event: ReactPointerEvent<HTMLButtonElement>, ref: SelectedObject, handle: ArrowHandle) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus();
    const currentPage = historyRef.current.present.notes.find((note) => note.id === ref.noteId)?.pages.find((page) => page.id === ref.pageId) ?? activePage;
    const block = currentPage.blocks.find((item) => item.id === ref.id && item.shapeType === "arrow");
    if (!block) return;
    const snapshot: TextBlock = { ...block, arrow: block.arrow ?? DEFAULT_ARROW_GEOMETRY };
    beginInteraction();
    setSelected(ref);
    surfacePointerIdRef.current = event.pointerId;
    surfacePointerCaptureRef.current = event.currentTarget;
    const gesture = { ref, handle, block: snapshot };
    arrowHandleGestureRef.current = gesture;
    setArrowHandleGesture(gesture);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const startArrowStrokePull = (event: ReactPointerEvent<SVGPathElement>, ref: SelectedObject) => {
    event.preventDefault();
    event.stopPropagation();
    const currentPage = historyRef.current.present.notes.find((note) => note.id === ref.noteId)?.pages.find((page) => page.id === ref.pageId) ?? activePage;
    const block = currentPage.blocks.find((item) => item.id === ref.id && item.shapeType === "arrow");
    if (!block || block.arrow?.bend) return;
    const snapshot: TextBlock = { ...block, arrow: block.arrow ?? { tail: DEFAULT_ARROW_GEOMETRY.tail, tip: DEFAULT_ARROW_GEOMETRY.tip } };
    beginInteraction();
    const framed = reframeArrowControl(snapshot, snapshot.arrow!, "bend", toWorld(event.clientX, event.clientY));
    updatePage((page) => ({ ...page, blocks: page.blocks.map((item) => item.id === ref.id ? { ...item, ...framed.transform, arrow: framed.arrow } : item) }), false);
    setSelected(ref);
    surfacePointerIdRef.current = event.pointerId;
    surfacePointerCaptureRef.current = event.currentTarget as unknown as HTMLElement;
    const gesture = { ref, handle: "bend" as ArrowHandle, block: { ...snapshot, ...framed.transform, arrow: framed.arrow } };
    arrowHandleGestureRef.current = gesture;
    setArrowHandleGesture(gesture);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const updateArrowHandleFromPointer = (event: ReactPointerEvent) => {
    const active = arrowHandleGestureRef.current ?? arrowHandleGesture;
    if (!active || (surfacePointerIdRef.current !== null && surfacePointerIdRef.current !== event.pointerId)) return;
    const framed = reframeArrowControl(active.block, active.block.arrow ?? DEFAULT_ARROW_GEOMETRY, active.handle, toWorld(event.clientX, event.clientY));
    updatePage((page) => ({
      ...page,
      blocks: page.blocks.map((block) => block.id !== active.ref.id || block.shapeType !== "arrow" ? block : {
        ...block,
        ...framed.transform,
        arrow: framed.arrow,
      }),
    }), false);
  };

  const nudgeArrowHandle = (event: ReactKeyboardEvent<HTMLButtonElement>, ref: SelectedObject, handle: ArrowHandle) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const amount = event.shiftKey ? .05 : .01;
    const dx = event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0;
    const dy = event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0;
    updatePage((page) => ({
      ...page,
      blocks: page.blocks.map((block) => {
        if (block.id !== ref.id || block.shapeType !== "arrow") return block;
        const arrow = block.arrow ?? DEFAULT_ARROW_GEOMETRY;
        const point = arrow[handle];
        if (!point) return block;
        return {
          ...block,
          arrow: { ...arrow, [handle]: { x: Math.max(0, Math.min(1, point.x + dx)), y: Math.max(0, Math.min(1, point.y + dy)) } },
        };
      }),
    }));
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
      const structuralBoundaries: number[] = [];
      let previousFlowContainer: Element | null = null;
      let textOffset = 0;
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const flowContainer = textFlowContainer(node, editor);
        if (textOffset > 0 && previousFlowContainer && flowContainer !== previousFlowContainer) structuralBoundaries.push(textOffset);
        previousFlowContainer = flowContainer;
        if (node.parentElement?.closest("a.inline-deep-link")) {
          textOffset += node.data.length;
          continue;
        }
        for (let index = 0; index < node.data.length; index += 1) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          const hit = [...range.getClientRects()].some((rect) => {
            const topLeft = toWorld(rect.left, rect.top);
            const bottomRight = toWorld(rect.right, rect.bottom);
            return lassoContainsTextCharacter({ left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y }, polygon);
          });
          if (hit) hitIndexes.push(textOffset + index);
        }
        textOffset += node.data.length;
      }
      const authoredText = editor.textContent ?? "";
      const wholeWordHits = expandHitIndexesToWholeWords(authoredText, hitIndexes, structuralBoundaries);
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
    if (surfacePointerIdRef.current !== null && surfacePointerIdRef.current !== event.pointerId) return;
    if (panning) {
      updateNote(activeNote.id, (note) => ({ ...note, canvas: { ...note.canvas, panX: panning.panX + event.clientX - panning.x, panY: panning.panY + event.clientY - panning.y } }), false);
      return;
    }
    const point = toWorld(event.clientX, event.clientY);
    if (pendingArrowStart && tool === "shape" && shapeType === "arrow") {
      setPendingArrowPoint(point);
      return;
    }
    if (arrowHandleGestureRef.current || arrowHandleGesture) {
      updateArrowHandleFromPointer(event);
      return;
    }
    if (textCreationGesture) {
      const zoom = activeNote.mode === "canvas" ? activeNote.canvas.zoom : notebookZoom / 100;
      const screenDistance = Math.hypot(point.x - textCreationGesture.start.x, point.y - textCreationGesture.start.y) * zoom;
      if (screenDistance < 8) {
        setTextCreationGesture((current) => current ? { ...current, current: point, preview: undefined, bypass: event.altKey } : current);
        setActiveSnapGuides([]);
        setPrecisionMeasurement({ x: textCreationGesture.start.x, y: textCreationGesture.start.y, width: 340, height: 130 });
        return;
      }
      const raw = { x: Math.min(textCreationGesture.start.x, point.x), y: Math.min(textCreationGesture.start.y, point.y), width: Math.max(TEXT_BOX_MINIMUM.width, Math.abs(point.x - textCreationGesture.start.x)), height: Math.max(TEXT_BOX_MINIMUM.height, Math.abs(point.y - textCreationGesture.start.y)), rotation: 0 };
      const snapped = snapTransform(raw, { guides: textCreationGesture.guides, bypass: event.altKey, baselineOffset: renderedFirstLineBaselineOffset({ fontFamily: activeNote.font, fontSize: 17, lineHeight: activeNote.lineHeight, paddingTop: 8 }) });
      setTextCreationGesture((current) => current ? { ...current, current: point, preview: snapped, bypass: event.altKey } : current);
      setPrecisionMeasurement({ x: snapped.x, y: snapped.y, width: snapped.width, height: snapped.height });
      return;
    }
    if (selectionMarquee) {
      setSelectionMarquee((current) => current ? { ...current, current: point } : current);
      return;
    }
    if (drawingStrokeId) {
      updatePage((page) => ({
        ...page,
        strokes: page.strokes.map((stroke) => stroke.id === drawingStrokeId
          ? { ...stroke, points: [...stroke.points, point] }
          : stroke),
      }), false);
      return;
    }
    const activeTransformGesture = transformGestureRef.current ?? transformGesture;
    if (activeTransformGesture) {
      let deltaX = point.x - activeTransformGesture.start.x;
      let deltaY = point.y - activeTransformGesture.start.y;
      if (activeTransformGesture.action === "move") {
        let axes: readonly ("x" | "y")[] | undefined;
        if (event.shiftKey) {
          if (Math.abs(deltaX) >= Math.abs(deltaY)) { deltaY = 0; axes = ["x"]; }
          else { deltaX = 0; axes = ["y"]; }
        }
        const snapped = snapTransform({ ...activeTransformGesture.original, x: activeTransformGesture.original.x + deltaX, y: activeTransformGesture.original.y + deltaY }, { guides: activeTransformGesture.guides, bypass: event.altKey, axes, baselineOffset: activeTransformGesture.baselineOffset });
        const correctionX = snapped.x - (activeTransformGesture.original.x + deltaX);
        const correctionY = snapped.y - (activeTransformGesture.original.y + deltaY);
        let movement = { x: deltaX + correctionX, y: deltaY + correctionY };
        if (activeNote.mode === "notebook") {
          movement = activeTransformGesture.textIds.length > 1
            ? clampGroupTranslation([...activeTransformGesture.originals.values()], movement)
            : (() => {
                const recovered = clampTransformPositionToBounds({ ...activeTransformGesture.original, x: activeTransformGesture.original.x + movement.x, y: activeTransformGesture.original.y + movement.y });
                return { x: recovered.x - activeTransformGesture.original.x, y: recovered.y - activeTransformGesture.original.y };
              })();
        }
        if (activeTransformGesture.textIds.length > 1) {
          updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => {
            const originalBlock = activeTransformGesture.originals.get(block.id);
            return originalBlock ? { ...block, x: originalBlock.x + movement.x, y: originalBlock.y + movement.y } : block;
          }) }), false);
        } else updateSelectedTransform(activeTransformGesture.ref, { x: activeTransformGesture.original.x + movement.x, y: activeTransformGesture.original.y + movement.y }, false, undefined, true);
        setPrecisionMeasurement({ x: activeTransformGesture.original.x + movement.x, y: activeTransformGesture.original.y + movement.y, width: activeTransformGesture.original.width, height: activeTransformGesture.original.height });
      } else if (activeTransformGesture.action === "resize") {
        const minimum = activeTransformGesture.ref.kind === "text" ? TEXT_BOX_MINIMUM : DEFAULT_TRANSFORM_MINIMUM;
        const resized = resizeDimensionsFromWorldDelta(activeTransformGesture.original, { x: deltaX, y: deltaY }, minimum);
        const width = resized.width;
        let height = resized.height;
        if (event.shiftKey) height = Math.max(minimum.height, width * (activeTransformGesture.original.height / activeTransformGesture.original.width));
        const proposed = { ...activeTransformGesture.original, width, height };
        const result = resolveResizeSnap(proposed, activeTransformGesture.guides, { zoom: activeNote.mode === "canvas" ? activeNote.canvas.zoom : notebookZoom / 100, enabled: !event.altKey });
        setActiveSnapGuides(result.guides);
        const recovered = activeNote.mode === "notebook" ? clampTransformToBounds(result.rect, NOTEBOOK_PAGE_BOUNDS, minimum) : result.rect;
        const textHeightChanged = activeTransformGesture.ref.kind === "text" || activeTransformGesture.ref.kind === "shape";
        const manualOverflow = !textHeightChanged ? undefined
          : recovered.height < activeTransformGesture.original.height - 1 ? "clip"
            : recovered.height > activeTransformGesture.original.height + 1 ? "grow"
              : undefined;
        updateSelectedTransform(activeTransformGesture.ref, recovered, false, manualOverflow);
        setPrecisionMeasurement({ x: recovered.x, y: recovered.y, width: recovered.width, height: recovered.height });
      } else {
        const center = { x: activeTransformGesture.original.x + activeTransformGesture.original.width / 2, y: activeTransformGesture.original.y + activeTransformGesture.original.height / 2 };
        const startAngle = Math.atan2(activeTransformGesture.start.y - center.y, activeTransformGesture.start.x - center.x);
        const angle = Math.atan2(point.y - center.y, point.x - center.x);
        const degrees = activeTransformGesture.original.rotation + ((angle - startAngle) * 180) / Math.PI;
        updateSelectedTransform(activeTransformGesture.ref, { rotation: event.shiftKey ? Math.round(degrees / 15) * 15 : degrees });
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

  const endPointerGesture = (event?: ReactPointerEvent) => {
    if (event && surfacePointerIdRef.current !== event.pointerId) return;
    const captured = surfacePointerCaptureRef.current;
    surfacePointerCaptureRef.current = null;
    surfacePointerIdRef.current = null;
    if (captured && event?.pointerId !== undefined && captured.hasPointerCapture?.(event.pointerId)) {
      captured.releasePointerCapture?.(event.pointerId);
    }
    if (textCreationGesture) {
      const { start, current } = textCreationGesture;
      const width = Math.abs(current.x - start.x);
      const height = Math.abs(current.y - start.y);
      const zoom = activeNote.mode === "canvas" ? activeNote.canvas.zoom : notebookZoom / 100;
      const isSmallDrag = Math.hypot(current.x - start.x, current.y - start.y) * zoom < 8;
      const unsnapped = isSmallDrag
        ? { x: start.x, y: start.y, width: 340, height: 130, rotation: 0 }
        : { x: Math.min(start.x, current.x), y: Math.min(start.y, current.y), width: Math.max(TEXT_BOX_MINIMUM.width, width), height: Math.max(TEXT_BOX_MINIMUM.height, height), rotation: 0 };
      const bypass = event?.altKey ?? textCreationGesture.bypass;
      const rect = textCreationGesture.preview ?? snapTransform(unsnapped, { guides: textCreationGesture.guides, bypass, baselineOffset: renderedFirstLineBaselineOffset({ fontFamily: activeNote.font, fontSize: 17, lineHeight: activeNote.lineHeight, paddingTop: 8 }) });
      addBlock("body", { x: rect.x, y: rect.y }, rect, false, true);
    }
    if (selectionMarquee) {
      const left = Math.min(selectionMarquee.start.x, selectionMarquee.current.x);
      const right = Math.max(selectionMarquee.start.x, selectionMarquee.current.x);
      const top = Math.min(selectionMarquee.start.y, selectionMarquee.current.y);
      const bottom = Math.max(selectionMarquee.start.y, selectionMarquee.current.y);
      if (right - left > 5 || bottom - top > 5) {
        const ids = activePage.blocks.filter((block) => block.type === "text" && block.x < right && block.x + block.width > left && block.y < bottom && block.y + block.height > top).map((block) => block.id);
        setSelectedTextIds(ids);
        const primary = activePage.blocks.find((block) => block.id === ids[0]);
        setSelected(primary ? { kind: primary.type, id: primary.id, noteId: activeNote.id, pageId: activePage.id } : undefined);
      } else { setSelected(undefined); setSelectedTextIds([]); }
    }
    if (transformGestureRef.current || transformGesture || arrowHandleGestureRef.current || arrowHandleGesture || panning || drawingStrokeId || textCreationGesture) finishInteraction();
    const points = lassoPoints;
    if (lassoStart.current && points.length > 2) {
      const bounds = lassoBounds(points);
      if (bounds.width > 24 && bounds.height > 24) {
        const selections = collectLassoSelections(points);
        if (selections.length) setLinkDraft({ source: selections[0].source, selections, sourceText: selections.map((selection) => selection.sourceText).filter(Boolean).join(" ") });
        else setToast("No text, drawing, shape, or imported material was inside the lasso.");
      }
    }
    transformGestureRef.current = null;
    setTransformGesture(null);
    arrowHandleGestureRef.current = null;
    setArrowHandleGesture(null);
    setTextCreationGesture(null);
    setSelectionMarquee(null);
    setActiveSnapGuides([]);
    setPrecisionMeasurement(null);
    setDrawingStrokeId(null);
    setPanning(null);
    lassoStart.current = null;
    setLassoPoints([]);
  };

  const addBlock = (kind: "body" | "shape", point: { x: number; y: number }, geometry?: Transform, record = true, geometryResolved = false) => {
    const rect = geometry && geometryResolved ? geometry : geometry ? snapTransform(geometry, { bypass: false }) : snapTransform({ x: point.x, y: point.y, width: kind === "shape" ? 240 : 340, height: 130, rotation: 0 });
    const block: TextBlock = {
      id: createId("block"), type: kind === "shape" ? "shape" : "text", kind,
      html: kind === "shape" ? "<div>New idea</div>" : "<div>Type here…</div>",
      ...rect,
    };
    updatePage((page) => ({ ...page, blocks: [...page.blocks, block] }), record);
    selectTextBlock({ kind: block.type, id: block.id, noteId: activeNote.id, pageId: activePage.id });
    setTool("select");
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-editor-id="${block.id}"]`)?.focus());
  };

  const addPrimitiveShape = (point: { x: number; y: number }, primitive: ShapeType) => {
    const size = primitive === "arrow" ? { width: 240, height: 150 } : { width: 170, height: 170 };
    const rect = snapTransform({ x: point.x, y: point.y, ...size, rotation: 0 });
    const block: TextBlock = {
      id: createId("shape"), type: "shape", kind: "shape", html: "", ...rect,
      shapeType: primitive,
      ...(primitive === "arrow" ? { arrow: { ...DEFAULT_ARROW_GEOMETRY } } : {}),
    };
    updatePage((page) => ({ ...page, blocks: [...page.blocks, block] }));
    selectTextBlock({ kind: "shape", id: block.id, noteId: activeNote.id, pageId: activePage.id });
    setActiveSnapGuides([]);
    setTool("select");
  };

  const addStraightArrow = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const pad = 10;
    const width = Math.max(48, Math.abs(end.x - start.x) + pad * 2);
    const height = Math.max(48, Math.abs(end.y - start.y) + pad * 2);
    const x = (start.x + end.x - width) / 2;
    const y = (start.y + end.y - height) / 2;
    const rect = snapTransform({ x, y, width, height, rotation: 0 }, { bypass: true });
    const block: TextBlock = { id: createId("shape"), type: "shape", kind: "shape", html: "", ...rect, shapeType: "arrow", arrow: {
      tail: { x: (start.x - rect.x) / rect.width, y: (start.y - rect.y) / rect.height },
      tip: { x: (end.x - rect.x) / rect.width, y: (end.y - rect.y) / rect.height },
    } };
    updatePage((page) => ({ ...page, blocks: [...page.blocks, block] }));
    selectTextBlock({ kind: "shape", id: block.id, noteId: activeNote.id, pageId: activePage.id });
    setActiveSnapGuides([]);
    setPendingArrowStart(null);
    setPendingArrowPoint(null);
    setTool("select");
  };

  const handleSurfacePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest(".surface-heading, .tool-rail, .shape-tool-rail")) return;
    if (target.closest(".note-object, .attachment-card, .linked-region") && !["lasso", "draw", "text", "shape"].includes(tool)) return;
    const point = toWorld(event.clientX, event.clientY);
    if (activeNote.mode === "canvas" && (spaceDown || event.button === 1)) {
      beginInteraction();
      surfacePointerIdRef.current = event.pointerId;
      setPanning({ x: event.clientX, y: event.clientY, panX: activeNote.canvas.panX, panY: activeNote.canvas.panY });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "text") {
      // Keyboard/programmatic callers without a pointer identity retain the
      // established one-click creation path. Pointer events—including test
      // events—use the full live-preview gesture path.
      if (!event.pointerId) { addBlock("body", point); return; }
      beginInteraction();
      surfacePointerIdRef.current = event.pointerId;
      setTextCreationGesture({ start: point, current: point, guides: precisionGuides(), bypass: event.altKey });
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    else if (tool === "shape") {
      if (shapeType === "arrow") {
        if (pendingArrowStart) addStraightArrow(pendingArrowStart, point);
        else { setPendingArrowStart(point); setPendingArrowPoint(point); }
      } else addPrimitiveShape(point, shapeType);
    }
    else if (tool === "draw") {
      const id = createId("stroke");
      beginInteraction();
      surfacePointerIdRef.current = event.pointerId;
      updatePage((page) => ({ ...page, strokes: [...page.strokes, { id, color: brushColor, size: brushSize, points: [point], rotation: 0 }] }), false);
      setDrawingStrokeId(id);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    else if (tool === "lasso") {
      lassoStart.current = point;
      surfacePointerIdRef.current = event.pointerId;
      setLassoPoints([point]);
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (tool === "select") {
      setSelectionMarquee({ start: point, current: point });
      surfacePointerIdRef.current = event.pointerId;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  };

  const clearCanvasSelection = useCallback(() => {
    setSelected(undefined);
    setSelectedTextIds([]);
    setActiveEditorId(null);
    setFocusedEditorId(null);
    setFormatState(emptyFormatState());
    activeEditorRef.current = null;
    formattingRangeRef.current = null;
    lastNonEmptyTextRangeRef.current = null;
    lastNonEmptyTextOffsetsRef.current = null;
    finishInteraction();
    // A retained contenteditable selection can reclaim typing focus in Safari
    // even after blur. Escape must release both the caret and the DOM focus.
    window.getSelection()?.removeAllRanges();
    const focused = document.activeElement;
    if (focused instanceof HTMLElement) focused.blur();
  }, [finishInteraction]);

  const handleNotebookOutsidePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as Node;
    if (stageRef.current?.contains(target)) return;
    if (target instanceof Element && target.closest(".zoom-controls")) return;
    clearCanvasSelection();
  };

  const closeLinkDialog = useCallback(() => {
    setLinkDraft(null);
    setPdfLinkDestination(null);
    setLinkSearch("");
    inlineRangeRef.current = null;
  }, [setPdfLinkDestination]);

  const openLinkDialog = useCallback(() => {
    setPdfLinkDestination(null);
    const selection = window.getSelection();
    const editor = activeEditorRef.current;
    const liveRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const savedTextRange = lastNonEmptyTextRangeRef.current;
    const savedRange = editor && savedTextRange && editorRangeBelongsTo(savedTextRange, editor)
      ? savedTextRange.range
      : null;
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
  }, [activeNote.id, activePage.attachments, activePage.blocks, activePage.id, activePage.regions, selected, setPdfLinkDestination]);

  const linkedNoteTitle = () => {
    if (!linkDraft) return deriveLinkedNoteTitle();
    if (linkDraft.source.kind === "note") {
      const source = workspace.notes.find((note) => note.id === linkDraft.source.id);
      return normalizeNoteTitle(source?.title);
    }
    if (linkDraft.source.kind === "file") {
      const source = workspace.files.find((file) => file.id === linkDraft.source.id);
      return deriveLinkedNoteTitle(source?.name);
    }
    return deriveLinkedNoteTitle(linkDraft.sourceText);
  };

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
      return assignUnassignedNoteOrigins({
        ...current,
        links: nextLinks,
        notes: createdNote ? [createdNote, ...updatedNotes] : updatedNotes,
      });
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

  const authoredLinkForInlineTarget = (target: InlineLinkTarget, ref: ObjectRef) => target.sourceId
    ? workspace.links.find((link) => !link.broken && link.source.id === target.sourceId && link.target.id === ref.id)
    : undefined;

  const activateInlineLink = (target: InlineLinkTarget) => {
    const ref = resolveInlineLink(target);
    if (!ref) { setToast("That link destination is unavailable. Open References to repair it."); return; }
    const authoredLink = authoredLinkForInlineTarget(target, ref);
    activateLink(ref, authoredLink);
  };

  const runFormat = useCallback((command: string, value?: string) => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    const editorId = editor.dataset.editorId;
    if (!editorId) return;
    // Toolbar activation can move focus away from the contenteditable before
    // the command runs. Capture the live/saved range before refocusing so a
    // collapsed caret remains the command's prospective typing position.
    const inlineKey = command === "bold" ? "bold" : command === "italic" ? "italic" : command === "underline" ? "underline" : null;
    const listType = command === "insertUnorderedList" ? "ul" : command === "insertOrderedList" ? "ol" : null;
    const liveSelection = window.getSelection();
    const liveRange = liveSelection?.rangeCount ? liveSelection.getRangeAt(0) : null;
    const savedFormatRange = formattingRangeRef.current;
    const savedRange = savedFormatRange && editorRangeBelongsTo(savedFormatRange, editor)
      ? savedFormatRange.range
      : null;
    const liveRangeIsUsable = !!liveRange && rangeIsInsideEditor(liveRange, editor);
    const baseRange = liveRangeIsUsable ? liveRange : savedRange?.cloneRange();
    if (!baseRange) return;
    const range = inlineKey && baseRange.collapsed ? inlineCaretRangeAtBoundary(editor, baseRange) : baseRange;
    const caretWasNormalized = range !== baseRange;
    const listTypeBefore = listType ? listTypeAtRange(editor, range) : null;
    editor.focus();
    const selection = window.getSelection();
    // An equivalent remove/add cycle still destroys the browser's pending
    // typing styles at a collapsed caret. Preserve an already-live selection;
    // restore only when toolbar focus actually displaced it.
    if ((!liveRangeIsUsable || caretWasNormalized) && rangeIsInsideEditor(range, editor)) {
      selection?.removeAllRanges();
      selection?.addRange(range);
      formattingRangeRef.current = { editorId, range: range.cloneRange() };
    }
    beginInteraction();
    if (typeof document.execCommand === "function") document.execCommand(command, false, value);
    if (listType) {
      const currentRange = selection?.rangeCount ? selection.getRangeAt(0) : range;
      const expectedType = listTypeBefore === listType ? null : listType;
      if (listTypeAtRange(editor, currentRange) !== expectedType) {
        const fallbackRange = toggleListAtRange(editor, currentRange, listType);
        if (fallbackRange) {
          selection?.removeAllRanges();
          selection?.addRange(fallbackRange);
        }
      }
    }
    if (selection?.rangeCount && rangeIsInsideEditor(selection.getRangeAt(0), editor)) {
      formattingRangeRef.current = { editorId, range: selection.getRangeAt(0).cloneRange() };
    }
    // A pending inline style changes browser typing state but not DOM. Avoid an
    // empty input publication/render, which would erase that pending state.
    if (!inlineKey || !range.collapsed) {
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: command === "bold" ? "formatBold" : command === "italic" ? "formatItalic" : command === "underline" ? "formatUnderline" : "formatBlock" }));
    }
    finishInteraction();
    if (inlineKey && range.collapsed) setFormatState((current) => ({ ...current, [inlineKey]: !current[inlineKey] }));
    else setFormatState(currentFormatState(editor));
  }, [beginInteraction, finishInteraction]);

  const handleFormatKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, action: () => void) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    action();
  };

  const applyInlineStyle = useCallback((property: "color" | "background-color", value: string) => {
    const editor = activeEditorRef.current;
    const savedRange = formattingRangeRef.current;
    const range = editor && savedRange && editorRangeBelongsTo(savedRange, editor) ? savedRange.range : null;
    if (!editor || !range || range.collapsed || !editor.contains(range.commonAncestorContainer)) return;
    editor.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    beginInteraction();
    const nextRange = applyStyleToTextRange(editor, range, property, value);
    if (!nextRange) {
      finishInteraction();
      return;
    }
    selection?.removeAllRanges();
    selection?.addRange(nextRange);
    formattingRangeRef.current = { editorId: editor.dataset.editorId!, range: nextRange.cloneRange() };
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatSetBlockTextDirection" }));
    finishInteraction();
    setFormatState(currentFormatState(editor));
  }, [beginInteraction, finishInteraction]);

  const applyTextStyle = useCallback((property: "font-family" | "font-size", value: string, record = true) => {
    const editor = activeEditorRef.current;
    const savedRange = formattingRangeRef.current;
    const directRange = editor && savedRange && editorRangeBelongsTo(savedRange, editor) ? savedRange.range : null;
    const savedOffsets = lastNonEmptyTextOffsetsRef.current;
    const rebuiltRange = editor && savedOffsets && savedOffsets.editorId === editor.dataset.editorId
      ? editorRangeAtTextOffsets(editor, savedOffsets)
      : null;
    // Text offsets are authoritative whenever a non-empty selection was saved.
    // A detached Safari Range can still appear to belong to the editor after
    // its endpoints are promoted to the root, incorrectly expanding or
    // collapsing the range during a repeated formatting pass.
    const range = rebuiltRange && !rebuiltRange.collapsed ? rebuiltRange : directRange;
    const numericSize = Number.parseFloat(value);
    const normalizedWholeBoxHtml = (block: TextBlock) => {
      const authored = editor?.dataset.editorId === block.id
        ? (() => {
            const clone = editor.cloneNode(true) as HTMLDivElement;
            clone.querySelectorAll("[data-wrap-exclusion]").forEach((node) => node.remove());
            return clone.innerHTML;
          })()
        : block.html;
      const container = document.createElement("div");
      container.innerHTML = authored;
      let removedOverride = false;
      container.querySelectorAll<HTMLElement>("[style]").forEach((element) => {
        if (!element.style.getPropertyValue(property)) return;
        element.style.removeProperty(property);
        removedOverride = true;
        if (!element.getAttribute("style")?.trim()) element.removeAttribute("style");
      });
      // Most whole-box changes have no inline family/size override to remove.
      // Return their authored HTML byte-for-byte so existing highlight, color,
      // emphasis, and link markup cannot be normalized away as a side effect.
      return removedOverride ? sanitizeRichText(container.innerHTML) : authored;
    };
    const applyToWholeBox = (blockId: string) => {
      lastAppliedInlineFontSizeRef.current = null;
      updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id !== blockId ? block : {
        ...block,
        // Whole-box typography is block typography. Clear only the matching
        // inline override so bold, links, color, and highlight remain intact.
        html: normalizedWholeBoxHtml(block),
        ...(property === "font-family" ? { fontFamily: value } : { fontSize: numericSize }),
      }) }), record);
      setFormatState((current) => ({ ...current, fontSize: property === "font-size" ? numericSize : current.fontSize }));
    };
    if (editor && range && !range.collapsed && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      // Safari transfers keyboard focus back to a contenteditable when its
      // DOM selection is rewritten. While a font input/select is active, keep
      // the saved Range off-screen so Enter and remaining digits stay in the
      // toolbar instead of replacing selected list text.
      const restoreLiveTextSelection = document.activeElement === editor;
      if (restoreLiveTextSelection) {
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      if (record) beginInteraction();
      // Style authored text nodes individually. Wrapping extracted range
      // contents can split an OL/LI boundary in Safari and create empty list
      // rows when a whole line contains an existing inline size override.
      const nextRange = applyStyleToTextRange(editor, range, property, property === "font-family" ? fontStack(value) : value);
      if (!nextRange) {
        if (record) finishInteraction();
        return;
      }
      if (restoreLiveTextSelection) {
        selection?.removeAllRanges();
        selection?.addRange(nextRange);
      }
      formattingRangeRef.current = { editorId: editor.dataset.editorId!, range: nextRange.cloneRange() };
      const nextOffsets = selectionTextOffsets(nextRange, editor);
      if (nextOffsets) lastNonEmptyTextOffsetsRef.current = { editorId: editor.dataset.editorId!, ...nextOffsets };
      if (property === "font-size") lastAppliedInlineFontSizeRef.current = { editorId: editor.dataset.editorId!, value: numericSize };
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatSetBlockTextDirection" }));
      if (record) finishInteraction();
      const nextFormatState = currentFormatState(editor);
      setFormatState(property === "font-size" ? { ...nextFormatState, fontSize: numericSize } : nextFormatState);
      return;
    }
    // With no text range, an active/selected box is an explicit whole-box
    // context. Apply the size to every authored character rather than leaving
    // old inline font-size spans to override its block style.
    if (selected?.kind === "text" || selected?.kind === "shape") {
      applyToWholeBox(selected.id);
      return;
    }
  }, [beginInteraction, finishInteraction, selected, updatePage]);

  const prepareEditorForHistoryChange = useCallback(() => {
    const editor = activeEditorRef.current;
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const offsets = editor && range ? selectionTextOffsets(range, editor) : null;
    if (editor && offsets && document.activeElement === editor) {
      setEditorSelectionRestore({
        id: editor.dataset.editorId!,
        ...offsets,
        version: ++editorSelectionRestoreVersionRef.current,
        focus: true,
      });
    }
    formattingRangeRef.current = null;
    lastNonEmptyTextRangeRef.current = null;
    lastNonEmptyTextOffsetsRef.current = null;
    lastAppliedInlineFontSizeRef.current = null;
    setFormatState(emptyFormatState());
    setFontSizeDraft(null);
    fontSizeLiveValueRef.current = null;
  }, []);

  const undo = useCallback(() => {
    // A keyboard Undo can arrive before contenteditable blurs. First close that
    // coalesced edit, then traverse exactly one application-history boundary.
    finishInteraction();
    prepareEditorForHistoryChange();
    setHistory((current) => undoHistory(current));
    setSaveState("saving");
  }, [finishInteraction, prepareEditorForHistoryChange]);
  const redo = useCallback(() => {
    finishInteraction();
    prepareEditorForHistoryChange();
    setHistory((current) => redoHistory(current));
    setSaveState("saving");
  }, [finishInteraction, prepareEditorForHistoryChange]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable=true]");
      const nativeTextField = target instanceof HTMLElement && target.matches("input, textarea, select");
      const mod = event.metaKey || event.ctrlKey;
      if (applicationSettingsOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeApplicationSettings();
        }
        return;
      }
      if (zoomShortcutRef.current(event)) return;
      if (mod && event.key.toLowerCase() === "z") {
        // Keep a number/search input's own temporary-edit history intact. Rich
        // text has a model-backed history, so it receives one prevented event
        // and never competes with the browser's contenteditable Undo.
        if (nativeTextField) return;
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
        event.preventDefault();
        if (clearWorkspaceDialogOpen) {
          event.preventDefault();
          if (!workspaceResetting) {
            setClearWorkspaceDialogOpen(false);
            setWorkspaceResetError(null);
            window.requestAnimationFrame(() => workspaceMenuButtonRef.current?.focus());
          }
          return;
        }
        const restoreTraceFocus = navigationTraceOpen;
        if (navigationTraceOpen) setNavigationTraceOpen(false);
        if (linkPeek) { setLinkPeek(null); suppressNextLinkActivationRef.current = false; }
        closeLinkDialog(); setWorkspaceMenuOpen(false); setTool("select"); clearCanvasSelection();
        if (restoreTraceFocus) navigationTraceButtonRef.current?.focus();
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
        if (selectedTextIds.length > 1) {
          const ids = new Set(selectedTextIds);
          const requested = { x: event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0, y: event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0 };
          const movement = activeNote.mode === "notebook"
            ? clampGroupTranslation(activePage.blocks.filter((block) => ids.has(block.id)), requested)
            : requested;
          updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => !ids.has(block.id) ? block : {
            ...block,
            x: block.x + movement.x,
            y: block.y + movement.y,
          }) }));
          return;
        }
        const current = objectTransform(activePage, selected);
        if (!current) return;
        updateSelectedTransform(selected, {
          x: current.x + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0),
          y: current.y + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0),
        }, true, undefined, true);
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
      if (nextTool) { setPendingArrowStart(null); setPendingArrowPoint(null); setTool(nextTool); }
    };
    const keyup = (event: KeyboardEvent) => { if (event.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    return () => { window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); };
  }, [activeNote.mode, activePage, applicationSettingsOpen, clearCanvasSelection, clearWorkspaceDialogOpen, closeApplicationSettings, closeLinkDialog, deleteSelected, linkPeek, moveNavigationHistory, navigationTraceOpen, openLinkDialog, redo, runFormat, selected, selectedTextIds, undo, updatePage, updateSelectedTransform, workspaceResetting]);

  const enqueueMaterialImport = (work: () => Promise<void>) => {
    const queued = materialImportQueueRef.current.then(work, work);
    materialImportQueueRef.current = queued.then(() => undefined, () => undefined);
    return queued;
  };

  const importMaterial = async (file: File, options: boolean | TemplateImportOptions = false, placementIndex = 0) => {
    const templateOptions = typeof options === "boolean" ? { asTemplate: options } : options;
    const asTemplate = templateOptions.asTemplate ?? false;
    const assetId = createId("asset");
    const metadata = await workspaceStorage.putAttachment({ id: assetId, blob: file, name: file.name, mime: file.type });
    const url = URL.createObjectURL(file);
    assetRefreshGenerationRef.current += 1;
    setAssetUrls((current) => ({ ...current, [assetId]: url }));
    if (asTemplate) {
      if (file.type !== "application/pdf" && file.type !== "image/png") {
        setToast("Notebook templates must be a PDF or PNG");
        return;
      }
      const templateMime: NotebookTemplate["mime"] = file.type;
      const fileId = createId("file");
      const templateId = createId("template");
      const added = addNotebookTemplate({
        ...workspace, files: [...workspace.files, {
          id: fileId, folderId: getDefaultFolderId(workspace, "imported-material"), assetId, name: file.name,
          mime: templateMime, size: metadata.size, updatedAt: new Date().toISOString(), noteId: activeNote.id, pageId: activePage.id,
        }],
      }, { id: templateId, assetId, fileId, name: file.name, mime: templateMime });
      let importedWorkspace: WorkspaceDocument = {
        ...added.workspace,
        notes: added.workspace.notes.map((note) => note.id === activeNote.id ? applyNotebookTemplate(note, added.template, activePage.id) : note),
      };
      let appliedFields = 0;
      if (templateOptions.savedLayoutId) {
        const sourceLayout = workspace.templateLayouts.find((layout) => layout.id === templateOptions.savedLayoutId);
        if (sourceLayout) {
          // A new file has a new durable template ID. Reusing a saved layout is
          // therefore an explicit adapted copy, never a hidden cross-template link.
          const saved = saveTemplateLayout(importedWorkspace, {
            ...sourceLayout,
            id: undefined,
            name: `${sourceLayout.name} — ${file.name}`,
            target: { kind: "notebook-template", templateId: added.template.id },
            // “All imported matching pages” includes PDF source pages that are
            // discovered after the initial provisional page-one import.
            instantiateOnNewPage: sourceLayout.instantiateOnNewPage || templateOptions.layoutScope === "all",
            version: undefined,
            createdAt: undefined,
            updatedAt: undefined,
          });
          const importedNote = saved.workspace.notes.find((note) => note.id === activeNote.id);
          const pageIds = templateOptions.layoutScope === "current" ? [activePage.id] : importedNote?.pages.filter((page) => page.notebookTemplateId === added.template.id).map((page) => page.id);
          const applied = applyTemplateLayout(saved.workspace, saved.layout.id, pageIds);
          importedWorkspace = applied.workspace;
          appliedFields = applied.report.created + applied.report.synchronized;
        }
      }
      applyWorkspace(() => importedWorkspace);
      setSelected(undefined);
      if (templateOptions.analyze) setQueuedTemplateAnalysis({ templateId: added.template.id, format: templateOptions.suggestionFormat ?? "individual" });
      setToast(templateOptions.savedLayoutId ? `${appliedFields} writing field${appliedFields === 1 ? "" : "s"} applied from an adapted local layout` : file.type === "application/pdf" ? "PDF set as a notebook template (background only)" : "PNG set as a notebook template (background only)");
      return;
    }
    const placementColumn = placementIndex % 3;
    const placementRow = Math.floor(placementIndex / 3);
    const placementOffset = 28;
    const attachment: Attachment = {
      id: createId("attachment"), assetId, name: file.name, mime: file.type || "application/octet-stream",
      size: metadata.size, x: (activeNote.mode === "canvas" ? 160 : 450) + placementColumn * placementOffset, y: (activeNote.mode === "canvas" ? 240 : 590) + placementRow * placementOffset,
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

  const importMaterialFiles = (files: readonly File[], options: boolean | TemplateImportOptions = false) => enqueueMaterialImport(async () => {
    // Keep storage writes and page updates in selection order. This avoids
    // last-completing-file races when the user selects several sources at once.
    for (const [placementIndex, file] of files.entries()) await importMaterial(file, options, placementIndex);
  });

  const chooseMaterialImport = (selectedFiles: readonly File[], source: PendingMaterialImport["source"] = "note") => {
    const files = Array.from(selectedFiles);
    if (!files.length) return;
    if (source === "dashboard") {
      // Dashboard imports are source records, not page-placement decisions.
      // Keep them independent of whichever note happens to be active behind
      // the dashboard, and file them in the durable Imported Material folder.
      void importExplorerFiles(files, getDefaultFolderId(workspace, "imported-material"));
    } else if (activeNote.mode === "notebook") setPendingMaterialImport({ files, source, kind: "material" });
    else void importMaterialFiles(files);
  };

  const updateTemplatePageCount = (templateId: string, pageCount: number) => {
    applyWorkspace((current) => {
      const template = current.notebookTemplates.find((item) => item.id === templateId);
      if (!template || template.pageCount === pageCount) return current;
      const updatedTemplate = { ...template, pageCount };
      const addedPageIds: string[] = [];
      const notes = current.notes.map((note) => {
        const firstTemplatePage = note.pages.find((page) => page.notebookTemplateId === templateId && (page.backgroundPageNumber ?? 1) === 1);
        if (!firstTemplatePage) return note;
        const expanded = expandNotebookTemplatePages(note, updatedTemplate, firstTemplatePage.id);
        addedPageIds.push(...expanded.addedPageIds);
        return expanded.note;
      });
      let expandedWorkspace: WorkspaceDocument = {
        ...current,
        notebookTemplates: current.notebookTemplates.map((item) => item.id === templateId ? updatedTemplate : item),
        notes,
      };
      // Add fields only to newly-created PDF surfaces. Existing fields retain
      // their idempotent authored/customized preservation guarantees.
      for (const layout of expandedWorkspace.templateLayouts.filter((item) => item.target.kind === "notebook-template" && item.target.templateId === templateId && item.instantiateOnNewPage)) {
        expandedWorkspace = applyTemplateLayout(expandedWorkspace, layout.id, addedPageIds).workspace;
      }
      return expandedWorkspace;
    }, false);
  };

  const importExplorerFiles = (fileList: FileList | readonly File[], destinationFolderId?: string) => {
    const files = Array.from(fileList);
    if (!files.length) return Promise.resolve();
    const selectedExplorerAtRequest = selectedExplorer;
    return enqueueMaterialImport(async () => {
      const currentWorkspace = historyRef.current.present;
      const selectedFolderId = selectedExplorerAtRequest?.kind === "folder" ? selectedExplorerAtRequest.id
        : selectedExplorerAtRequest?.kind === "note" ? currentWorkspace.notes.find((note) => note.id === selectedExplorerAtRequest.id)?.folderId
          : selectedExplorerAtRequest?.kind === "file" ? currentWorkspace.files.find((file) => file.id === selectedExplorerAtRequest.id)?.folderId : undefined;
      const folderId = destinationFolderId ?? selectedFolderId ?? getDefaultFolderId(currentWorkspace, "imported-material");
      const created: WorkspaceFile[] = [];
      const nextUrls: Record<string, string> = {};
      for (const file of files) {
        const assetId = createId("asset");
        const metadata = await workspaceStorage.putAttachment({ id: assetId, blob: file, name: file.name, mime: file.type });
        nextUrls[assetId] = URL.createObjectURL(file);
        created.push({ id: createId("file"), folderId, assetId, name: file.name, mime: file.type || "application/octet-stream", size: metadata.size, updatedAt: new Date().toISOString() });
      }
      if (!created.length) return;
      assetRefreshGenerationRef.current += 1;
      setAssetUrls((current) => ({ ...current, ...nextUrls }));
      applyWorkspace((current) => ({ ...current, files: [...current.files, ...created] }));
      setExpandedFolderIds((current) => new Set(current).add(folderId));
      selectExplorerItem({ kind: "file", id: created.at(-1)!.id });
      setToast(`${created.length} file${created.length === 1 ? "" : "s"} added to ${getFolderName(currentWorkspace, folderId)}`);
    });
  };

  const exportWorkspace = async () => {
    try {
      const blob = await workspaceStorage.exportPortable({ workspace });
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

  const exportNoteAsPdf = () => {
    if (activeNote.mode !== "notebook") return;
    setToast("Preparing every page for PDF export…");
    setPdfExportNote(structuredClone(activeNote));
  };

  const importWorkspace = async (file: File) => {
    try {
      const result = await workspaceStorage.importPortable(file);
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

  const requestClearWorkspace = () => {
    setWorkspaceMenuOpen(false);
    setWorkspaceResetError(null);
    setClearWorkspaceDialogOpen(true);
  };

  const openApplicationSettings = () => {
    if (workspaceMenuCloseTimerRef.current !== null) window.clearTimeout(workspaceMenuCloseTimerRef.current);
    workspaceMenuCloseTimerRef.current = null;
    setWorkspaceMenuOpen(false);
    setApplicationSettingsOpen(true);
  };

  const handleUiSizeChange = (next: UiSize) => {
    setUiSize(next);
    writeUiSize(next);
  };

  const handleColorThemeChange = (next: ColorTheme) => {
    setColorTheme(next);
    writeColorTheme(next);
  };

  const handleToolbarPreferencesChange = (next: ToolbarPreferences) => {
    setToolbarPreferences(next);
    writeToolbarPreferences(next);
  };

  const closeClearWorkspaceDialog = () => {
    if (workspaceResetting) return;
    setClearWorkspaceDialogOpen(false);
    setWorkspaceResetError(null);
    window.requestAnimationFrame(() => workspaceMenuButtonRef.current?.focus());
  };

  const handleClearWorkspaceDialogKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeClearWorkspaceDialog();
      return;
    }
    if (event.key !== "Tab") return;
    const dialog = clearWorkspaceDialogRef.current;
    if (!dialog) return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const clearWorkspaceFromScratch = async () => {
    if (workspaceResetInProgressRef.current) return;
    const freshWorkspace = createFreshWorkspace();
    const freshHistory = createHistory(freshWorkspace);
    const initialNote = freshWorkspace.notes[0];
    const generation = ++workspaceSaveGenerationRef.current;
    workspaceResetInProgressRef.current = true;
    setWorkspaceResetting(true);
    setWorkspaceResetError(null);
    setSaveState("saving");

    try {
      await materialImportQueueRef.current;
      await workspaceSaveQueueRef.current;
      await workspaceStorage.resetWorkspace(freshWorkspace);
      if (generation !== workspaceSaveGenerationRef.current) return;

      assetRefreshGenerationRef.current += 1;
      Object.values(assetUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      assetUrlsRef.current = {};
      setAssetUrls({});
      if (exportUrlRef.current) {
        URL.revokeObjectURL(exportUrlRef.current);
        exportUrlRef.current = null;
      }

      historyRef.current = freshHistory;
      setHistory(freshHistory);
      setDashboardOpen(true);
      setReferencesMapOpen(false);
      setFileSystemOpen(false);
      setFileSystemFolderId(null);
      setFileSystemView("icons");
      setFileSystemScope("all");
      setFileSystemSearch("");
      setFileSystemSort("name");
      setActiveNoteId(initialNote.id);
      setActivePageId(initialNote.pages[0].id);
      setSelected(undefined);
      setSelectedTextIds([]);
      setActiveEditorId(null);
      setFocusedEditorId(null);
      setFontSizeDraft(null);
      setEditorSelectionRestore(null);
      setHighlightedId(undefined);
      setSidebarTab("files");
      setSidebarOpen(true);
      setSidebarNear(false);
      setRightOpen(false);
      setInspectorTab("references");
      setTool("select");
      setSearchQuery("");
      setNotebookZoom(78);
      setLinkDraft(null);
      setLinkSearch("");
      setLinkPeek(null);
      setLinkPeekExpanded(false);
      setLinkPeekViewport({ zoom: 1 });
      setLinkPeekFrame(null);
      setNavHistory([{ kind: "dashboard" }]);
      setHistoryIndex(0);
      setLinkTrace([]);
      setActiveProjectTrace(undefined);
      setNavigationTraceOpen(false);
      setNavigationTraceOpenedByKeyboard(false);
      setTransformGesture(null);
      transformGestureRef.current = null;
      setTextCreationGesture(null);
      setSelectionMarquee(null);
      setActiveSnapGuides([]);
      setPrecisionMeasurement(null);
      setDrawingStrokeId(null);
      setLassoPoints([]);
      setPanning(null);
      setSpaceDown(false);
      setWorkspaceMenuOpen(false);
      setNoteDraft(null);
      setHelpOpen(false);
      setPendingMaterialImport(null);
      setQueuedTemplateAnalysis(null);
      setSuggestionFormatDialogOpen(false);
      templateAnalysis?.controller.abort();
      setTemplateAnalysis(null);
      setLayoutDesigner(null);
      setLayoutApplyDialog(null);
      setPdfViewer(null);
      setImageViewer(null);
      setImageViewerZoom(1);
      setPdfLinkDestination(null);
      setFocusedFolderId(null);
      setExpandedFolderIds(new Set(freshWorkspace.folders.map((folder) => folder.id)));
      setSelectedExplorer(null);
      setSelectedExplorerItems([]);
      setOpenedFileId(null);
      setRenamingExplorer(null);
      setExplorerActionMenu(null);
      setDraggedExplorer(null);
      setDraggedExplorerItems([]);
      setExplorerMoveDialog(null);
      setDraggedPageId(null);
      setFormatState(emptyFormatState());
      setFormatToolbarPosition(null);
      setClearWorkspaceDialogOpen(false);
      setSaveState("saved");
      setSaveError(null);
      setToast("Fresh workspace created");
      window.requestAnimationFrame(() => workspaceMenuButtonRef.current?.focus());
    } catch (error) {
      setWorkspaceResetError(error instanceof Error ? error.message : "The workspace could not be cleared.");
      setSaveState("error");
    } finally {
      workspaceResetInProgressRef.current = false;
      setWorkspaceResetting(false);
    }
  };

  const createNote = (draft: NoteDraft) => {
    const note = createEmptyNote(draft.folderId, draft.title.trim() || (draft.mode === "canvas" ? "Untitled canvas" : "Untitled note"), draft.mode, draft.template);
    const workspaceWithNote = { ...workspace, notes: [note, ...workspace.notes] };
    const nextProjectTrace = fileSystemOpen && activeProjectTrace?.stations.length
      ? appendProjectTrace(activeProjectTrace, {
        canonicalId: `note:${note.id}`,
        kind: "note",
        label: note.title,
        pageId: note.pages[0].id,
        pageLabel: note.pages[0].title,
        pageOrdinal: 1,
        location: folderPath(workspaceWithNote, note.folderId),
        mode: "filesystem",
        action: "opened-from-folder",
        labelForTransition: "Opened in folder",
      }, workspace.id)
      : seedTraceFromOrigin(workspaceWithNote, workspace.id, note, note.pages[0]);
    applyWorkspace(() => workspaceWithNote);
    setActiveProjectTrace(nextProjectTrace);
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

  const appendPage = (template = activePage.template) => {
    const result = createModelPage(activeNote, template);
    // New page is deliberately distinct from Duplicate: it starts with the
    // current built-in template but never inherits imported page media or
    // other source-page surface metadata.
    const instantiated = instantiateLayoutsForNewPage(workspace, result.page);
    updateNote(activeNote.id, () => ({ ...result.note, pages: result.note.pages.map((page) => page.id === result.page.id ? instantiated : page) }));
    setActivePageId(instantiated.id);
    return instantiated.id;
  };

  const addPage = () => {
    appendPage();
    setSidebarTab("pages");
  };

  const duplicatePage = (pageId: string) => {
    const result = duplicateModelPage(activeNote, pageId);
    updateNote(activeNote.id, () => result.note);
    if (result.page) setActivePageId(result.page.id);
    return result.page?.id ?? null;
  };

  const removePage = (pageId: string) => {
    if (activeNote.pages.length <= 1) { setToast(`A ${documentKind(activeNote)} must keep at least one page.`); return; }
    const index = activeNote.pages.findIndex((page) => page.id === pageId);
    applyWorkspace((current) => trashPage(current, activeNote.id, pageId));
    if (pageId === activePage.id) setActivePageId(activeNote.pages[Math.max(0, index - 1)].id);
  };

  const removeNote = (noteId: string) => {
    if (workspace.notes.length <= 1) { setToast("A workspace must keep at least one note or canvas."); return; }
    const next = workspace.notes.find((note) => note.id !== noteId)!;
    applyWorkspace((current) => trashNote(current, noteId));
    if (noteId === activeNote.id) { setActiveNoteId(next.id); setActivePageId(next.pages[0].id); }
    if (selectedExplorer?.kind === "note" && selectedExplorer.id === noteId) setSelectedExplorer(null);
    setSelectedExplorerItems((current) => current.filter((item) => !(item.kind === "note" && item.id === noteId)));
  };

  const explorerFolderId = (ref = selectedExplorer) => {
    if (!ref) return null;
    if (ref.kind === "folder") return ref.id;
    if (ref.kind === "note") return workspace.notes.find((note) => note.id === ref.id)?.folderId ?? null;
    return workspace.files.find((file) => file.id === ref.id)?.folderId ?? null;
  };

  const explorerRefKey = (ref: ExplorerRef) => `${ref.kind}:${ref.id}`;
  const isExplorerSelected = (ref: ExplorerRef) => selectedExplorerItems.some((item) => explorerRefKey(item) === explorerRefKey(ref));
  const isExplorerRefVisible = (document: WorkspaceDocument, ref: ExplorerRef) => {
    if (!fileSystemOpen) return false;
    const query = fileSystemSearch.trim().toLowerCase();
    const matches = (name: string, detail = "") => !query || `${name} ${detail}`.toLowerCase().includes(query);
    if (ref.kind === "folder") {
      const folder = document.folders.find((item) => item.id === ref.id);
      if (!folder || fileSystemScope === "notes" || fileSystemScope === "files" || fileSystemScope === "recent") return false;
      return fileSystemScope === "folders"
        ? matches(folder.name, getFolderName(document, folder.id))
        : folder.parentId === fileSystemFolderId && matches(folder.name, "folder");
    }
    if (ref.kind === "note") {
      const note = document.notes.find((item) => item.id === ref.id);
      if (!note || fileSystemScope === "files" || fileSystemScope === "folders") return false;
      if (fileSystemScope === "recent") {
        return [...document.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8).some((item) => item.id === note.id) && matches(note.title, note.mode === "canvas" ? "canvas" : "note notebook");
      }
      return (fileSystemScope === "notes" && !fileSystemFolderId || note.folderId === fileSystemFolderId) && matches(note.title, note.mode === "canvas" ? "canvas" : "note notebook");
    }
    const file = document.files.find((item) => item.id === ref.id);
    if (!file || fileSystemScope === "notes" || fileSystemScope === "folders") return false;
    if (fileSystemScope === "recent") {
      return [...document.files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8).some((item) => item.id === file.id) && matches(file.name, file.mime);
    }
    return (fileSystemScope === "files" && !fileSystemFolderId || file.folderId === fileSystemFolderId) && matches(file.name, file.mime);
  };
  const selectExplorerItem = (ref: ExplorerRef, extend = false) => {
    setSelectedExplorer(ref);
    setSelectedExplorerItems((current) => {
      if (!extend) return [ref];
      const key = explorerRefKey(ref);
      const openedFolder = fileSystemFolderId && current.length === 1 && current[0].kind === "folder" && current[0].id === fileSystemFolderId;
      if (openedFolder && ref.kind !== "folder") return [ref];
      return current.some((item) => explorerRefKey(item) === key)
        ? current.filter((item) => explorerRefKey(item) !== key)
        : [...current, ref];
    });
  };
  const itemsToMove = (ref: ExplorerRef) => isExplorerSelected(ref) && selectedExplorerItems.length
    ? selectedExplorerItems
    : [ref];
  const deleteExplorerSelection = (ref: ExplorerRef) => {
    const items = itemsToMove(ref);
    if (items.length === 1) {
      if (ref.kind === "folder") deleteFolder(ref.id);
      else if (ref.kind === "note") removeNote(ref.id);
      else removeFile(ref.id);
      return;
    }
    if (items.some((item) => item.kind === "folder") && !window.confirm(`Move ${items.length} selected items and their folder contents to Trash?`)) return;
    const next = trashWorkspaceItems(workspace, items);
    if (next === workspace) { setToast("A workspace must keep at least one note or canvas."); return; }
    applyWorkspace(() => next);
    if (!next.notes.some((note) => note.id === activeNote.id)) {
      const replacement = next.notes[0];
      if (replacement) { setActiveNoteId(replacement.id); setActivePageId(replacement.pages[0].id); }
    }
    setSelectedExplorer(null);
    setSelectedExplorerItems([]);
  };
  const explorerItemName = (ref: ExplorerRef) => ref.kind === "folder"
    ? workspace.folders.find((item) => item.id === ref.id)?.name
    : ref.kind === "note"
      ? normalizeNoteTitle(workspace.notes.find((item) => item.id === ref.id)?.title)
      : workspace.files.find((item) => item.id === ref.id)?.name;
  const openExplorerMoveDialog = (refs: ExplorerRef[]) => {
    const items = refs.filter((ref, index) => refs.findIndex((item) => explorerRefKey(item) === explorerRefKey(ref)) === index);
    if (items.length) setExplorerMoveDialog({ items, destinationFolderId: "" });
  };
  const completeExplorerMove = () => {
    if (!explorerMoveDialog?.destinationFolderId) { setToast("Choose a destination folder."); return; }
    const validation = validateWorkspaceMove(workspace, explorerMoveDialog.items, explorerMoveDialog.destinationFolderId);
    if (!validation.valid) { setToast(validation.reason); return; }
    const movedItems = validation.items;
    const nextWorkspace = moveWorkspaceItems(workspace, movedItems, explorerMoveDialog.destinationFolderId);
    applyWorkspace(() => nextWorkspace);
    setExpandedFolderIds((current) => new Set(current).add(explorerMoveDialog.destinationFolderId));
    const visibleMovedItems = movedItems.filter((item) => isExplorerRefVisible(nextWorkspace, item));
    setSelectedExplorer(visibleMovedItems[0] ?? null);
    setSelectedExplorerItems(visibleMovedItems);
    setExplorerMoveDialog(null);
    setToast(`Moved ${movedItems.length} item${movedItems.length === 1 ? "" : "s"}.`);
  };

  const addFolder = (parentId = explorerFolderId()) => {
    const name = window.prompt("Folder name");
    if (name?.trim()) {
      applyWorkspace((current) => createFolder(current, name, parentId));
      if (parentId) setExpandedFolderIds((current) => new Set(current).add(parentId));
    }
  };

  const beginExplorerRename = (ref: ExplorerRef, value: string) => {
    selectExplorerItem(ref);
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
    if (!folder || folder.systemRole) return;
    if (!window.confirm(`Move “${folder.name}” and everything inside it to Trash?`)) return;
    const next = trashFolder(workspace, folderId);
    if (next === workspace) { setToast("A workspace must keep at least one note or canvas."); return; }
    applyWorkspace(() => next);
    setSelectedExplorer(null);
    setSelectedExplorerItems([]);
  };

  const removeFile = (fileId: string) => {
    applyWorkspace((current) => trashFile(current, fileId));
    if (selectedExplorer?.kind === "file" && selectedExplorer.id === fileId) setSelectedExplorer(null);
    setSelectedExplorerItems((current) => current.filter((item) => !(item.kind === "file" && item.id === fileId)));
  };

  const startExplorerDrag = (event: React.DragEvent, ref: ExplorerRef) => {
    const items = itemsToMove(ref);
    event.dataTransfer?.setData("application/x-lattice-explorer", JSON.stringify(items));
    event.dataTransfer?.setData("text/plain", ref.id);
    setDraggedExplorer(ref);
    setDraggedExplorerItems(items);
  };

  const dropExplorerItem = (targetFolderId: string, event?: React.DragEvent) => {
    let refs = draggedExplorerItems.length ? draggedExplorerItems : draggedExplorer ? [draggedExplorer] : [];
    const encoded = event?.dataTransfer?.getData("application/x-lattice-explorer");
    if (encoded) {
      try {
        const parsed = JSON.parse(encoded) as ExplorerRef[] | ExplorerRef;
        refs = Array.isArray(parsed) ? parsed : [parsed];
      } catch { /* use state fallback */ }
    }
    const validation = validateWorkspaceMove(workspace, refs, targetFolderId);
    if (!validation.valid) {
      setToast(validation.reason);
      setDraggedExplorer(null);
      setDraggedExplorerItems([]);
      return;
    }
    applyWorkspace((current) => moveWorkspaceItems(current, validation.items, targetFolderId));
    setExpandedFolderIds((current) => new Set(current).add(targetFolderId));
    setSelectedExplorer(validation.items[0]);
    setSelectedExplorerItems(validation.items);
    setDraggedExplorer(null);
    setDraggedExplorerItems([]);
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
    await Promise.all([...candidateIds].filter((id) => !used.has(id)).map((id) => workspaceStorage.deleteAttachment(id)));
    applyWorkspace((current) => removeTrashItem(current, trashId));
    await refreshAssetUrls();
  };

  const pageTarget = { kind: "page", id: activePage.id, noteId: activeNote.id, pageId: activePage.id } as ObjectRef;
  const openedFile = openedFileId ? workspace.files.find((file) => file.id === openedFileId) : undefined;
  const connectionTarget = openedFile ? { kind: "file", id: openedFile.id } as ObjectRef : selected ?? pageTarget;
  const incomingLinks = backlinksFor(workspace, connectionTarget);
  const outgoingLinks = outgoingFor(workspace, openedFile ? connectionTarget : pageTarget);
  const noteOutgoingLinks = directOutgoingFor(workspace, { kind: "note", id: activeNote.id, noteId: activeNote.id });
  const activeNotebookPageIds = new Set(activeNote.pages.map((page) => page.id));
  const refBelongsToActiveNotebook = (ref: ObjectRef) => ref.noteId === activeNote.id
    || (ref.kind === "note" && ref.id === activeNote.id)
    || activeNotebookPageIds.has(ref.pageId ?? "")
    || (ref.kind === "page" && activeNotebookPageIds.has(ref.id));
  const notebookConnections = workspace.links.filter((link) => refBelongsToActiveNotebook(link.source) || refBelongsToActiveNotebook(link.target));
  // The focused page and direct-note sections above remain useful shortcuts.
  // Do not repeat those same records in the notebook-wide list below.
  const focusedConnectionIds = new Set([...incomingLinks, ...noteOutgoingLinks, ...outgoingLinks].map((link) => link.id));
  const otherNotebookConnections = notebookConnections.filter((link) => !focusedConnectionIds.has(link.id));
  const selectedTransform = selected ? objectTransform(activePage, selected) : undefined;
  const path = folderPath(workspace, activeNote.folderId);
  const activePageOrdinal = Math.max(1, activeNote.pages.findIndex((page) => page.id === activePage.id) + 1);
  const directoryPageLabel = activeNote.title === activePage.title ? `Page ${activePageOrdinal}` : activePage.title;
  const activeTraceForView = activeProjectTrace?.projectId === workspace.id
    ? { ...activeProjectTrace, stations: activeProjectTrace.stations.map((station, index) => ({ ...station, current: index === activeProjectTrace.cursor })) }
    : seedTraceFromOrigin(workspace, workspace.id, activeNote, activePage);
  const immediatePredecessor = activeTraceForView.stations[activeTraceForView.cursor - 1];
  const linkPathTriggerLabel = "Open current path";

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return workspace.notes.flatMap((note) => {
      if (!query) return [{ note, page: note.pages[0] }];
      const noteMatches = note.title.toLowerCase().includes(query)
        || getFolderName(workspace, note.folderId).toLowerCase().includes(query);
      const matchingPage = noteMatches ? note.pages[0] : note.pages.find((page) => page.title.toLowerCase().includes(query)
        || page.blocks.some((block) => stripHtml(block.html).toLowerCase().includes(query)));
      return matchingPage ? [{ note, page: matchingPage }] : [];
    });
  }, [searchQuery, workspace]);

  const linkTargets = useMemo(() => {
    const query = linkSearch.trim().toLowerCase();
    const targets: Array<{ ref: ObjectRef; label: string; detail: string; searchText: string }> = [];
    workspace.folders.forEach((folder) => targets.push({ ref: { kind: "folder", id: folder.id }, label: folder.name, detail: `Folder · ${getFolderName(workspace, folder.id)}`, searchText: `${folder.name} ${getFolderName(workspace, folder.id)}` }));
    workspace.files.forEach((file) => targets.push({ ref: { kind: "file", id: file.id }, label: file.name, detail: `File · ${getFolderName(workspace, file.folderId)} · ${Math.max(1, Math.round(file.size / 1024))} KB`, searchText: `${file.name} ${getFolderName(workspace, file.folderId)}` }));
    workspace.notes.forEach((note) => note.pages.forEach((page, pageIndex) => {
      // A note-name query offers one canonical page destination, while an
      // explicit page-name query can still find any page in that notebook.
      targets.push({ ref: { kind: "page", id: page.id, noteId: note.id, pageId: page.id }, label: note.title, detail: `Page · ${page.title}`, searchText: `${pageIndex === 0 ? note.title : ""} ${page.title}` });
      page.blocks.forEach((block) => { const label = stripHtml(block.html).slice(0, 58) || "Text block"; targets.push({ ref: { kind: block.type, id: block.id, noteId: note.id, pageId: page.id }, label, detail: `${note.title} · ${page.title}`, searchText: `${label} ${page.title}` }); });
      page.attachments.forEach((attachment) => targets.push({ ref: { kind: attachment.mime === "application/pdf" ? "pdf" : "image", id: attachment.id, noteId: note.id, pageId: page.id }, label: attachment.name, detail: `${attachment.mime === "application/pdf" ? "PDF" : "Image"} · ${note.title}`, searchText: `${attachment.name} ${page.title}` }));
      page.regions.forEach((region) => targets.push({ ref: { kind: "region", id: region.id, noteId: note.id, pageId: page.id }, label: region.label, detail: `Linked region · ${note.title}`, searchText: `${region.label} ${page.title}` }));
    }));
    return targets
      .filter((target) => !query || target.searchText.toLowerCase().includes(query))
      .map(({ ref, label, detail }) => ({ ref, label, detail }))
      .slice(0, 80);
  }, [linkSearch, workspace]);

  const webLinkTarget = useMemo(() => {
    const href = normalizeWebLink(linkSearch);
    return href ? { ref: { kind: "web", id: href } as ObjectRef, label: webLinkLabel(href), detail: href } : null;
  }, [linkSearch]);

  const chooseLinkTarget = (target: { ref: ObjectRef; label: string }) => {
    if (target.ref.kind === "web") {
      createLink(target.ref, target.label);
      return;
    }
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

  const goToExplorerItem = (ref: ExplorerRef) => {
    const current = workspace;
    if (ref.kind === "folder") {
      const folder = current.folders.find((item) => item.id === ref.id);
      if (!folder) { setToast("That folder no longer exists."); return; }
      openFileSystem(folder.parentId, ref, true, "all");
      return;
    }
    const folderId = ref.kind === "note"
      ? current.notes.find((item) => item.id === ref.id)?.folderId
      : current.files.find((item) => item.id === ref.id)?.folderId;
    if (!folderId) { setToast(`That ${ref.kind} no longer exists.`); return; }
    openFileSystem(folderId, ref);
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
      deleteExplorerSelection(ref);
    }
  };

  const explorerActions = (ref: ExplorerRef, name: string, actions: Array<{ label: string; text: string; icon: React.ReactNode; run?: () => void }>) => {
    const open = explorerActionMenu?.kind === ref.kind && explorerActionMenu.id === ref.id;
    const connections = ref.kind === "folder" ? [] : directOutgoingFor(workspace, ref.kind === "note" ? { kind: "note", id: ref.id, noteId: ref.id } : { kind: "file", id: ref.id });
    const items = itemsToMove(ref);
    const menuActions = [
      { label: "Go to File", text: "Go to File", icon: <FolderOpen size={14} />, run: () => goToExplorerItem(ref) },
      ...(items.length > 1 ? [{ label: `Move ${items.length} selected items`, text: `Move ${items.length} selected`, icon: <FolderInput size={14} />, run: () => openExplorerMoveDialog(items) }] : []),
      ...actions,
    ];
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
        {menuActions.map((action) => <button key={action.label} role="menuitem" aria-label={action.label} onClick={(event) => {
          event.stopPropagation();
          setExplorerActionMenu(null);
          action.run?.();
        }}>{action.icon}<span>{action.text}</span></button>)}
        {ref.kind !== "folder" && <ExplorerConnectionsMenu name={name} connections={connections} onClose={() => setExplorerActionMenu(null)} onRepair={(link) => setLinkDraft({ source: link.source, repairLinkId: link.id })} onOpen={activateLink} onUnlink={unlink} />}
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
    const selectedFolder = isExplorerSelected(folderRef);
    return (
      <div className="folder-group" key={folder.id} role="treeitem" aria-expanded={expanded} aria-selected={selectedFolder} style={{ ["--depth" as string]: depth }}>
        <div
          data-testid={`folder-${folder.id}`} className={`folder-row explorer-row ${focusedFolderId === folder.id ? "focused" : ""} ${selectedFolder ? "selected" : ""} ${draggedExplorerItems.some((item) => explorerRefKey(item) === explorerRefKey(folderRef)) ? "dragging" : ""}`}
          style={{ paddingLeft: 4 + depth * 12 }} tabIndex={selectedFolder ? 0 : -1}
          draggable onDragStart={(event) => startExplorerDrag(event, folderRef)} onDragEnd={() => { setDraggedExplorer(null); setDraggedExplorerItems([]); }}
          onDragOver={(event) => { event.preventDefault(); event.currentTarget.classList.add("drop-target"); }}
          onDragLeave={(event) => event.currentTarget.classList.remove("drop-target")}
          onDrop={(event) => { event.preventDefault(); event.currentTarget.classList.remove("drop-target"); dropExplorerItem(folder.id, event); }}
          onClick={(event) => selectExplorerItem(folderRef, event.metaKey || event.ctrlKey)} onDoubleClick={() => setExpandedFolderIds((current) => { const next = new Set(current); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next; })}
          onKeyDown={(event) => { explorerKeyDown(event, folderRef, folder.name); if (event.key === "ArrowRight") setExpandedFolderIds((current) => new Set(current).add(folder.id)); if (event.key === "ArrowLeft") setExpandedFolderIds((current) => { const next = new Set(current); next.delete(folder.id); return next; }); }}
        >
          <button className="folder-disclosure" aria-label={`${expanded ? "Collapse" : "Expand"} ${folder.name}`} onClick={(event) => { event.stopPropagation(); setExpandedFolderIds((current) => { const next = new Set(current); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next; }); }}>{expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
          <button className="folder-open-button" aria-label={`Open ${folder.name} folder`} onClick={(event) => { event.stopPropagation(); openFileSystem(folder.id); }}>
            {expanded ? <FolderOpen className="folder-icon" size={15} /> : <Folder className="folder-icon" size={15} />}
            <span className="explorer-name">{renamingExplorer?.kind === "folder" && renamingExplorer.id === folder.id ? explorerName(folderRef, folder.name) : <strong>{folder.name}</strong>}</span>
          </button><small className="explorer-count" aria-label={`${notes.length + files.length + children.length} items`}>{notes.length + files.length + children.length}</small>
          {explorerActions(folderRef, folder.name, [
            { label: `New folder in ${folder.name}`, text: "New subfolder", icon: <FolderPlus size={14} />, run: () => addFolder(folder.id) },
            { label: `Rename ${folder.name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(folderRef, folder.name) },
            { label: `Move ${folder.name}`, text: "Move", icon: <FolderInput size={14} />, run: () => openExplorerMoveDialog(itemsToMove(folderRef)) },
            ...(folder.systemRole ? [] : [{ label: `Delete ${folder.name}`, text: "Delete", icon: <Trash2 size={14} />, run: () => deleteExplorerSelection(folderRef) }]),
          ])}
        </div>
        {expanded && <div role="group">
          {children.map((child) => renderFolder(child.id, depth + 1))}
          {notes.map((note) => { const ref: ExplorerRef = { kind: "note", id: note.id }; const isSelected = isExplorerSelected(ref); return <div data-testid={`note-${note.id}`} role="treeitem" aria-selected={isSelected} className={`note-row-shell explorer-row ${note.id === activeNote.id ? "active" : ""} ${isSelected ? "selected" : ""}`} key={note.id} style={{ paddingLeft: 25 + depth * 12 }} tabIndex={isSelected ? 0 : -1} draggable onDragStart={(event) => startExplorerDrag(event, ref)} onDragEnd={() => { setDraggedExplorer(null); setDraggedExplorerItems([]); }} onClick={(event) => selectExplorerItem(ref, event.metaKey || event.ctrlKey)} onDoubleClick={() => navigateTo(note.id)} onKeyDown={(event) => { explorerKeyDown(event, ref, note.title); if (event.key === "Enter") navigateTo(note.id); }}>
            <FileText className="note-icon" size={14} /><span className="explorer-name">{explorerName(ref, note.title)}<small>{note.mode} · {shortDateFormatter.format(new Date(note.updatedAt))}</small></span>{explorerActions(ref, note.title, [
              { label: `Link from ${note.title}`, text: "Create link", icon: <Link2 size={14} />, run: () => setLinkDraft({ source: { kind: "note", id: note.id, noteId: note.id } }) },
              { label: `Rename ${note.title}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, note.title) },
              { label: `Move ${note.title}`, text: "Move", icon: <FolderInput size={14} />, run: () => openExplorerMoveDialog(itemsToMove(ref)) },
              { label: `Move ${note.title} to Trash`, text: "Move to Trash", icon: <Trash2 size={14} />, run: () => deleteExplorerSelection(ref) },
            ])}
          </div>; })}
          {files.map((file) => { const ref: ExplorerRef = { kind: "file", id: file.id }; const isSelected = isExplorerSelected(ref); const traceNavigation = traceNavigationForFile(workspace, file); return <div role="treeitem" aria-selected={isSelected} className={`file-row-shell explorer-row ${isSelected ? "selected" : ""}`} key={file.id} style={{ paddingLeft: 25 + depth * 12 }} tabIndex={isSelected ? 0 : -1} draggable onDragStart={(event) => startExplorerDrag(event, ref)} onDragEnd={() => { setDraggedExplorer(null); setDraggedExplorerItems([]); }} onClick={(event) => { if (event.metaKey || event.ctrlKey) selectExplorerItem(ref, true); else openFileSystem(file.folderId, ref, true, "all", true, traceNavigation); }} onKeyDown={(event) => { explorerKeyDown(event, ref, file.name); if (event.key === "Enter") openFileSystem(file.folderId, ref, true, "all", true, traceNavigation); }}>
            {file.mime === "application/pdf" ? <FileText className="file-icon" size={14} /> : <ImageIcon className="file-icon" size={14} />}<span className="explorer-name">{explorerName(ref, file.name)}<small>{Math.max(1, Math.round(file.size / 1024))} KB · {file.mime.split("/")[1]?.toUpperCase() || "FILE"}</small></span>{explorerActions(ref, file.name, [
              { label: `Link from ${file.name}`, text: "Create link", icon: <Link2 size={14} />, run: () => setLinkDraft({ source: { kind: "file", id: file.id } }) },
              { label: `Rename ${file.name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, file.name) },
              { label: `Move ${file.name}`, text: "Move", icon: <FolderInput size={14} />, run: () => openExplorerMoveDialog(itemsToMove(ref)) },
              { label: `Delete ${file.name}`, text: "Delete", icon: <Trash2 size={14} />, run: () => deleteExplorerSelection(ref) },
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
      openFileSystem(ref.id);
      return;
    }
    if (ref.kind === "note") {
      navigateTo(ref.id);
      return;
    }
    const file = current.files.find((candidate) => candidate.id === ref.id);
    if (!file) return;
    selectExplorerItem(ref);
    if (file.mime === "application/pdf") {
      openPdfViewer(file.assetId, file.name, 1, file.id);
    } else if (file.noteId && file.pageId) {
      navigateTo(file.noteId, file.pageId, file.attachmentId ? {
        kind: file.mime === "application/pdf" ? "pdf" : "image", id: file.attachmentId,
        noteId: file.noteId, pageId: file.pageId,
      } : undefined, { fileId: file.id });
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
    .filter((folder) => fileSystemScope === "folders" || fileSystemScope === "all" && folder.parentId === fileSystemFolderId)
    .sort((a, b) => fileSystemScope === "folders"
      ? getFolderName(workspace, a.id).localeCompare(getFolderName(workspace, b.id))
      : a.order - b.order || a.name.localeCompare(b.name));
  const fileSystemNotes = fileSystemScope === "recent"
    ? [...workspace.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8)
    : fileSystemScope === "notes" && !fileSystemFolderId
      ? workspace.notes
      : fileSystemScope === "folders" || fileSystemScope === "trash" ? [] : workspace.notes.filter((note) => note.folderId === fileSystemFolderId);
  const fileSystemFiles = fileSystemScope === "recent"
    ? [...workspace.files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8)
    : fileSystemScope === "files" && !fileSystemFolderId
      ? workspace.files
      : fileSystemScope === "folders" || fileSystemScope === "trash" ? [] : workspace.files.filter((file) => file.folderId === fileSystemFolderId);
  const fileSystemQuery = fileSystemSearch.trim().toLowerCase();
  const fileSystemMatches = (name: string, detail = "") => !fileSystemQuery || `${name} ${detail}`.toLowerCase().includes(fileSystemQuery);
  const sortedFileSystemNotes = [...fileSystemNotes].filter((note) => fileSystemScope !== "files" && fileSystemMatches(note.title, note.mode === "canvas" ? "canvas" : "note notebook"))
    .sort((a, b) => fileSystemSort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : a.title.localeCompare(b.title));
  const sortedFileSystemFiles = [...fileSystemFiles].filter((file) => fileSystemScope !== "notes" && fileSystemMatches(file.name, file.mime))
    .sort((a, b) => fileSystemSort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : a.name.localeCompare(b.name));
  const visibleFileSystemFolders = fileSystemFolders.filter((folder) => fileSystemScope !== "notes" && fileSystemScope !== "files" && fileSystemScope !== "recent" && fileSystemMatches(folder.name, fileSystemScope === "folders" ? getFolderName(workspace, folder.id) : "folder"));
  const trashItemName = (item: WorkspaceDocument["trash"][number]) => {
    if (item.kind === "note") return (item.data as Note).title;
    if (item.kind === "page") return (item.data as Page).title;
    if (item.kind === "file") return (item.data as WorkspaceFile).name;
    if (item.kind === "folder") {
      const payload = item.data as FolderTrashPayload | { name?: string };
      if (!("folders" in payload) || !Array.isArray(payload.folders)) return (payload as { name?: string }).name ?? "Deleted folder";
      const folderIds = new Set(payload.folders.map((folder) => folder.id));
      return payload.folders.find((folder) => !folder.parentId || !folderIds.has(folder.parentId))?.name ?? "Deleted folder";
    }
    return "Deleted object";
  };
  const trashItemKind = (item: WorkspaceDocument["trash"][number]) => item.kind === "note" && (item.data as Note).mode === "canvas" ? "canvas" : item.kind;
  const visibleTrashItems = workspace.trash
    .filter((item) => fileSystemMatches(trashItemName(item), `${trashItemKind(item)} ${dateTimeFormatter.format(new Date(item.deletedAt))}`))
    .sort((a, b) => fileSystemSort === "updated"
      ? b.deletedAt.localeCompare(a.deletedAt)
      : trashItemName(a).localeCompare(trashItemName(b)));
  const fileSystemItemCount = fileSystemScope === "trash"
    ? visibleTrashItems.length
    : visibleFileSystemFolders.length + sortedFileSystemNotes.length + sortedFileSystemFiles.length;
  const fileSystemPath = fileSystemFolderId ? folderPath(workspace, fileSystemFolderId) : [];

  const fileIcon = (mime: string, size = 28) => mime === "application/pdf"
    ? <FileText size={size} />
    : mime.startsWith("image/") ? <ImageIcon size={size} /> : <FileStack size={size} />;

  const renderExplorerCardActions = (ref: ExplorerRef, name: string) => (
    <div className="explorer-card-actions">
      {ref.kind !== "folder" && <button aria-label={`Link from ${name}`} onClick={(event) => { event.stopPropagation(); setLinkDraft({ source: ref.kind === "note" ? { kind: "note", id: ref.id, noteId: ref.id } : ref }); }}><Link2 size={13} /></button>}
      {explorerActions(ref, name, [
        { label: `Rename ${name}`, text: "Rename", icon: <Type size={14} />, run: () => beginExplorerRename(ref, name) },
        { label: `Move ${name}`, text: "Move", icon: <FolderInput size={14} />, run: () => openExplorerMoveDialog(itemsToMove(ref)) },
        ...(ref.kind === "folder" && workspace.folders.find((folder) => folder.id === ref.id)?.systemRole ? [] : [{ label: ref.kind === "note" ? `Move ${name} to Trash` : `Delete ${name}`, text: ref.kind === "note" ? "Move to Trash" : "Delete", icon: <Trash2 size={14} />, run: () => deleteExplorerSelection(ref) }]),
      ])}
    </div>
  );

  const renderExplorerEntry = (ref: ExplorerRef, name: string, detail: string, icon: React.ReactNode, entryRole: "gridcell" | "listitem" = fileSystemView === "icons" ? "gridcell" : "listitem") => {
    const selectedEntry = isExplorerSelected(ref);
    return <article
      key={`${ref.kind}-${ref.id}`}
      data-testid={`explorer-${ref.kind}-${ref.id}`}
      role={entryRole}
      aria-label={name}
      className={`explorer-card ${selectedEntry ? "selected" : ""} ${draggedExplorerItems.some((item) => explorerRefKey(item) === explorerRefKey(ref)) ? "dragging" : ""}`}
      tabIndex={selectedEntry ? 0 : -1}
      draggable
      onDragStart={(event) => startExplorerDrag(event, ref)}
      onDragEnd={() => { setDraggedExplorer(null); setDraggedExplorerItems([]); }}
      onDragOver={(event) => { if (ref.kind === "folder") { event.preventDefault(); event.currentTarget.classList.add("drop-target"); } }}
      onDragLeave={(event) => event.currentTarget.classList.remove("drop-target")}
      onDrop={(event) => { if (ref.kind === "folder") { event.preventDefault(); event.currentTarget.classList.remove("drop-target"); dropExplorerItem(ref.id, event); } }}
      onClick={(event) => selectExplorerItem(ref, event.metaKey || event.ctrlKey)}
      onDoubleClick={() => openExplorerItem(ref)}
      onKeyDown={(event) => { explorerKeyDown(event, ref, name); if (event.key === "Enter") openExplorerItem(ref); }}
    >
      <div className="explorer-card-icon">{icon}</div>
      <div className="explorer-card-copy"><span className="explorer-card-name">{renamingExplorer?.kind === ref.kind && renamingExplorer.id === ref.id ? explorerName(ref, name) : name}</span><small>{detail}</small></div>
      {renderExplorerCardActions(ref, name)}
    </article>;
  };

  const renderTrashEntry = (item: WorkspaceDocument["trash"][number], entryRole: "gridcell" | "listitem" = fileSystemView === "icons" ? "gridcell" : "listitem") => (
    <article key={item.id} className="explorer-card trash-entry" role={entryRole}>
      <div className="explorer-card-icon"><Trash2 size={fileSystemView === "icons" ? 30 : 22} /></div>
      <div className="explorer-card-copy">
        <span className="explorer-card-name">{trashItemName(item)}</span>
        <small>{trashItemKind(item)} · Deleted {dateTimeFormatter.format(new Date(item.deletedAt))}</small>
      </div>
      <div className="explorer-card-actions">
        <button aria-label={`Restore ${trashItemName(item)}`} title="Restore" onClick={() => restoreItem(item.id)}><ArchiveRestore size={14} /></button>
        <button className="trash-delete-button" aria-label={`Delete ${trashItemName(item)} permanently`} title="Delete permanently" onClick={() => void permanentlyDelete(item.id)}><X size={14} /></button>
      </div>
    </article>
  );

  const renderFileSystem = () => (
    <section className="file-explorer-workspace ui-chrome" data-testid="file-system-surface" role="region" aria-label="File system">
      <div className="explorer-toolbar">
        <div className="explorer-toolbar-nav">
          <button className="explorer-history-button" aria-label="Back from file system" title="Back" disabled={historyIndex === 0} onClick={() => moveNavigationHistory(-1)}><ArrowLeft size={17} /><span>Back</span></button>
          <button className="explorer-history-button" aria-label="Forward in file system" title="Forward" disabled={historyIndex >= navHistory.length - 1} onClick={() => moveNavigationHistory(1)}><span>Forward</span><ArrowRight size={17} /></button>
        </div>
        <div className="explorer-title-block"><span className="eyebrow">Local workspace</span><h1>{fileSystemFolder?.name ?? (fileSystemScope === "trash" ? "Trash" : fileSystemScope === "recent" ? "Recent notes & canvases" : fileSystemScope === "folders" ? "All folders" : fileSystemScope === "notes" ? "All notes & canvases" : "All files")}</h1></div>
        <div className="explorer-toolbar-actions">
          <div className="explorer-view-toggle" role="group" aria-label="File system view">
            <button aria-label="Grid view" aria-pressed={fileSystemView === "icons"} className={fileSystemView === "icons" ? "active" : ""} onClick={() => setFileSystemView("icons")}><LayoutGrid size={16} /></button>
            <button aria-label="List view" aria-pressed={fileSystemView === "list"} className={fileSystemView === "list" ? "active" : ""} onClick={() => setFileSystemView("list")}><ListTree size={16} /></button>
          </div>
          <label className="explorer-sort"><span>Sort</span><select aria-label="Sort file system" value={fileSystemSort} onChange={(event) => setFileSystemSort(event.target.value as "name" | "updated")}><option value="name">Name</option><option value="updated">Recently updated</option></select></label>
          {fileSystemScope !== "trash" && <><button className="secondary-action" onClick={() => addFolder(fileSystemFolderId)}><FolderPlus size={15} />New folder</button><button className="secondary-action" onClick={() => explorerFileInput.current?.click()}><Upload size={15} />Import</button></>}
        </div>
      </div>
      <div className="explorer-pathbar">
        <nav aria-label="File path"><button onClick={() => openFileSystem(null, null)}>Workspace</button>{fileSystemScope === "trash" && <span><ChevronRight size={13} /><button className="current" onClick={() => openFileSystem(null, null, true, "trash")}>Trash</button></span>}{fileSystemPath.map((folder) => <span key={folder.id}><ChevronRight size={13} /><button className={folder.id === fileSystemFolderId ? "current" : ""} onClick={() => openFileSystem(folder.id)}>{folder.name}</button></span>)}</nav>
        <label className="explorer-search"><Search size={15} /><input aria-label="Search current folder" value={fileSystemSearch} onChange={(event) => setFileSystemSearch(event.target.value)} placeholder="Search this location" /></label>
      </div>
      <div className="explorer-body">
        <aside className="explorer-nav" aria-label="File locations">
          <span className="explorer-nav-heading">Favorites</span>
          <button onClick={() => openDashboard()}><LayoutDashboard size={15} />Dashboard</button>
          <button className={fileSystemScope === "recent" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "recent")}><Clock3 size={15} />Recent notes &amp; canvases</button>
          <button className={fileSystemScope === "folders" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "folders")}><Folder size={15} />All folders</button>
          <button className={fileSystemScope === "notes" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "notes")}><FileText size={15} />All notes &amp; canvases</button>
          <button className={fileSystemScope === "files" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "files")}><FileStack size={15} />All files</button>
          <span className="explorer-nav-heading">Folders</span>
          <div className="explorer-nav-folders">{workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).map((folder) => <button key={folder.id} className={fileSystemFolderId === folder.id && fileSystemScope === "all" ? "active" : ""} onClick={() => openFileSystem(folder.id)}><Folder size={15} />{folder.name}<small>{workspace.notes.filter((note) => note.folderId === folder.id).length + workspace.files.filter((file) => file.folderId === folder.id).length}</small></button>)}</div>
          <button className={fileSystemScope === "trash" ? "active" : ""} onClick={() => openFileSystem(null, null, true, "trash")}><Trash2 size={15} />Trash<small>{workspace.trash.length}</small></button>
          <span className="explorer-nav-heading">System</span>
          <button onClick={() => addNote({ mode: "notebook" })}><BookOpen size={15} />New notebook</button>
          <button onClick={() => addNote({ mode: "canvas", template: "dots" })}><LayoutGrid size={15} />New canvas</button>
        </aside>
        <div className="explorer-content">
          <div className="explorer-content-heading"><div><span className="eyebrow">{fileSystemSearch ? "Filtered results" : fileSystemScope === "trash" ? "Recently deleted" : "This location"}</span><h2>{fileSystemItemCount} item{fileSystemItemCount === 1 ? "" : "s"}</h2></div><span className="explorer-hint">{fileSystemScope === "trash" ? "Restore items or delete them permanently" : "Double-click to open · drag to move · F2 to rename"}</span>{fileSystemScope !== "trash" && selectedExplorerItems.length > 1 && <button className="secondary-action" aria-label={`Move ${selectedExplorerItems.length} selected items`} onClick={() => openExplorerMoveDialog(selectedExplorerItems)}><FolderInput size={15} />Move {selectedExplorerItems.length} selected</button>}</div>
          {fileSystemView === "icons" ? <div className="explorer-grid" data-testid="explorer-grid" role="grid" aria-label="Files and folders">
            {fileSystemScope === "trash" ? visibleTrashItems.map((item) => renderTrashEntry(item)) : <>{visibleFileSystemFolders.map((folder) => renderExplorerEntry({ kind: "folder", id: folder.id }, folder.name, fileSystemScope === "folders" ? `Folder · ${getFolderName(workspace, folder.id)}` : `${workspace.folders.filter((child) => child.parentId === folder.id).length + workspace.notes.filter((note) => note.folderId === folder.id).length + workspace.files.filter((file) => file.folderId === folder.id).length} items`, <FolderOpen size={30} />))}{sortedFileSystemNotes.map((note) => renderExplorerEntry({ kind: "note", id: note.id }, note.title, `${note.mode === "canvas" ? "Canvas" : "Notebook"} · ${shortDateFormatter.format(new Date(note.updatedAt))}`, <FileText size={30} />))}{sortedFileSystemFiles.map((file) => renderExplorerEntry({ kind: "file", id: file.id }, file.name, `${file.mime.split("/")[1]?.toUpperCase() || "FILE"} · ${Math.max(1, Math.round(file.size / 1024))} KB`, fileIcon(file.mime)))}</>}
            {!fileSystemItemCount && <div className="explorer-empty"><Trash2 size={30} /><strong>{fileSystemScope === "trash" ? "Trash is empty" : fileSystemScope === "folders" ? "No folders yet" : "This folder is empty"}</strong><span>{fileSystemScope === "trash" ? "Items you move to Trash will appear here." : fileSystemScope === "folders" ? "Create a folder to organize your workspace." : "Create a folder or import a file to get started."}</span></div>}
          </div> : <div className="explorer-list" data-testid="explorer-list" role="list" aria-label="Files and folders">
            <div className="explorer-list-header"><span>Name</span><span>Details</span><span aria-hidden="true" /></div>
            {fileSystemScope === "trash" ? visibleTrashItems.map((item) => renderTrashEntry(item)) : <>{visibleFileSystemFolders.map((folder) => renderExplorerEntry({ kind: "folder", id: folder.id }, folder.name, fileSystemScope === "folders" ? `Folder · ${getFolderName(workspace, folder.id)}` : "Folder", <Folder size={22} />))}{sortedFileSystemNotes.map((note) => renderExplorerEntry({ kind: "note", id: note.id }, note.title, `${note.mode === "canvas" ? "Canvas" : "Notebook"} · ${shortDateFormatter.format(new Date(note.updatedAt))}`, <FileText size={22} />))}{sortedFileSystemFiles.map((file) => renderExplorerEntry({ kind: "file", id: file.id }, file.name, `${file.mime.split("/")[1]?.toUpperCase() || "FILE"} · ${shortDateFormatter.format(new Date(file.updatedAt))}`, fileIcon(file.mime, 22)))}</>}
            {!fileSystemItemCount && <div className="explorer-empty"><Trash2 size={30} /><strong>{fileSystemScope === "trash" ? "Trash is empty" : fileSystemScope === "folders" ? "No folders yet" : "This folder is empty"}</strong><span>{fileSystemScope === "trash" ? "Items you move to Trash will appear here." : fileSystemScope === "folders" ? "Create a folder to organize your workspace." : "Create a folder or import a file to get started."}</span></div>}
          </div>}
        </div>
      </div>
      </section>
  );

  const renderObjectHandles = (ref: SelectedObject) => selected?.id === ref.id ? (
    <TransformHandles
      onResize={(event) => startTransform(event, ref, "resize")}
      onRotate={(event) => startTransform(event, ref, "rotate")}
      onGestureMove={handlePointerMove}
      onGestureEnd={endPointerGesture}
    />
  ) : null;

  const renderStaticPageObjects = (page: Page, note: Note = activeNote, renderPdfMaterial = false) => (
    <>
      <svg className="continuous-page-ink" viewBox="0 0 820 1060" aria-hidden="true">
        {page.strokes.map((stroke) => <polyline key={stroke.id} points={stroke.points.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke={stroke.color} strokeWidth={stroke.size} strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      {page.blocks.map((block) => <div
        key={block.id}
        className={`note-object note-block continuous-page-object kind-${block.kind} ${block.shapeType ? `primitive-shape primitive-shape-${block.shapeType}` : ""}`}
        data-text-box-state="passive"
        style={{ left: block.x, top: block.y, width: block.width, height: block.height, transform: `rotate(${block.rotation}deg)`, fontFamily: fontStack(block.fontFamily ?? note.font), fontSize: block.fontSize, lineHeight: block.lineHeight ?? note.lineHeight, color: block.color, textAlign: block.textAlign, paddingTop: block.padding?.top, paddingRight: block.padding?.right, paddingBottom: block.padding?.bottom, paddingLeft: block.padding?.left } as CSSProperties}
      >
        {block.shapeType ? <div className={`shape-primitive shape-primitive-${block.shapeType}`}><PrimitiveShapeSvg shapeType={block.shapeType} arrow={block.arrow} width={block.width} height={block.height} /></div> : <div className="rich-editor" dangerouslySetInnerHTML={{ __html: renderDurableTextLinks(block.html, block.id, workspace.links) }} />}
      </div>)}
      {page.attachments.map((attachment) => <div
        key={attachment.id}
        className="note-object attachment-card continuous-page-attachment"
        style={{ left: attachment.x, top: attachment.y, width: attachment.width, height: attachment.height, transform: `rotate(${attachment.rotation}deg)` }}
      >
        {attachment.mime.startsWith("image/") && assetUrls[attachment.assetId]
          // Object URLs point to local workspace blobs and cannot use the framework image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={assetUrls[attachment.assetId]} alt="" />
          : renderPdfMaterial && attachment.mime === "application/pdf" && assetUrls[attachment.assetId]
            ? <PdfPreview sourceUrl={assetUrls[attachment.assetId]} page={attachment.pageNumber ?? 1} label={attachment.name} onPageChange={() => undefined} />
          : <div className="continuous-page-file"><FileText size={44} /><span>{attachment.name}</span></div>}
      </div>)}
      {page.regions.map((region) => {
        const points = regionPoints(region);
        return <svg key={region.id} className="continuous-page-region" style={{ left: region.x, top: region.y, width: region.width, height: region.height }} viewBox={`0 0 ${region.width} ${region.height}`} aria-hidden="true"><polygon points={points.map((point) => `${point.x - region.x},${point.y - region.y}`).join(" ")} /></svg>;
      })}
    </>
  );

  const renderPageObjects = () => (
    <>
      <DrawingLayer strokes={activePage.strokes} links={workspace.links} highlightedId={highlightedId} deleteMode={tool === "delete"} onDelete={(id) => deleteObject({ kind: "stroke", id, noteId: activeNote.id, pageId: activePage.id })} onLinkActivate={activateLink} onLinkPressStart={beginLinkPress} onLinkPressEnd={endLinkPress} onLinkPreview={previewLink} />
      {activePage.blocks.map((block) => {
        const ref: SelectedObject = { kind: block.type, id: block.id, noteId: activeNote.id, pageId: activePage.id };
        const sourceLink = workspace.links.find((link) => link.source.id === block.id && !link.broken);
        const linkedPrimitive = !!sourceLink && !!block.shapeType;
        const renderedBlockHtml = renderDurableTextLinks(block.html, block.id, workspace.links);
        const baselineOffset = renderedFirstLineBaselineOffset({ fontFamily: block.fontFamily ?? activeNote.font, fontSize: block.fontSize ?? defaultBlockFontSize(block.kind), lineHeight: block.lineHeight ?? activeNote.lineHeight, paddingTop: block.padding?.top ?? 8 });
        const controlStyle = notebookControlStyle(block, activeNote.mode === "notebook");
        const textBoxState = focusedEditorId === block.id ? "editing" : selected?.id === block.id || selectedTextIds.includes(block.id) ? "selected" : "passive";
        const compactTextBox = block.type === "text" && !block.templateField && !block.padding && block.height <= 48;
        return (
          <div
            data-testid={`object-${block.id}`}
            data-text-box-state={textBoxState}
            className={`note-object note-block kind-${block.kind} ${block.shapeType ? `primitive-shape primitive-shape-${block.shapeType}` : ""} ${block.templateField ? "template-field-block" : ""} ${compactTextBox ? "compact-text-block" : ""} ${sourceLink ? "linked-object" : ""} ${selected?.id === block.id ? "selected" : ""} ${selectedTextIds.includes(block.id) ? "multi-selected" : ""} ${highlightedId === block.id ? "highlighted" : ""}`}
            {...(linkedPrimitive ? { role: "link", tabIndex: 0, "aria-label": `Open linked object: ${sourceLink.label}` } : {})}
            key={block.id}
            style={{ left: block.x, top: block.y, width: block.width, height: block.height, minHeight: block.templateField ? block.height : undefined, transform: `rotate(${block.rotation}deg)`, fontFamily: fontStack(block.fontFamily ?? activeNote.font), fontSize: block.fontSize, lineHeight: block.lineHeight ?? activeNote.lineHeight, color: block.color, textAlign: block.textAlign, "--field-padding-top": `${block.padding?.top ?? (compactTextBox ? 4 : 8)}px`, "--field-padding-right": `${block.padding?.right ?? (compactTextBox ? 6 : 10)}px`, "--field-padding-bottom": `${block.padding?.bottom ?? (compactTextBox ? 4 : 8)}px`, "--field-padding-left": `${block.padding?.left ?? (compactTextBox ? 6 : 10)}px`, "--field-overflow": block.overflow ?? "grow", "--field-vertical-align": block.verticalAlign === "middle" ? "center" : block.verticalAlign === "bottom" ? "flex-end" : "flex-start", ...controlStyle } as CSSProperties}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => {
              if (["lasso", "draw", "text", "shape"].includes(tool)) return;
              event.stopPropagation();
              const target = event.target as HTMLElement;
              // A fresh caret/selection gesture supersedes any range preserved
              // across earlier controlled rich-text publications. A completed
              // drag selection will repopulate the offsets on selectionchange.
              if (target.closest(".rich-editor")) {
                lastNonEmptyTextOffsetsRef.current = null;
                lastAppliedInlineFontSizeRef.current = null;
              }
              if (block.shapeType && selected?.id === block.id && !target.closest(".arrow-point-handle, .link-cue")) { startTransform(event, ref, "move"); return; }
              if (isTextBlockFrameHit(event)) { startTransform(event, ref, "move"); return; }
              selectTextBlock(ref, event.metaKey || event.ctrlKey);
              if (sourceLink && !target.closest(".block-drag-handle, .resize-handle, .rotate-handle")) beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }, sourceLink);
            }}
            onPointerUp={(event) => { endPointerGesture(event); if (sourceLink) endLinkPress(); }}
            onPointerCancel={(event) => { endPointerGesture(event); if (sourceLink) endLinkPress(); }}
            onLostPointerCapture={endPointerGesture}
            onClick={(event) => { if (sourceLink && !(event.target as HTMLElement).closest(".block-drag-handle, .resize-handle, .rotate-handle, .arrow-point-handle, .shape-arrow-hit-layer")) { event.stopPropagation(); activateLink(sourceLink.target, sourceLink); } }}
            onKeyDown={(event) => {
              if (!linkedPrimitive || event.target !== event.currentTarget) return;
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              if (event.shiftKey) previewLink(sourceLink.target, sourceLink);
              else activateLink(sourceLink.target, sourceLink);
            }}
          >
            {block.shapeType ? <PrimitiveShape
              block={block}
              selected={selected?.id === block.id}
              onArrowHandlePointerDown={(event, handle) => startArrowHandle(event, ref, handle)}
              onArrowHandlePointerMove={updateArrowHandleFromPointer}
              onArrowHandlePointerEnd={endPointerGesture}
              onArrowHandleKeyDown={(event, handle) => nudgeArrowHandle(event, ref, handle)}
              onArrowStrokePointerDown={(event) => startArrowStrokePull(event, ref)}
            /> : <>
              <i className="first-line-baseline-marker" aria-hidden="true" data-first-line-baseline={block.y + baselineOffset} style={{ top: baselineOffset }} />
              {textBoxState !== "passive" && <div className="text-block-frame" aria-hidden="true">
                <span className="text-block-frame-edge top" onPointerDown={(event) => startTransform(event, ref, "move")} />
                <span className="text-block-frame-edge right" onPointerDown={(event) => startTransform(event, ref, "move")} />
                <span className="text-block-frame-edge bottom" onPointerDown={(event) => startTransform(event, ref, "move")} />
                <span className="text-block-frame-edge left" onPointerDown={(event) => startTransform(event, ref, "move")} />
              </div>}
              <button className="block-drag-handle" aria-label="Move text block" onPointerDown={(event) => startTransform(event, ref, "move")}><GripVertical size={14} /></button>
              <RichTextBlock
                id={block.id}
                html={renderedBlockHtml}
                layoutKey={JSON.stringify([block.fontFamily ?? activeNote.font, block.fontSize, block.lineHeight ?? activeNote.lineHeight, block.padding])}
                label={`${block.kind} text block`}
                className="rich-editor"
                placeholder={block.placeholder}
                multiline={block.multiline}
                onChange={(html) => {
                  // A collapsed-caret format command can finish the focus
                  // interaction without changing authored HTML. Start a fresh
                  // boundary when the first subsequent keystroke publishes so
                  // prospective formatting remains undoable with the text.
                  if (!interactionStart.current) beginInteraction();
                  const selection = window.getSelection();
                  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
                  if (range?.collapsed && activeEditorRef.current && rangeIsInsideEditor(range, activeEditorRef.current)) {
                    lastNonEmptyTextOffsetsRef.current = null;
                  }
                  updatePage((page) => ({ ...page, blocks: page.blocks.map((item) => item.id === block.id ? { ...item, html } : item) }), false);
                }}
                onFocus={(element) => {
                  const changedEditor = activeEditorRef.current !== element;
                  if (changedEditor) {
                    formattingRangeRef.current = null;
                    lastNonEmptyTextRangeRef.current = null;
                    lastNonEmptyTextOffsetsRef.current = null;
                    lastAppliedInlineFontSizeRef.current = null;
                    setFormatState(emptyFormatState());
                  }
                  activeEditorRef.current = element;
                  setActiveEditorId(block.id);
                  setFocusedEditorId(block.id);
                  const selection = window.getSelection();
                  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
                  if (range && rangeIsInsideEditor(range, element)) {
                    formattingRangeRef.current = { editorId: block.id, range: range.cloneRange() };
                    if (!range.collapsed) {
                      lastNonEmptyTextRangeRef.current = { editorId: block.id, range: range.cloneRange() };
                      const offsets = selectionTextOffsets(range, element);
                      if (offsets) lastNonEmptyTextOffsetsRef.current = { editorId: block.id, ...offsets };
                    }
                    setFormatState(currentFormatState(element));
                  }
                  setSelected(ref);
                  beginInteraction();
                }}
                onBlur={() => { setFocusedEditorId((current) => current === block.id ? null : current); finishInteraction(); }}
                onLinkActivate={activateInlineLink}
                onLinkPressStart={(target, position) => { const ref = resolveInlineLink(target); if (ref) beginLinkPress(ref, position, authoredLinkForInlineTarget(target, ref)); }}
                onLinkPressEnd={endLinkPress}
                onLinkPreview={(target) => { const ref = resolveInlineLink(target); if (ref) previewLink(ref, authoredLinkForInlineTarget(target, ref)); }}
                selectionRestore={editorSelectionRestore?.id === block.id ? editorSelectionRestore : undefined}
                onSelectionRestored={() => setEditorSelectionRestore((current) => current?.id === block.id ? null : current)}
                wrapExclusions={activePage.wrapTextAroundImages ? rectangularTextWrapExclusions(activePage, block) : []}
                availableHeight={block.height}
                overflow={block.overflow ?? "grow"}
                onHeightRequest={block.templateField || block.overflow === "clip" || block.overflow === "shrink" ? undefined : (height) => updatePage((page) => {
                  const currentBlock = page.blocks.find((item) => item.id === block.id);
                  if (!currentBlock || height <= currentBlock.height + 1) return page;
                  return { ...page, blocks: page.blocks.map((item) => item.id === block.id ? { ...item, height } : item) };
                }, false, false)}
              />
            </>}
            {sourceLink && !block.shapeType && <button className="link-cue" aria-label={`Open linked object: ${sourceLink.label}`} title={`Linked to ${sourceLink.label}`} onPointerDown={(event) => { event.stopPropagation(); beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }, sourceLink); }} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onClick={(event) => { event.stopPropagation(); activateLink(sourceLink.target, sourceLink); }} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(sourceLink.target, sourceLink); } }}><Link2 size={11} /></button>}
            {renderObjectHandles(ref)}
          </div>
        );
      })}
      {activePage.attachments.map((attachment) => {
        const kind: "pdf" | "image" = attachment.mime === "application/pdf" ? "pdf" : "image";
        const ref: SelectedObject = { kind, id: attachment.id, noteId: activeNote.id, pageId: activePage.id };
        const sourceLink = workspace.links.find((link) => link.source.id === attachment.id && !link.broken);
        const url = assetUrls[attachment.assetId];
        const controlStyle = notebookControlStyle(attachment, activeNote.mode === "notebook");
        return (
          <div
            className={`note-object attachment-card ${sourceLink ? "linked-object" : ""} ${selected?.id === attachment.id ? "selected" : ""} ${highlightedId === attachment.id ? "highlighted" : ""}`}
            key={attachment.id}
            style={{ left: attachment.x, top: attachment.y, width: attachment.width, height: attachment.height, transform: `rotate(${attachment.rotation}deg)`, ...controlStyle } as CSSProperties}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => { if (["lasso", "draw", "text", "shape"].includes(tool)) return; event.stopPropagation(); setSelected(ref); if (sourceLink && !(event.target as HTMLElement).closest(".attachment-drag, .resize-handle, .rotate-handle, .pdf-pager")) beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }, sourceLink); }}
            onPointerUp={(event) => { endPointerGesture(event); if (sourceLink) endLinkPress(); }}
            onPointerCancel={(event) => { endPointerGesture(event); if (sourceLink) endLinkPress(); }}
            onLostPointerCapture={endPointerGesture}
            onClick={(event) => { if (sourceLink && !(event.target as HTMLElement).closest(".attachment-drag, .resize-handle, .rotate-handle, .pdf-pager")) { event.stopPropagation(); activateLink(sourceLink.target, sourceLink); } }}
          >
            <button className="attachment-drag" aria-label={`Move ${attachment.name}`} onPointerDown={(event) => startTransform(event, ref, "move")}><GripVertical size={13} />{attachment.name}</button>
            {kind === "pdf" && url ? (
              <PdfPreview
                sourceUrl={url}
                page={attachment.pageNumber ?? 1}
                label={attachment.name}
                onPageChange={(pageNumber) => updatePage((page) => ({ ...page, attachments: page.attachments.map((item) => item.id === attachment.id ? { ...item, pageNumber } : item) }))}
                onPageCount={(pageCount) => { if (pageCount !== attachment.pageCount) updatePage((page) => ({ ...page, attachments: page.attachments.map((item) => item.id === attachment.id ? { ...item, pageCount } : item) }), false, false); }}
              />
            ) : url ? (
              // Object URLs point to user-selected local blobs and cannot use the framework image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={attachment.name} />
            ) : <div className="asset-loading">Loading material…</div>}
            {sourceLink && <button className="link-cue" aria-label={`Open linked object: ${sourceLink.label}`} title={`Linked to ${sourceLink.label}`} onPointerDown={(event) => { event.stopPropagation(); beginLinkPress(sourceLink.target, { x: event.clientX, y: event.clientY }, sourceLink); }} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onClick={(event) => { event.stopPropagation(); activateLink(sourceLink.target, sourceLink); }} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(sourceLink.target, sourceLink); } }}><Link2 size={11} /></button>}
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
        const controlStyle = notebookControlStyle(region, activeNote.mode === "notebook");
        return (
          <div
            className={`note-object linked-region ${selected?.id === region.id ? "selected" : ""} ${link?.broken ? "broken" : ""}`}
            key={region.id}
            style={{ left: region.x, top: region.y, width: region.width, height: region.height, transform: `rotate(${region.rotation}deg)`, ...controlStyle } as CSSProperties}
            onPointerDownCapture={(event) => { if (tool === "delete") { event.preventDefault(); event.stopPropagation(); deleteObject(ref); } }}
            onPointerDown={(event) => { if (!["lasso", "draw", "text", "shape"].includes(tool)) event.stopPropagation(); }}
          >
            <svg className="linked-region-outline" viewBox={`0 0 ${region.width} ${region.height}`} preserveAspectRatio="none" aria-hidden="true"><polygon points={svgPoints} /></svg>
            <button
              className="region-link-target"
              style={{ clipPath: `polygon(${polygon})` }}
              onPointerDown={(event) => { if (link && !link.broken) beginLinkPress(link.target, { x: event.clientX, y: event.clientY }, link); }}
              onPointerUp={endLinkPress}
              onPointerCancel={endLinkPress}
              onClick={(event) => { event.stopPropagation(); if (link && !link.broken) activateLink(link.target, link); else setSelected(ref); }}
              onKeyDown={(event) => { if (link && !link.broken && event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.target, link); } }}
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
        const endpoint = lassoPoints.at(-1)!;
        const trail = lassoPoints.slice(Math.max(1, lassoPoints.length - 8), -1).slice(-5);
        return <svg
          className="lasso-preview"
          data-testid="lasso-preview"
          aria-hidden="true"
          viewBox={`0 0 ${bounds.width} ${bounds.height}`}
          preserveAspectRatio="none"
          style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}
        >
          <polygon className="lasso-ink-fill" points={points} />
          <polyline className="lasso-ink-glow" points={points} />
          <polyline className="lasso-ink-stroke" points={points} />
          {trail.map((point, index) => {
            const strength = (index + 1) / trail.length;
            return <circle
              className="lasso-ink-particle"
              key={`${point.x}-${point.y}-${index}`}
              cx={point.x - bounds.x}
              cy={point.y - bounds.y}
              r={1.4 + strength * 1.5}
              style={{ opacity: .14 + strength * .42, animationDelay: `${index * -90}ms` }}
            />;
          })}
          <circle className="lasso-ink-endpoint-halo" cx={endpoint.x - bounds.x} cy={endpoint.y - bounds.y} r="13" />
          <circle className="lasso-ink-endpoint" cx={endpoint.x - bounds.x} cy={endpoint.y - bounds.y} r="7" />
        </svg>;
      })()}
      {activeSnapGuides.map((guide) => <i key={guide.id} className={`precision-guide axis-${guide.axis}`} aria-hidden="true" style={guide.axis === "x" ? { left: guide.position } : { top: guide.position }} />)}
      {textCreationGesture && (() => {
        const preview = textCreationGesture.preview ?? { x: Math.min(textCreationGesture.start.x, textCreationGesture.current.x), y: Math.min(textCreationGesture.start.y, textCreationGesture.current.y), width: Math.abs(textCreationGesture.current.x - textCreationGesture.start.x), height: Math.abs(textCreationGesture.current.y - textCreationGesture.start.y) };
        return <><div className="text-creation-preview" style={{ left: preview.x, top: preview.y, width: preview.width, height: preview.height }} /><span className="precision-measurement" style={{ left: preview.x, top: preview.y }}>{Math.round(preview.width)} × {Math.round(preview.height)}</span></>;
      })()}
      {precisionMeasurement && !textCreationGesture && <span className="precision-measurement" style={{ left: precisionMeasurement.x, top: precisionMeasurement.y }}>{Math.round(precisionMeasurement.width)} × {Math.round(precisionMeasurement.height)}</span>}
      {selectionMarquee && (() => {
        const x = Math.min(selectionMarquee.start.x, selectionMarquee.current.x);
        const y = Math.min(selectionMarquee.start.y, selectionMarquee.current.y);
        return <div className="selection-marquee" style={{ left: x, top: y, width: Math.abs(selectionMarquee.current.x - selectionMarquee.start.x), height: Math.abs(selectionMarquee.current.y - selectionMarquee.start.y) }} />;
      })()}
    </>
  );

  const updateCanvasZoom = useCallback((nextZoom: number, center?: { x: number; y: number }) => {
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    updateNote(activeNote.id, (note) => {
      const point = rect
        ? center
          ? { x: center.x - rect.left, y: center.y - rect.top }
          : { x: rect.width / 2, y: rect.height / 2 }
        : undefined;
      const canvas = zoomCanvasAtPoint(note.canvas, nextZoom, point);
      canvasViewportRef.current = { noteId: note.id, viewport: canvas };
      return { ...note, canvas };
    });
  }, [activeNote.id, updateNote]);

  const handleCanvasWheel = useCallback((event: WheelEvent) => {
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    const latest = canvasViewportRef.current;
    if (!rect || !latest || latest.noteId !== activeNote.id || (!event.deltaX && !event.deltaY)) return;
    const intent = canvasWheelIntent(event);
    if (intent === "pan") {
      const canvas = {
        ...latest.viewport,
        panX: latest.viewport.panX - event.deltaX,
        panY: latest.viewport.panY - event.deltaY,
      };
      event.preventDefault();
      canvasViewportRef.current = { noteId: activeNote.id, viewport: canvas };
      updateNote(activeNote.id, (note) => ({ ...note, canvas }));
      return;
    }
    const canvas = zoomCanvasWithWheel(
      latest.viewport,
      event.deltaY,
      { x: event.clientX - rect.left, y: event.clientY - rect.top },
      event.deltaMode,
      rect.height,
    );
    // A recognized canvas zoom remains contained at its limit; otherwise a
    // Safari pinch can spill into browser/page zoom when the clamp is reached.
    event.preventDefault();
    if (canvas.zoom === latest.viewport.zoom) return;
    canvasViewportRef.current = { noteId: activeNote.id, viewport: canvas };
    updateNote(activeNote.id, (note) => ({ ...note, canvas }));
  }, [activeNote.id, updateNote]);

  useEffect(() => {
    const canvas = canvasAreaRef.current;
    if (!canvas || activeNote.mode !== "canvas") return;
    canvas.addEventListener("wheel", handleCanvasWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleCanvasWheel);
  }, [activeNote.mode, handleCanvasWheel]);

  const updateNotebookZoom = useCallback((nextZoom: number, center?: { x: number; y: number }) => {
    const scroll = notebookScrollRef.current;
    const wrap = notebookWrapRef.current;
    const zoom = Math.max(40, Math.min(200, nextZoom));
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
      const delta = {
        left: after.left + pageX * (zoom / 100) - center.x,
        top: after.top + pageY * (zoom / 100) - center.y,
      };
      if (typeof scroll.scrollBy === "function") scroll.scrollBy(delta);
      else { scroll.scrollLeft += delta.left; scroll.scrollTop += delta.top; }
    });
  }, [notebookZoom]);

  const zoomPercent = activeNote.mode === "canvas" ? Math.round(activeNote.canvas.zoom * 100) : Math.round(notebookZoom);
  const zoomMin = activeNote.mode === "canvas" ? 20 : 40;
  const zoomMax = activeNote.mode === "canvas" ? 250 : 200;
  const zoomFocalPoint = useCallback(() => {
    const viewport = activeNote.mode === "canvas" ? canvasAreaRef.current : notebookScrollRef.current;
    const rect = viewport?.getBoundingClientRect();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : undefined;
  }, [activeNote.mode]);
  const updateZoomPercent = useCallback((nextPercent: number) => {
    const center = zoomFocalPoint();
    if (activeNote.mode === "canvas") updateCanvasZoom(nextPercent / 100, center);
    else updateNotebookZoom(nextPercent, center);
  }, [activeNote.mode, updateCanvasZoom, updateNotebookZoom, zoomFocalPoint]);

  const fitNotebookPage = useCallback(() => {
    const scroll = notebookScrollRef.current;
    if (!scroll) return;
    const viewport = scroll.getBoundingClientRect();
    const styles = window.getComputedStyle(scroll);
    const numberOr = (value: string, fallback: number) => {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const scrollPadding = {
      top: numberOr(styles.paddingTop, 105),
      right: numberOr(styles.paddingRight, 28),
      bottom: numberOr(styles.paddingBottom, 178),
      left: numberOr(styles.paddingLeft, 28),
    };
    // The notebook's large top/bottom gutters make ordinary scrolling feel
    // comfortable, but reserving all of them during Fit Page shrinks the page
    // unnecessarily. Keep a balanced fit-only frame while leaving the authored
    // scroll layout untouched.
    const fitPadding = {
      top: Math.min(scrollPadding.top, 64),
      right: Math.min(scrollPadding.right, 24),
      bottom: Math.min(scrollPadding.bottom, 48),
      left: Math.min(scrollPadding.left, 24),
    };
    const occlusion = { top: 0, right: 0, bottom: 0, left: 0 };
    const addOcclusion = (element: HTMLElement | null, active: boolean) => {
      if (!active || !element) return;
      const overlay = element.getBoundingClientRect();
      const verticalOverlap = overlay.bottom > viewport.top && overlay.top < viewport.bottom;
      const horizontalOverlap = overlay.right > viewport.left && overlay.left < viewport.right;
      if (verticalOverlap && overlay.left <= viewport.left) occlusion.left = Math.max(occlusion.left, Math.min(viewport.right, overlay.right) - viewport.left);
      if (verticalOverlap && overlay.right >= viewport.right) occlusion.right = Math.max(occlusion.right, viewport.right - Math.max(viewport.left, overlay.left));
      if (horizontalOverlap && overlay.top <= viewport.top) occlusion.top = Math.max(occlusion.top, Math.min(viewport.bottom, overlay.bottom) - viewport.top);
      if (horizontalOverlap && overlay.bottom >= viewport.bottom) occlusion.bottom = Math.max(occlusion.bottom, viewport.bottom - Math.max(viewport.top, overlay.top));
    };
    addOcclusion(sidebarRef.current, sidebarShown);
    addOcclusion(inspectorRef.current, rightOpen);
    addOcclusion(filmstripRef.current, filmstripNear);
    const zoom = notebookFitZoomPercent({
      width: scroll.clientWidth || viewport.width,
      height: scroll.clientHeight || viewport.height,
      padding: fitPadding,
      occlusion,
      breathingRoom: 12,
    });
    setNotebookZoom(zoom);
    window.requestAnimationFrame(() => {
      const current = notebookScrollRef.current;
      if (!current) return;
      if (activeNote.continuousPageScroll) {
        const page = [...current.querySelectorAll<HTMLElement>("[data-continuous-page-id]")].find((candidate) => candidate.dataset.continuousPageId === activePage.id);
        page?.scrollIntoView?.({ block: "center", inline: "nearest" });
        return;
      }
      if (typeof current.scrollTo === "function") current.scrollTo(0, 0);
      else { current.scrollLeft = 0; current.scrollTop = 0; }
    });
  }, [activeNote.continuousPageScroll, activePage.id, filmstripNear, rightOpen, sidebarShown]);

  useEffect(() => {
    continuousPageOverscrollRef.current = 0;
    continuousPageOverscrollLastWheelRef.current = 0;
    continuousPageOverscrollEligibleRef.current = false;
    continuousPageOverscrollPreviousDeltaRef.current = 0;
    continuousPageOverscrollRisingDeltaCountRef.current = 0;
    continuousPageOverscrollSawDecayAtEndRef.current = false;
    continuousPageOverscrollLockedRef.current = false;
    if (continuousPageOverscrollTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollTimerRef.current);
    if (continuousPageOverscrollArmTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollArmTimerRef.current);
    continuousPageOverscrollTimerRef.current = null;
    continuousPageOverscrollArmTimerRef.current = null;
  }, [activeNote.continuousPageScroll, activeNote.id]);

  const handleNotebookWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * .01);
      updateNotebookZoom(notebookZoom * factor, { x: event.clientX, y: event.clientY });
      return;
    }

    const scroll = notebookScrollRef.current;
    if (!activeNote.continuousPageScroll || !scroll) return;
    setContinuousPagePullNoteId(activeNote.id);
    const deltaY = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * scroll.clientHeight : event.deltaY;
    const now = performance.now();
    const previousWheelAt = continuousPageOverscrollLastWheelRef.current;
    const wheelGap = now - continuousPageOverscrollLastWheelRef.current;
    continuousPageOverscrollLastWheelRef.current = now;
    const distanceFromEnd = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight;
    const newGesture = previousWheelAt === 0 || wheelGap > CONTINUOUS_PAGE_OVERSCROLL_GESTURE_PAUSE;

    if (deltaY <= 0) {
      continuousPageOverscrollRef.current = 0;
      continuousPageOverscrollEligibleRef.current = false;
      continuousPageOverscrollPreviousDeltaRef.current = 0;
      continuousPageOverscrollRisingDeltaCountRef.current = 0;
      continuousPageOverscrollSawDecayAtEndRef.current = false;
      continuousPageOverscrollLockedRef.current = false;
      if (continuousPageOverscrollArmTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollArmTimerRef.current);
      continuousPageOverscrollArmTimerRef.current = null;
      setContinuousPagePullProgress(0);
      setContinuousPageCreated(false);
      return;
    }

    if (newGesture) {
      continuousPageOverscrollRef.current = 0;
      continuousPageOverscrollEligibleRef.current = distanceFromEnd <= 2;
      continuousPageOverscrollRisingDeltaCountRef.current = 0;
      continuousPageOverscrollSawDecayAtEndRef.current = false;
    }

    // A flick that begins above the end remains ineligible even when its
    // inertial tail carries the viewport to the bottom. Adding a page always
    // requires a separate downward gesture that starts at the true end.
    if (!continuousPageOverscrollEligibleRef.current) {
      setContinuousPagePullProgress(0);
      const previousDelta = continuousPageOverscrollPreviousDeltaRef.current;
      if (distanceFromEnd <= 2 && previousDelta > 0 && deltaY <= previousDelta * .9) continuousPageOverscrollSawDecayAtEndRef.current = true;
      const deltaIsRising = previousDelta > 0 && deltaY >= previousDelta * 1.35 && deltaY - previousDelta >= 2;
      continuousPageOverscrollRisingDeltaCountRef.current = deltaIsRising ? continuousPageOverscrollRisingDeltaCountRef.current + 1 : 0;
      continuousPageOverscrollPreviousDeltaRef.current = deltaY;
      if (continuousPageOverscrollArmTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollArmTimerRef.current);
      continuousPageOverscrollArmTimerRef.current = null;
      const strongRestart = continuousPageOverscrollSawDecayAtEndRef.current && deltaY >= 32 && deltaY >= previousDelta * 2.2;
      const renewedGesture = distanceFromEnd <= 2 && continuousPageOverscrollSawDecayAtEndRef.current && (strongRestart || (continuousPageOverscrollRisingDeltaCountRef.current >= 2 && deltaY >= 10));
      if (renewedGesture) {
        continuousPageOverscrollEligibleRef.current = true;
        continuousPageOverscrollRef.current = 0;
      }
      if (distanceFromEnd <= 2) {
        if (!renewedGesture) {
          continuousPageOverscrollArmTimerRef.current = window.setTimeout(() => {
            continuousPageOverscrollEligibleRef.current = true;
            continuousPageOverscrollRef.current = 0;
            continuousPageOverscrollArmTimerRef.current = null;
          }, CONTINUOUS_PAGE_OVERSCROLL_ARM_DELAY);
        }
      }
      if (!renewedGesture) return;
    }

    continuousPageOverscrollPreviousDeltaRef.current = deltaY;

    if (continuousPageOverscrollLockedRef.current) {
      if (wheelGap <= CONTINUOUS_PAGE_OVERSCROLL_UNLOCK_DELAY) return;
      continuousPageOverscrollLockedRef.current = false;
      continuousPageOverscrollRef.current = 0;
      setContinuousPageCreated(false);
    } else if (wheelGap > CONTINUOUS_PAGE_OVERSCROLL_WINDOW) {
      continuousPageOverscrollRef.current = 0;
    }

    if (distanceFromEnd > 2) {
      continuousPageOverscrollRef.current = 0;
      setContinuousPagePullProgress(0);
      return;
    }

    continuousPageOverscrollRef.current += Math.min(deltaY, 140);
    const progress = Math.min(1, continuousPageOverscrollRef.current / CONTINUOUS_PAGE_OVERSCROLL_THRESHOLD);
    setContinuousPagePullProgress(progress);
    if (continuousPageOverscrollTimerRef.current !== null) window.clearTimeout(continuousPageOverscrollTimerRef.current);

    if (progress < 1) {
      continuousPageOverscrollTimerRef.current = window.setTimeout(() => {
        continuousPageOverscrollRef.current = 0;
        setContinuousPagePullProgress(0);
      }, CONTINUOUS_PAGE_OVERSCROLL_WINDOW);
      return;
    }

    continuousPageOverscrollLockedRef.current = true;
    continuousPageOverscrollRisingDeltaCountRef.current = 0;
    continuousPageOverscrollSawDecayAtEndRef.current = false;
    setContinuousPageCreated(true);
    const lastPage = activeNote.pages.at(-1);
    // Match the page-preview copy action: the generated sheet keeps the final
    // page's complete formatting surface while starting with cleared content.
    const pageId = lastPage ? duplicatePage(lastPage.id) : appendPage(activePage.template);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const page = [...(notebookScrollRef.current?.querySelectorAll<HTMLElement>("[data-continuous-page-id]") ?? [])].find((candidate) => candidate.dataset.continuousPageId === pageId);
      page?.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
    }));
    continuousPageOverscrollTimerRef.current = window.setTimeout(() => {
      continuousPageOverscrollRef.current = 0;
      continuousPageOverscrollEligibleRef.current = false;
      continuousPageOverscrollPreviousDeltaRef.current = 0;
      continuousPageOverscrollRisingDeltaCountRef.current = 0;
      continuousPageOverscrollSawDecayAtEndRef.current = false;
      continuousPageOverscrollLockedRef.current = false;
      setContinuousPagePullProgress(0);
      // Keep the success copy mounted through the opacity transition so the
      // underlying pull instruction cannot flash during the final fade.
      continuousPageOverscrollTimerRef.current = window.setTimeout(() => {
        setContinuousPageCreated(false);
        continuousPageOverscrollTimerRef.current = null;
      }, 220);
    }, 900);
  };

  const handleNotebookScroll = () => {
    if (!activeNote.continuousPageScroll || interactionStart.current || continuousPageOverscrollLockedRef.current) return;
    const scroll = notebookScrollRef.current;
    if (!scroll) return;
    const viewport = scroll.getBoundingClientRect();
    const viewportCenter = viewport.top + viewport.height / 2;
    const pages = [...scroll.querySelectorAll<HTMLElement>("[data-continuous-page-id]")];
    const closest = pages.reduce<{ id: string; distance: number } | null>((best, page) => {
      const rect = page.getBoundingClientRect();
      const distance = Math.abs(rect.top + rect.height / 2 - viewportCenter);
      const id = page.dataset.continuousPageId;
      return id && (!best || distance < best.distance) ? { id, distance } : best;
    }, null);
    if (!closest || closest.id === activePage.id) return;
    setActivePageId(closest.id);
    setSelected(undefined);
    setSelectedTextIds([]);
  };

  const openNotebookPage = useCallback((pageId: string) => {
    navigateTo(activeNote.id, pageId);
    if (!activeNote.continuousPageScroll) return;
    window.requestAnimationFrame(() => {
      const page = [...(notebookScrollRef.current?.querySelectorAll<HTMLElement>("[data-continuous-page-id]") ?? [])].find((candidate) => candidate.dataset.continuousPageId === pageId);
      page?.scrollIntoView?.({ block: "center", inline: "nearest" });
    });
  }, [activeNote.continuousPageScroll, activeNote.id, navigateTo]);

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
    const viewportOperation = ++linkPeekViewportOperationRef.current;
    setLinkPeekViewport({ zoom });
    window.requestAnimationFrame(() => {
      if (viewportOperation !== linkPeekViewportOperationRef.current) return;
      const current = linkPeekMediaRef.current;
      if (!current) return;
      current.scrollLeft = contentX * zoom - pointerX;
      current.scrollTop = contentY * zoom - pointerY;
    });
  };

  const resetLinkPeekViewport = () => {
    linkPeekViewportOperationRef.current += 1;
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

  const fitCanvasContent = useCallback(() => {
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    const bounds = canvasContentBounds(activePage);
    if (!bounds || !rect) return;
    const viewport = fitCanvasViewport(bounds, { width: rect.width, height: rect.height });
    updateNote(activeNote.id, (note) => ({ ...note, canvas: { ...note.canvas, ...viewport } }));
  }, [activeNote.id, activePage, updateNote]);

  useEffect(() => {
    const handleZoomShortcut = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey) return false;
      const key = event.key;
      const lowerKey = key.toLowerCase();
      const minus = key === "-" || key === "−" || event.code === "Minus" || event.code === "NumpadSubtract";
      const plus = key === "+" || key === "=" || event.code === "Equal" || event.code === "NumpadAdd";
      const actualSize = key === "0" || event.code === "Digit0" || event.code === "Numpad0";
      const fit = lowerKey === "e" || event.code === "KeyE";
      if (!minus && !plus && !actualSize && !fit) return false;
      event.preventDefault();
      if (minus) updateZoomPercent(zoomPercent - 10);
      else if (plus) updateZoomPercent(zoomPercent + 10);
      else if (actualSize) updateZoomPercent(100);
      else if (activeNote.mode === "canvas") fitCanvasContent();
      else fitNotebookPage();
      return true;
    };
    zoomShortcutRef.current = handleZoomShortcut;
    return () => {
      if (zoomShortcutRef.current === handleZoomShortcut) zoomShortcutRef.current = () => false;
    };
  }, [activeNote.mode, fitCanvasContent, fitNotebookPage, updateZoomPercent, zoomPercent]);

  const importedMaterialFolderId = getDefaultFolderId(workspace, "imported-material");
  const newNotesFolderId = getDefaultFolderId(workspace, "new-notes");
  const importedFiles = [...workspace.files].filter((file) => file.folderId === importedMaterialFolderId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const notebookTemplates = newestNotebookTemplates(workspace);
  const recentNotes = [...workspace.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const activeDashboardNote = mostActiveNote(workspace, activeNote.id);
  const activeDashboardActivity = activeDashboardNote ? noteActivity(activeDashboardNote) : undefined;
  const activeDashboardSummary = activeDashboardActivity ? [
    activeDashboardActivity.editSessionCount ? `${activeDashboardActivity.editSessionCount} edit ${activeDashboardActivity.editSessionCount === 1 ? "session" : "sessions"}` : "",
    activeDashboardActivity.openCount ? `${activeDashboardActivity.openCount} ${activeDashboardActivity.openCount === 1 ? "open" : "opens"}` : "",
  ].filter(Boolean).join(" · ") : "";
  const awaitingContentNotes = linkedNotesAwaitingContent(workspace);
  const dashboardFolders = workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).slice(0, 5);
  const referencesGraph = useMemo(() => buildReferencesGraph(workspace), [workspace]);
  const referencesMapNodes = useMemo<ReferencesMapNode[]>(() => referencesGraph.nodes.map((node) => {
    const note = node.ref.kind === "note" ? workspace.notes.find((candidate) => candidate.id === node.ref.id) : undefined;
    const file = node.ref.kind === "file" ? workspace.files.find((candidate) => candidate.id === node.ref.id) : undefined;
    const kind: ReferencesMapNode["kind"] = node.kind === "broken"
      ? "missing"
      : node.kind === "note"
        ? note?.mode === "canvas" ? "canvas" : "note"
        : node.kind === "folder" || node.kind === "file" || node.kind === "web" ? node.kind : "note";
    const subtitle = note
      ? getFolderName(workspace, note.folderId)
      : file
        ? getFolderName(workspace, file.folderId)
        : node.kind === "broken"
          ? `Missing ${node.missingKind ?? "destination"}`
          : node.kind === "web" ? "External source" : node.kind;
    return {
      id: node.id,
      title: node.label,
      kind,
      subtitle,
      weight: node.totalDegree,
      componentId: node.componentId,
      external: node.external,
    };
  }), [referencesGraph.nodes, workspace]);
  const referencesMapConnections = useMemo<ReferencesMapConnection[]>(() => {
    const nodesById = new Map(referencesGraph.nodes.map((node) => [node.id, node]));
    return referencesGraph.edges.map((edge) => ({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      label: edge.linkCount === 1 ? edge.labels[0] : `${edge.linkCount} saved links`,
      context: edge.linkCount === 1 ? edge.contexts[0] : `${edge.activeLinkCount} active${edge.brokenLinkCount ? ` · ${edge.brokenLinkCount} broken` : ""}`,
      // A mixed parallel group remains visible when broken links are filtered;
      // only an entirely unavailable edge is hidden.
      broken: edge.activeLinkCount === 0,
      external: Boolean(nodesById.get(edge.sourceId)?.external || nodesById.get(edge.targetId)?.external),
      linkCount: edge.linkCount,
      activeLinkCount: edge.activeLinkCount,
      brokenLinkCount: edge.brokenLinkCount,
      links: edge.links.map((link) => ({ id: link.id, label: link.label, context: link.context, broken: edge.brokenLinkIds.includes(link.id) })),
    }));
  }, [referencesGraph.edges, referencesGraph.nodes]);
  const linkPeekContent = (() => {
    if (!linkPeek) return null;
    const target = linkPeek.target;
    if (target.kind === "web") {
      const href = normalizeWebLink(target.id);
      return href ? { type: "Web link", title: webLinkLabel(href), detail: href, excerpt: "Opens in a new browser tab." } : null;
    }
    if (target.kind === "folder") {
      const folder = workspace.folders.find((item) => item.id === target.id);
      return folder ? { type: "Folder", title: folder.name, detail: getFolderName(workspace, folder.id), excerpt: `${workspace.notes.filter((note) => note.folderId === folder.id && note.mode === "notebook").length} notes · ${workspace.notes.filter((note) => note.folderId === folder.id && note.mode === "canvas").length} canvases · ${workspace.files.filter((file) => file.folderId === folder.id).length} files` } : null;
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
    const type = target.kind === "note" ? (note.mode === "canvas" ? "Canvas" : "Notebook") : target.kind === "page" ? "Page" : target.kind === "pdf" ? "PDF" : target.kind === "image" ? "Image" : target.kind === "stroke" ? "Drawing" : target.kind === "region" ? "Linked region" : note.mode === "canvas" ? "Canvas content" : "Note content";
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
    const selection = window.getSelection();
    if (!selection?.rangeCount || !rangeIsInsideEditor(selection.getRangeAt(0), editor)) return;
    const nextFormatState = currentFormatState(editor);
    const savedOffsets = lastNonEmptyTextOffsetsRef.current;
    const stableRange = savedOffsets && savedOffsets.editorId === editor.dataset.editorId
      ? editorRangeAtTextOffsets(editor, savedOffsets)
      : null;
    const stableElement = stableRange ? formatElementAtRange(editor, stableRange) : null;
    const stableFontSize = stableElement && editor.contains(stableElement)
      ? Number.parseFloat(window.getComputedStyle(stableElement).fontSize)
      : undefined;
    const appliedInlineFontSize = lastAppliedInlineFontSizeRef.current;
    const appliedFontSize = appliedInlineFontSize && appliedInlineFontSize.editorId === editor.dataset.editorId
      ? appliedInlineFontSize.value
      : undefined;
    // Controlled contenteditable publication can promote Safari's live Range
    // endpoints to the editor root. Keep the toolbar tied to the authored
    // selection offsets instead of briefly reverting to the box font size.
    const retainedFontSize = appliedFontSize ?? stableFontSize;
    setFormatState(Number.isFinite(retainedFontSize) ? { ...nextFormatState, fontSize: retainedFontSize } : nextFormatState);
  }, [selectedTextBlock?.fontFamily, selectedTextBlock?.fontSize, selectedTextBlock?.html, selectedTextBlock?.id]);
  const selectedFont = selectedTextBlock?.fontFamily ?? activeNote.font;
  const selectedFontSize = activeEditorId === selectedTextBlock?.id && formatState.fontSize
    ? formatState.fontSize
    : selectedTextBlock?.fontSize ?? (selectedTextBlock ? defaultBlockFontSize(selectedTextBlock.kind) : 16);
  const selectedLineHeight = selectedTextBlock?.lineHeight ?? activeNote.lineHeight;
  const selectedTextAlignment = selectedTextBlock?.textAlign ?? "left";
  const activeEditorMatchesSelection = !!selectedTextBlock && activeEditorId === selectedTextBlock.id;
  const applyTextAlignment = (textAlign: NonNullable<TextBlock["textAlign"]>) => {
    if (!selectedTextBlock) return;
    updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id === selectedTextBlock.id ? { ...block, textAlign } : block) }));
  };
  const hasPendingUndo = !!interactionStartSnapshot && JSON.stringify(interactionStartSnapshot) !== JSON.stringify(history.present);
  const applyLiveFontSize = useCallback((rawValue: string) => {
    const parsed = Number(rawValue);
    if (!selectedTextBlock || !rawValue.trim() || !Number.isFinite(parsed) || parsed < 8 || parsed > 96) return;
    if (!interactionStart.current) beginInteraction();
    fontSizeLiveValueRef.current = parsed;
    applyTextStyle("font-size", `${parsed}px`, false);
  }, [applyTextStyle, beginInteraction, selectedTextBlock]);
  const commitFontSizeDraft = useCallback((rawValue: string) => {
    setFontSizeDraft(null);
    if (!selectedTextBlock || !rawValue.trim()) {
      fontSizeLiveValueRef.current = null;
      finishInteraction();
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      fontSizeLiveValueRef.current = null;
      finishInteraction();
      return;
    }
    const nextSize = Math.max(8, Math.min(96, parsed));
    if (fontSizeLiveValueRef.current !== nextSize) {
      applyTextStyle("font-size", `${nextSize}px`, !!interactionStart.current);
    }
    fontSizeLiveValueRef.current = null;
    finishInteraction();
  }, [applyTextStyle, finishInteraction, selectedTextBlock]);
  const selectedMultiBlocks = activePage.blocks.filter((block) => block.type === "text" && selectedTextIds.includes(block.id));
  const applyMultiGeometry = (updater: (items: typeof selectedMultiBlocks) => Array<Transform & { id: string }>) => {
    if (selectedMultiBlocks.length < 2) return;
    const updated = updater(selectedMultiBlocks);
    const geometryById = new Map(updated.map((block) => [block.id, block]));
    const byId = new Map(selectedMultiBlocks.map((block) => [block.id, { ...block, ...geometryById.get(block.id) }]));
    updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => byId.get(block.id) ?? block) }));
  };
  const repeatSelectedFields = () => {
    const source = selectedMultiBlocks.at(-1);
    if (!source) return;
    const count = Number(window.prompt("How many additional fields?", "3"));
    const gap = Number(window.prompt("Exact gap in page units", "12"));
    if (!Number.isFinite(count) || count < 1 || !Number.isFinite(gap)) return;
    const direction = window.confirm("Repeat horizontally? Choose Cancel for vertical.") ? "horizontal" as const : "vertical" as const;
    const copies = repeatGeometry(source, { count, axis: direction, gap, id: () => createId("block") }).map((copy) => ({ ...source, ...copy, html: "<div><br></div>", templateField: undefined }));
    updatePage((page) => ({ ...page, blocks: [...page.blocks, ...copies] }));
    setSelectedTextIds((current) => [...current, ...copies.map((copy) => copy.id)]);
  };
  const duplicateSelectedFields = () => {
    const copies = selectedMultiBlocks.map((block, index) => ({ ...structuredClone(block), id: createId("block"), x: block.x + 12 * (index + 1), y: block.y + 12 * (index + 1), html: "<div><br></div>", templateField: undefined }));
    updatePage((page) => ({ ...page, blocks: [...page.blocks, ...copies] }));
    setSelectedTextIds(copies.map((copy) => copy.id));
  };
  const deleteSelectedFields = () => {
    const ids = new Set(selectedTextIds);
    updatePage((page) => ({ ...page, blocks: page.blocks.filter((block) => !ids.has(block.id)) }));
    setSelected(undefined); setSelectedTextIds([]);
  };
  const matchingLayouts = workspace.templateLayouts.filter((layout) => layoutHasSourcePage(layout, activePage));
  // The library belongs to the note, so it includes layouts that match any
  // page in this note. The current-page collection remains useful for the
  // compact Page Properties actions and for the existing apply workflow.
  const noteLayouts = workspace.templateLayouts.filter((layout) => activeNote.pages.some((page) => layoutHasSourcePage(layout, page)));
  const activeNotebookTemplate = activePage.notebookTemplateId ? workspace.notebookTemplates.find((template) => template.id === activePage.notebookTemplateId) : undefined;
  const sourcePageCount = activeNotebookTemplate?.pageCount ?? 1;
  const openLayoutDesigner = (layout?: TemplateLayout, suggestionsBySourcePage?: Record<number, FieldSuggestion[]>, guidesBySourcePage?: Record<number, TemplateGuide[]>) => setLayoutDesigner({ layout, suggestionsBySourcePage, guidesBySourcePage });
  const saveWritingLayout = (draft: TemplateLayoutDraft, next: "close" | "apply" = "close") => {
    try {
      const previous = draft.id ? workspace.templateLayouts.find((layout) => layout.id === draft.id) : undefined;
      const unchanged = !!previous
        && previous.name === draft.name.trim()
        && previous.instantiateOnNewPage === draft.instantiateOnNewPage
        && JSON.stringify(previous.target) === JSON.stringify(draft.target)
        && JSON.stringify(previous.pages) === JSON.stringify(draft.pages);
      const saved = unchanged && previous ? { workspace, layout: previous } : saveTemplateLayout(workspace, draft);
      const removedFieldIds = previous ? previous.pages.flatMap((page) => page.fields.map((field) => field.id)).filter((fieldId) => !saved.layout.pages.some((page) => page.fields.some((field) => field.id === fieldId))) : [];
      const conflicts = layoutSynchronizationConflicts(workspace, saved.layout).filter((conflict) => conflict.reason === "removed");
      if (removedFieldIds.length && !window.confirm(`${removedFieldIds.length} layout field${removedFieldIds.length === 1 ? "" : "s"} will be removed. ${conflicts.length} existing instance${conflicts.length === 1 ? "" : "s"} will be reviewed: empty unchanged boxes are removed; authored or customized boxes detach and remain. Continue?`)) return;
      const reviewed = removedFieldIds.length ? detachOrRemoveMissingLayoutFields(saved.workspace, saved.layout.id, removedFieldIds, true) : saved.workspace;
      applyWorkspace(() => reviewed);
      setLayoutDesigner(null);
      if (next === "apply") setLayoutApplyDialog({ layoutId: saved.layout.id, scope: "current", pageIds: [activePage.id], sampleWriting: true, sampleStyle: "notes" });
      else setToast(`Writing layout “${saved.layout.name}” saved locally`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "The writing layout could not be saved.");
    }
  };
  const openLayoutApplyDialog = (layoutId?: string) => {
    const layout = noteLayouts.find((candidate) => candidate.id === layoutId) ?? matchingLayouts[0] ?? noteLayouts[0];
    if (!layout) { setToast("Design a writing layout for this template first."); return; }
    const matchingPage = layoutHasSourcePage(layout, activePage) ? activePage : activeNote.pages.find((page) => layoutHasSourcePage(layout, page));
    if (matchingPage && matchingPage.id !== activePage.id) {
      openNotebookPage(matchingPage.id);
      setLayoutApplyDialog({ layoutId: layout.id, scope: "current", pageIds: [matchingPage.id], sampleWriting: true, sampleStyle: "notes" });
      return;
    }
    setLayoutApplyDialog({ layoutId: layout.id, scope: "current", pageIds: [activePage.id], sampleWriting: true, sampleStyle: "notes" });
  };
  const openLayoutFromLibrary = (layout: TemplateLayout, action: LayoutAction) => {
    const matchingPage = layoutHasSourcePage(layout, activePage) ? activePage : activeNote.pages.find((page) => layoutHasSourcePage(layout, page));
    if (!matchingPage) {
      setToast(`No page in this note matches “${layout.name}”.`);
      return;
    }
    if (matchingPage.id !== activePage.id) {
      openNotebookPage(matchingPage.id);
      if (action === "edit") openLayoutDesigner(layout);
      else setLayoutApplyDialog({ layoutId: layout.id, scope: "current", pageIds: [matchingPage.id], sampleWriting: true, sampleStyle: "notes" });
      return;
    }
    if (action === "edit") openLayoutDesigner(layout);
    else setLayoutApplyDialog({ layoutId: layout.id, scope: "current", pageIds: [activePage.id], sampleWriting: true, sampleStyle: "notes" });
  };
  const startFromSavedLayout = (source: TemplateLayout) => {
    const duplicate = saveTemplateLayout(workspace, { ...structuredClone(source), id: undefined, name: `${source.name} copy`, instantiateOnNewPage: false });
    applyWorkspace(() => duplicate.workspace);
    setSavedLayoutChooserOpen(false);
    const matchingPage = layoutHasSourcePage(duplicate.layout, activePage) ? activePage : activeNote.pages.find((page) => layoutHasSourcePage(duplicate.layout, page));
    if (!matchingPage) { setToast(`No page in this note matches “${duplicate.layout.name}”.`); return; }
    if (matchingPage.id !== activePage.id) openNotebookPage(matchingPage.id);
    openLayoutDesigner(duplicate.layout);
  };
  const applySelectedLayout = () => {
    if (!layoutApplyDialog) return;
    const pageIds = layoutApplyDialog.scope === "current" ? [activePage.id]
      : layoutApplyDialog.scope === "selected" ? layoutApplyDialog.pageIds : undefined;
    try {
      const result = applyTemplateLayout(workspace, layoutApplyDialog.layoutId, pageIds);
      applyWorkspace(() => result.workspace);
      setLayoutApplyDialog(null);
      setToast(`${result.report.created} field${result.report.created === 1 ? "" : "s"} added; ${result.report.synchronized} synchronized; ${result.report.preserved} protected.`);
    } catch (error) { setToast(error instanceof Error ? error.message : "The layout could not be applied."); }
  };
  const selectedApplyLayout = layoutApplyDialog ? noteLayouts.find((layout) => layout.id === layoutApplyDialog.layoutId) : undefined;
  const layoutApplyTargetPageIds = layoutApplyDialog
    ? layoutApplyDialog.scope === "current" ? [activePage.id]
      : layoutApplyDialog.scope === "selected" ? layoutApplyDialog.pageIds
        : undefined
    : undefined;
  const layoutApplyPreviewReport = (() => {
    if (!layoutApplyDialog || !selectedApplyLayout) return null;
    try { return previewTemplateLayoutApplication(workspace, selectedApplyLayout.id, layoutApplyTargetPageIds); }
    catch { return null; }
  })();
  const layoutApplyPreviewFields = selectedApplyLayout ? fieldsForPage(selectedApplyLayout, activePage).map(({ field }) => field) : [];
  const suggestWritingFields = async (format: SuggestionFormat = "individual") => {
    if (!activePage.backgroundAssetId || !activePage.backgroundMime) {
      setToast("Built-in templates have exact guides; draw fields in the layout designer.");
      openLayoutDesigner();
      return;
    }
    const url = assetUrls[activePage.backgroundAssetId];
    if (!url) { setToast("The template asset is still loading."); return; }
    const controller = new AbortController();
    // A just-imported PDF may still report pageCount=1. The first page
    // analysis supplies the authoritative count and extends this queue.
    const sourcePages = [1];
    setTemplateAnalysis({ progress: 0, completed: 0, total: activePage.backgroundMime === "application/pdf" ? Math.max(1, sourcePageCount) : 1, controller });
    try {
      const suggestionsBySourcePage: Record<number, FieldSuggestion[]> = {};
      const guidesBySourcePage: Record<number, TemplateGuide[]> = {};
      for (let index = 0; index < sourcePages.length; index += 1) {
        const sourcePage = sourcePages[index];
        if (controller.signal.aborted) throw new DOMException("Analysis cancelled", "AbortError");
        const result = activePage.backgroundMime === "application/pdf"
          ? await analyzePdfTemplate({ assetIdentity: activePage.backgroundAssetId, sourceUrl: url, page: sourcePage, signal: controller.signal, onProgress: (pageProgress) => setTemplateAnalysis((current) => current ? { ...current, progress: (index + pageProgress) / sourcePages.length } : current) })
          : await analyzeImageTemplate({ assetIdentity: activePage.backgroundAssetId, sourceUrl: url, page: sourcePage, signal: controller.signal, onProgress: (pageProgress) => setTemplateAnalysis((current) => current ? { ...current, progress: (index + pageProgress) / sourcePages.length } : current) });
        if (activePage.backgroundMime === "application/pdf" && index === 0) {
          const authoritativeCount = Math.max(1, result.sourcePageCount ?? sourcePageCount);
          if (authoritativeCount > sourcePages.length) sourcePages.push(...Array.from({ length: authoritativeCount - sourcePages.length }, (_, offset) => sourcePages.length + offset + 1));
          if (activePage.notebookTemplateId) updateTemplatePageCount(activePage.notebookTemplateId, authoritativeCount);
          setTemplateAnalysis((current) => current ? { ...current, total: authoritativeCount } : current);
        }
        suggestionsBySourcePage[sourcePage] = formatFieldSuggestions(result.suggestions, format);
        guidesBySourcePage[sourcePage] = result.guides;
        setTemplateAnalysis((current) => current ? { ...current, completed: index + 1, progress: (index + 1) / sourcePages.length } : current);
      }
      // Suggestions are only a review draft; cancellation never mutates the workspace.
      if (!controller.signal.aborted) openLayoutDesigner(undefined, suggestionsBySourcePage, guidesBySourcePage);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setToast(error instanceof Error ? error.message : "Template analysis failed.");
    } finally { setTemplateAnalysis(null); }
  };
  useEffect(() => {
    suggestWritingFieldsRef.current = suggestWritingFields;
  });
  useEffect(() => {
    if (!queuedTemplateAnalysis || activePage.notebookTemplateId !== queuedTemplateAnalysis.templateId) return;
    // Import changes the active template during its own state update. Deferring
    // the follow-up leaves that render intact, consumes the request exactly
    // once, and avoids making an unstable analysis callback an effect input.
    const requestedTemplateId = queuedTemplateAnalysis.templateId;
    const timer = window.setTimeout(() => {
      setQueuedTemplateAnalysis((current) => current?.templateId === requestedTemplateId ? null : current);
      void suggestWritingFieldsRef.current(queuedTemplateAnalysis.format);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activePage.notebookTemplateId, queuedTemplateAnalysis]);
  const openDashboard = (record = true) => {
    if (record && !dashboardOpen) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      setNavHistory([...base, { kind: "dashboard" }]);
      setHistoryIndex(base.length);
    }
    setDashboardOpen(true);
    setReferencesMapOpen(false);
    setFileSystemOpen(false);
    setOpenedFileId(null);
    setSidebarNear(false);
    setSelected(undefined);
    setLinkTrace([]);
    setActiveProjectTrace(undefined);
    setNavigationTraceOpen(false);
    setSidebarTab("files");
  };

  const openReferencesMap = (record = true) => {
    if (record && !referencesMapOpen) {
      const base = navHistory.slice(0, historyIndex + 1);
      base[historyIndex] = currentNavEntry();
      setNavHistory([...base, { kind: "references" }]);
      setHistoryIndex(base.length);
    }
    setDashboardOpen(false);
    setReferencesMapOpen(true);
    setFileSystemOpen(false);
    setOpenedFileId(null);
    setSidebarNear(false);
    setSelected(undefined);
    setLinkTrace([]);
    setActiveProjectTrace(undefined);
    setNavigationTraceOpen(false);
    setSidebarTab("files");
  };

  const openReferenceMapNode = (mapNode: ReferencesMapNode) => {
    const node = referencesGraph.nodes.find((candidate) => candidate.id === mapNode.id);
    if (!node || node.broken) {
      setToast("That map destination is unavailable. Select its broken connection to repair it.");
      return;
    }
    if (node.ref.kind === "workspace") {
      openDashboard();
      return;
    }
    followRef(node.ref);
  };

  const runMenuAction = (action: () => void) => {
    setWorkspaceMenuOpen(false);
    action();
  };

  const toggleSidebar = () => {
    if (!sidebarShown) {
      setSidebarOpen(true);
      setSidebarNear(true);
      return;
    }
    setSidebarOpen(false);
    setSidebarNear(false);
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

  const openPageSettings = () => {
    setWorkspaceMenuOpen(false);
    setDashboardOpen(false);
    setFileSystemOpen(false);
    setRightOpen(true);
    setInspectorTab("references");
    setWritingLayoutsOpen(false);
    setWritingLayoutMenuOpen(null);
    setSavedLayoutChooserOpen(false);
  };

  const connectionReferenceLabel = (ref: ObjectRef) => {
    if (ref.kind === "web") return webLinkLabel(ref.id);
    if (ref.kind === "folder") return workspace.folders.find((folder) => folder.id === ref.id)?.name ?? "Missing folder";
    if (ref.kind === "file") return workspace.files.find((file) => file.id === ref.id)?.name ?? "Missing file";
    const note = workspace.notes.find((item) => item.id === (ref.noteId ?? (ref.kind === "note" ? ref.id : undefined)));
    const page = note?.pages.find((item) => item.id === (ref.pageId ?? (ref.kind === "page" ? ref.id : undefined)));
    if (ref.kind === "note") return note?.title ?? "Missing item";
    if (ref.kind === "page") return page ? `${note?.title ?? "Missing item"} · ${page.title}` : "Missing page";
    const block = page?.blocks.find((item) => item.id === ref.id);
    const attachment = page?.attachments.find((item) => item.id === ref.id);
    const region = page?.regions.find((item) => item.id === ref.id);
    return block ? stripHtml(block.html).slice(0, 56) || page?.title || "Text" : attachment?.name ?? region?.label ?? page?.title ?? "Missing content";
  };

  const connectionScopeLabel = (ref: ObjectRef) => {
    if (ref.kind === "note") {
      const note = workspace.notes.find((item) => item.id === ref.id);
      return note?.mode === "canvas" ? "Canvas link" : "Note link";
    }
    if (ref.kind === "page") return "Page link";
    if (ref.kind === "web") return "Web link";
    if (ref.kind === "folder" || ref.kind === "file") return "Filesystem link";
    return "Page/object link";
  };

  const renderOutgoingConnection = (link: LinkRecord) => <div className={`connection-row outgoing-connection ${link.broken ? "broken" : ""}`} key={link.id}>
    <button className={`outgoing-row ${link.broken ? "broken" : ""}`} onPointerDown={link.broken ? undefined : (event) => beginLinkPress(link.target, { x: event.clientX, y: event.clientY }, link)} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onKeyDown={(event) => { if (!link.broken && event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.target, link); } }} onClick={() => link.broken ? setLinkDraft({ source: link.source, repairLinkId: link.id }) : activateLink(link.target, link)}><Link2 size={14} /><span><strong>{link.label}</strong><small>{link.broken ? "Destination missing · click to repair" : link.context}</small></span><ChevronRight size={14} /></button>
    <button className="connection-unlink" aria-label={`Remove link to ${link.label}`} title="Remove link only" onClick={() => unlink(link.id)}><X size={13} /></button>
  </div>;

  const renderNotebookConnection = (link: LinkRecord) => {
    const startsHere = refBelongsToActiveNotebook(link.source);
    const destination = startsHere ? link.target : link.source;
    const localRef = startsHere ? link.source : link.target;
    const direction = startsHere ? "To" : "From";
    const label = startsHere ? link.label : connectionReferenceLabel(link.source);
    return <div className={`connection-row outgoing-connection notebook-connection-row ${link.broken ? "broken" : ""}`} key={link.id}>
      <button className={`outgoing-row ${link.broken ? "broken" : ""}`} aria-label={`${link.broken ? "Repair" : "Open"} notebook connection ${direction.toLowerCase()} ${label}`} onPointerDown={link.broken ? undefined : (event) => beginLinkPress(destination, { x: event.clientX, y: event.clientY }, link)} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onClick={() => link.broken ? setLinkDraft({ source: link.source, repairLinkId: link.id }) : activateLink(destination, link)}><Link2 size={14} /><span><strong>{label}</strong><small>{link.broken ? "Destination missing · click to repair" : `${direction} · ${connectionScopeLabel(localRef)} · ${connectionReferenceLabel(localRef)}`}</small></span><ChevronRight size={14} /></button>
      <button className="connection-unlink" aria-label={`Remove notebook connection ${label}`} title="Remove link only" onClick={() => unlink(link.id)}><X size={13} /></button>
    </div>;
  };

  const trapDialogFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = [...(linkDialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled])") ?? [])];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  const pendingImportFile = pendingMaterialImport?.files[0];
  const pendingImportIsBatch = (pendingMaterialImport?.files.length ?? 0) > 1;
  const pendingImportSupportsTemplate = pendingImportFile?.type === "application/pdf" || pendingImportFile?.type === "image/png";
  const importPendingFile = (options: boolean | TemplateImportOptions = false) => {
    const pending = pendingMaterialImport;
    const file = pending?.files[0];
    if (!file) return;
    setPendingMaterialImport(null);
    void importMaterialFiles([file], options);
  };
  const importPendingFilesAsElements = () => {
    const files = pendingMaterialImport?.files ?? [];
    if (!files.length) return;
    setPendingMaterialImport(null);
    void importMaterialFiles(files);
  };

  const globalSurfaceOpen = dashboardOpen || referencesMapOpen;

  const filmstripProximityRect = () => unionElementRects(filmstripPagesRef.current, filmstripNavigationRef.current);

  useEffect(() => {
    if (globalSurfaceOpen || activeNote.mode !== "notebook") return;
    const updateFilmstripProximity = (event: PointerEvent) => {
      const rect = filmstripProximityRect();
      if (!rect) return;
      setFilmstripNear((wasNear) => {
        const horizontalDistance = wasNear ? FILMSTRIP_HIDE_HORIZONTAL_DISTANCE : FILMSTRIP_REVEAL_DISTANCE;
        const verticalDistance = wasNear ? FILMSTRIP_HIDE_DISTANCE : FILMSTRIP_REVEAL_DISTANCE;
        const next = pointIsNearRect(event, rect, horizontalDistance, verticalDistance);
        return wasNear === next ? wasNear : next;
      });
    };
    document.addEventListener("pointermove", updateFilmstripProximity);
    return () => document.removeEventListener("pointermove", updateFilmstripProximity);
  }, [activeNote.mode, globalSurfaceOpen]);
  const openWorkspaceMenuFromHover = () => {
    if (workspaceMenuCloseTimerRef.current !== null) window.clearTimeout(workspaceMenuCloseTimerRef.current);
    workspaceMenuCloseTimerRef.current = null;
    setWorkspaceMenuOpen(true);
  };
  const closeWorkspaceMenuAfterHover = () => {
    if (workspaceMenuCloseTimerRef.current !== null) window.clearTimeout(workspaceMenuCloseTimerRef.current);
    workspaceMenuCloseTimerRef.current = window.setTimeout(() => {
      workspaceMenuCloseTimerRef.current = null;
      setWorkspaceMenuOpen(false);
    }, 90);
  };

  const activeToolbarControlIds = toolbarPreferences[formatToolbarCollapsed ? "shortened" : "full"];
  const renderToolbarControl = (controlId: ToolbarControlId) => {
    switch (controlId) {
      case "undo":
        return <button className="command-icon" aria-label="Undo" disabled={!history.past.length && !hasPendingUndo} onClick={undo}><Undo2 size={17} /></button>;
      case "redo":
        return <button className="command-icon" aria-label="Redo" disabled={!history.future.length} onClick={redo}><Redo2 size={17} /></button>;
      case "font":
        return <select aria-label="Font" value={selectedFont} disabled={!selectedTextBlock} onChange={(event) => applyTextStyle("font-family", event.target.value)}><option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option></select>;
      case "fontSize":
        return <label className="font-size-control"><span>Size</span><input aria-label="Font size" type="number" min="8" max="96" step="1" inputMode="numeric" value={fontSizeDraft ?? String(Math.round(selectedFontSize))} disabled={!selectedTextBlock} onFocus={(event) => { setFontSizeDraft(event.currentTarget.value); event.currentTarget.select(); }} onChange={(event) => { setFontSizeDraft(event.target.value); applyLiveFontSize(event.target.value); }} onBlur={(event) => commitFontSizeDraft(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitFontSizeDraft(event.currentTarget.value); event.currentTarget.blur(); } }} /></label>;
      case "textAlign":
        return <div className="text-align-control" role="group" aria-label="Text alignment">{([
          { value: "left", label: "Align left", icon: AlignLeft },
          { value: "center", label: "Align center", icon: AlignCenter },
          { value: "right", label: "Align right", icon: AlignRight },
        ] as const).map(({ value, label, icon: Icon }) => <button key={value} type="button" className="format-button" aria-label={label} title={label} aria-pressed={selectedTextAlignment === value} disabled={!selectedTextBlock} onMouseDown={(event) => { event.preventDefault(); applyTextAlignment(value); }} onKeyDown={(event) => handleFormatKeyDown(event, () => applyTextAlignment(value))}><Icon size={15} /></button>)}</div>;
      case "bold":
        return <button className="format-button" aria-label="Bold" title="Toggle bold" aria-pressed={formatState.bold} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("bold"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => runFormat("bold"))}><strong>B</strong></button>;
      case "italic":
        return <button className="format-button italic" aria-label="Italic" title="Toggle italic" aria-pressed={formatState.italic} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("italic"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => runFormat("italic"))}>I</button>;
      case "underline":
        return <button className="format-button underline" aria-label="Underline" title="Toggle underline" aria-pressed={formatState.underline} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("underline"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => runFormat("underline"))}>U</button>;
      case "bulletedList":
        return <button className="format-button" aria-label="Bulleted list" title="Toggle bulleted list" aria-pressed={formatState.unorderedList} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("insertUnorderedList"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => runFormat("insertUnorderedList"))}><ListIcon size={16} /></button>;
      case "numberedList":
        return <button className="format-button" aria-label="Numbered list" title="Toggle numbered list" aria-pressed={formatState.orderedList} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); runFormat("insertOrderedList"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => runFormat("insertOrderedList"))}><ListOrdered size={16} /></button>;
      case "highlight":
        return <button className="format-button" aria-label="Highlight" title="Highlight selected text" aria-pressed={formatState.highlight} disabled={!activeEditorMatchesSelection} onMouseDown={(event) => { event.preventDefault(); applyInlineStyle("background-color", "#fff0a8"); }} onKeyDown={(event) => handleFormatKeyDown(event, () => applyInlineStyle("background-color", "#fff0a8"))}><Highlighter size={16} /></button>;
      case "textColor":
        return <label className="color-control" aria-label="Text color"><input type="color" defaultValue="#354153" disabled={!activeEditorMatchesSelection} onChange={(event) => applyInlineStyle("color", event.target.value)} /></label>;
      case "lineSpacing":
        return <select aria-label="Line spacing" value={selectedLineHeight} disabled={!selectedTextBlock} onChange={(event) => { const lineHeight = Number(event.target.value); updatePage((page) => ({ ...page, blocks: page.blocks.map((block) => block.id === selectedTextBlock?.id ? { ...block, lineHeight } : block) })); }}>{lineSpacingOptionsFor(selectedLineHeight).map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}</select>;
      case "deepLink":
        return <button className="command-icon" aria-label="Create deep link" title="Link selected text or the selected object" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={openLinkDialog}><Link2 size={17} /></button>;
    }
  };

  return (
    <main className="app-shell" data-ui-size={uiSize} data-theme={colorTheme} dir="ltr">
      <header ref={topbarRef} className={`topbar ui-chrome ${workspaceMenuOpen ? "is-menu-open" : ""} ${fileSystemOpen ? "is-file-system" : ""}`} aria-label="Workspace utilities" onMouseEnter={openWorkspaceMenuFromHover} onMouseLeave={closeWorkspaceMenuAfterHover}>
        {!fileSystemOpen && <button ref={workspaceMenuButtonRef} className="icon-button menu-button" aria-label="Workspace menu" aria-haspopup="menu" aria-controls="workspace-menu" aria-expanded={workspaceMenuOpen} onPointerDown={(event) => { event.stopPropagation(); if (event.pointerType === "touch") setWorkspaceMenuOpen((open) => !open); else setWorkspaceMenuOpen(true); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setWorkspaceMenuOpen((open) => !open); } }}><Menu size={18} /></button>}
        <span className="topbar-surface" aria-hidden="true" />
        <div className="brand-lockup">
          <div className="brand-mark"><span /><span /><span /></div><strong>Lattice</strong><span className="version-pill">V1</span>
        </div>
        <div className="top-actions">
          <div className={`save-state is-${saveState}`} role="status" aria-label={saveState === "saved" ? "Saved locally" : saveState === "saving" ? "Saving" : "Save failed"}><i aria-hidden="true" />{saveState === "saved" ? <span className="sr-only">Saved locally</span> : saveState === "saving" ? "Saving…" : "Save failed"}</div>
          <button type="button" className="icon-button" aria-label="Help" onClick={() => setHelpOpen(true)}><CircleHelp size={18} /></button><button type="button" className="icon-button" aria-label="Page settings" aria-controls="page-settings-panel" aria-expanded={!globalSurfaceOpen && !fileSystemOpen && rightOpen} onPointerDown={(event) => event.stopPropagation()} onClick={openPageSettings}><Settings2 size={18} /></button><button ref={applicationSettingsButtonRef} type="button" className="icon-button" aria-label="Application settings" aria-controls="application-settings-dialog" aria-expanded={applicationSettingsOpen} onPointerDown={(event) => event.stopPropagation()} onClick={openApplicationSettings}><Settings size={18} /></button>
        </div>
        {workspaceMenuOpen && <div id="workspace-menu" ref={workspaceMenuRef} className="workspace-menu" role="menu" aria-label="Workspace menu">
          <button role="menuitem" onClick={() => runMenuAction(openDashboard)}><LayoutDashboard size={15} /><span>Dashboard</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => openFileSystem())}><FolderOpen size={15} /><span>File system</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => showSidebar("files"))}><ListTree size={15} /><span>Show workspace sheet</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => addNote())}><FilePlus2 size={15} /><span>New note or canvas</span></button>
          <button role="menuitem" onClick={() => runMenuAction(addFolder)}><FolderPlus size={15} /><span>New folder</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => workspaceMaterialInput.current?.click())}><Upload size={15} /><span>Import material</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => void exportWorkspace())}><Download size={15} /><span>Export workspace</span></button>
          <button role="menuitem" onClick={() => runMenuAction(() => workspaceImportInput.current?.click())}><Upload size={15} /><span>Import workspace</span></button>
          <div className="workspace-menu-separator" role="separator" />
          <button className="workspace-menu-danger" role="menuitem" onClick={requestClearWorkspace}><Trash2 size={15} /><span>Clear workspace…</span></button>
        </div>}
      </header>

      <section
        className={`commandbar ui-chrome ${globalSurfaceOpen || fileSystemOpen ? "is-global" : "is-contextual"} ${formatToolbarCollapsed ? "is-collapsed" : ""}`}
        aria-label="Formatting toolbar"
        style={formatToolbarPosition ? { left: formatToolbarPosition.x, top: formatToolbarPosition.y, transform: "none" } : undefined}
      >
        <button className="command-drag-handle" aria-label="Move formatting toolbar" title="Drag to move formatting toolbar" onPointerDown={beginFormatToolbarDrag}><GripVertical size={16} /></button>
        <button className="command-collapse" aria-label={formatToolbarCollapsed ? "Expand formatting toolbar" : "Collapse formatting toolbar"} aria-expanded={!formatToolbarCollapsed} onClick={() => setFormatToolbarCollapsed((collapsed) => !collapsed)}>{formatToolbarCollapsed ? <Type size={16} /> : <Minimize2 size={15} />}</button>
        <div className="commandbar-content">
        {!fileSystemOpen && <button className="icon-button sidebar-toggle" aria-label="Toggle sidebar" onClick={toggleSidebar}>{sidebarShown ? <PanelLeftClose size={18} /> : <ListTree size={18} />}</button>}
        <div className="global-search"><Search size={17} /><input aria-label="Search workspace" value={searchQuery} onFocus={() => { if (!fileSystemOpen) showSidebar("search"); }} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, canvases, pages, and material…" /></div>
        {activeToolbarControlIds.map((controlId, index) => <Fragment key={controlId}>
          {index > 0 && TOOLBAR_CONTROL_GROUP[controlId] !== TOOLBAR_CONTROL_GROUP[activeToolbarControlIds[index - 1]] && <div className="command-divider" />}
          {renderToolbarControl(controlId)}
        </Fragment>)}
        <div className="command-spacer" />
        {!globalSurfaceOpen && !fileSystemOpen && <div className="mode-indicator" aria-label={`${activeNote.mode === "notebook" ? "Notebook note" : "Canvas"}; surface is fixed`} title="The surface is chosen when the item is created">
          {activeNote.mode === "notebook" ? <BookOpen size={15} /> : <LayoutGrid size={15} />}{activeNote.mode === "notebook" ? "Notebook" : "Canvas"}<span>Fixed</span>
        </div>}
        </div>
      </section>

      <input ref={explorerFileInput} aria-label="Explorer file input" hidden multiple type="file" onChange={(event) => { if (event.target.files?.length) void importExplorerFiles(event.target.files); event.currentTarget.value = ""; }} />
      <input ref={workspaceMaterialInput} aria-label="Workspace material file input" hidden multiple type="file" onChange={(event) => { if (event.target.files?.length) void importExplorerFiles(event.target.files, importedMaterialFolderId); event.currentTarget.value = ""; }} />
      {!fileSystemOpen && sidebarOpen && !sidebarNear && <div className="workspace-sheet-reveal-zone" data-testid="workspace-sheet-reveal-zone" aria-hidden="true" onPointerEnter={() => setSidebarNear(true)} onPointerDown={() => setSidebarNear(true)} />}
      <div className={`workspace-grid ${sidebarOpen && !fileSystemOpen ? "with-sidebar" : ""} ${!globalSurfaceOpen && !fileSystemOpen && rightOpen ? "with-inspector" : ""} ${fileSystemOpen ? "file-system-mode" : ""}`}>
        {!fileSystemOpen && sidebarOpen && <aside ref={sidebarRef} className={`left-panel ui-chrome is-autohide ${sidebarNear ? "is-proximity-visible" : ""}`} aria-label="Workspace" onPointerEnter={() => setSidebarNear(true)} onPointerLeave={() => setSidebarNear(false)}>
          <div className="workspace-sheet-header"><strong>Workspace</strong><button aria-label="Close workspace" onClick={() => { setSidebarOpen(false); setSidebarNear(false); }}><X size={16} /></button></div>
          <label className="workspace-sheet-search"><Search size={14} /><input aria-label="Search notes, canvases, pages, and files" value={searchQuery} onFocus={() => setSidebarTab("search")} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, canvases, pages, files…" /><kbd>⌘ K</kbd></label>
          <div className="side-tabs" role="tablist" aria-label="Workspace panels">
            {(["files", "pages", "search"] as SidebarTab[]).map((tab) => <button key={tab} role="tab" aria-selected={sidebarTab === tab} className={sidebarTab === tab ? "active" : ""} onClick={() => setSidebarTab(tab)}>{tab === "files" ? <Folder size={15} /> : tab === "pages" ? <StickyNote size={15} /> : <Search size={15} />}{tab[0].toUpperCase() + tab.slice(1)}</button>)}
          </div>
          {sidebarTab === "files" && <div className="panel-content file-panel" role="tabpanel">
            <section className="workspace-locations" aria-label="Locations"><span className="sheet-section-label">Locations</span><button onClick={() => openDashboard()}><LayoutDashboard size={14} />Dashboard</button><button onClick={() => openFileSystem(null, null, true, "recent")}><Clock3 size={14} />Recent Notes &amp; Canvases</button><button onClick={() => openFileSystem(newNotesFolderId)}><FilePlus2 size={14} />New Notes</button><button onClick={() => openFileSystem(importedMaterialFolderId)}><FileStack size={14} />Imported Material</button><button onClick={() => openDashboard()}><StickyNote size={14} />External Templates</button><button onClick={() => openFileSystem(null, null, true, "folders")}><Folder size={14} />All Folders</button><button onClick={() => openFileSystem(null, null, true, "files")}><FileText size={14} />All Files</button><button onClick={() => openFileSystem(null, null, true, "trash")}><Trash2 size={14} />Trash<small>{workspace.trash.length}</small></button></section>
            <div className="file-tree" role="tree" aria-label="Files and folders">{workspace.folders.filter((folder) => folder.parentId === null).sort((a, b) => a.order - b.order).map((folder) => renderFolder(folder.id))}</div>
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
                <button data-testid={`page-${page.id}`} className="page-thumbnail-button" onClick={() => openNotebookPage(page.id)}>
                  <span className="page-index">{String(index + 1).padStart(2, "0")}</span>
                  <div className={`page-thumbnail template-${page.template} ${colorTheme === "dark" && !page.backgroundAssetId ? "dark-page" : ""}`}><div className="thumb-title">{stripHtml(page.blocks.find((block) => block.kind === "title")?.html ?? page.title)}</div><div className="thumb-lines"><i /><i /><i /><i /></div>{!!page.attachments.length && <ImageIcon size={12} />}</div>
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
          className={`note-workspace ${referencesMapOpen ? "references-map-workspace ui-chrome" : dashboardOpen ? "dashboard-workspace ui-chrome" : `mode-${activeNote.mode}`}`}
          onPointerMove={(event) => {
            if (globalSurfaceOpen || activeNote.mode !== "notebook") return;
            setToolRailNear((current) => { const next = pointIsNearRect(event, toolRailRef.current?.getBoundingClientRect() ?? null, 80); return current === next ? current : next; });
          }}
          onPointerLeave={() => { setToolRailNear(false); setFilmstripNear(false); }}
        >
          {!globalSurfaceOpen && <>
            {tool === "shape" && <div data-testid="shape-tool-rail" className="shape-tool-rail ui-chrome" role="toolbar" aria-label="Shape options">
              {([
                ["circle", Circle],
                ["square", Square],
                ["triangle", Triangle],
                ["arrow", ArrowUpRight],
              ] as const).map(([id, Icon]) => <button
                data-testid={`shape-option-${id}`}
                key={id}
                type="button"
                className={shapeType === id ? "active" : ""}
                aria-label={`Choose ${id} shape`}
                aria-pressed={shapeType === id}
                title={`Choose ${id} shape`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => { setPendingArrowStart(null); setPendingArrowPoint(null); setShapeType(id); setTool("shape"); }}
              ><Icon size={18} aria-hidden="true" /></button>)}
            </div>}
            <div ref={toolRailRef} className={`tool-rail ui-chrome ${toolRailNear || activeNote.mode === "canvas" || tool !== "select" ? "is-proximity-visible" : ""}`} aria-label={`${documentKindTitle(activeNote)} tools`}>{toolItems.map((item) => { const Icon = item.icon; return <button data-testid={`tool-${item.id}`} key={item.id} className={`${tool === item.id ? "active" : ""} ${item.id === "delete" ? "delete-object-tool" : ""}`} aria-pressed={tool === item.id} onClick={() => { const activatingDelete = item.id === "delete" && tool !== "delete"; setPendingArrowStart(null); setPendingArrowPoint(null); setTool(item.id === "delete" && tool === "delete" ? "select" : item.id); if (item.id === "delete") setSelected(undefined); if (activatingDelete) setToast("Quick delete on — click an object to move it to Trash. Press Esc to stop."); }} aria-label={item.id === "delete" ? "Quick delete objects" : item.label} title={`${item.id === "delete" ? "Toggle quick delete" : item.label} (${item.key})`}><Icon size={19} /><span>{item.label}</span></button>; })}<button aria-label="Import PDF or image" onClick={() => stickerInput.current?.click()}><Upload size={19} /><span>Import</span></button></div>
            {selectedMultiBlocks.length > 1 && <div className="multi-layout-actions" role="toolbar" aria-label={`${selectedMultiBlocks.length} selected writing fields`}>
              <button aria-label="Align selected fields left" title="Align left" onClick={() => applyMultiGeometry((items) => alignGeometry(items, "left"))}><AlignLeft size={15} /></button>
              <button aria-label="Align selected fields center" title="Align center" onClick={() => applyMultiGeometry((items) => alignGeometry(items, "center"))}><AlignCenter size={15} /></button>
              <button aria-label="Align selected fields right" title="Align right" onClick={() => applyMultiGeometry((items) => alignGeometry(items, "right"))}><AlignRight size={15} /></button>
              <button aria-label="Align selected fields top" title="Align top" onClick={() => applyMultiGeometry((items) => alignGeometry(items, "top"))}><AlignJustify size={15} /></button>
              <button aria-label="Distribute selected fields horizontally" title="Distribute horizontally" onClick={() => applyMultiGeometry((items) => distributeGeometry(items, "horizontal"))}><Columns3 size={15} /></button>
              <button aria-label="Distribute selected fields vertically" title="Distribute vertically" onClick={() => applyMultiGeometry((items) => distributeGeometry(items, "vertical"))}><Rows3 size={15} /></button>
              <button aria-label="Equalize selected field widths" title="Equal widths" onClick={() => applyMultiGeometry((items) => equalizeGeometry(items, "width"))}><AlignLeft size={15} /></button>
              <button aria-label="Equalize selected field heights" title="Equal heights" onClick={() => applyMultiGeometry((items) => equalizeGeometry(items, "height"))}><AlignJustify size={15} /></button>
              <button aria-label="Repeat selected writing field" title="Repeat" onClick={repeatSelectedFields}><CopyPlus size={15} /></button>
              <button aria-label="Duplicate selected writing fields" title="Duplicate" onClick={duplicateSelectedFields}><Copy size={15} /></button>
              <button aria-label="Delete selected writing fields" title="Delete" onClick={deleteSelectedFields}><Trash2 size={15} /></button>
            </div>}
            {tool === "delete" && <div className="quick-delete-hint" role="status"><Trash2 size={13} />Quick delete on · click an object · Esc to stop</div>}
            {tool === "draw" && <div className="brush-popover"><span>Brush</span>{["#2d4058", "#2166d1", "#d2553f", "#c8892f"].map((color) => { const displayedColor = colorTheme === "dark" && color === "#2d4058" ? "#f1f2f4" : color; return <button key={color} aria-label={color === "#2d4058" ? "Brush color default" : `Brush color ${color}`} className={brushColor === color ? "active" : ""} style={{ background: displayedColor }} onClick={() => setBrushColor(color)} />; })}<input aria-label="Brush size" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} /></div>}
          </>}
          <input ref={stickerInput} aria-label="Material file input" hidden multiple type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); if (files.length) chooseMaterialImport(files, globalSurfaceOpen ? "dashboard" : "note"); event.currentTarget.value = ""; }} />
          <input ref={templateInput} aria-label="Notebook template file input" hidden type="file" accept="image/png,application/pdf" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) setPendingMaterialImport({ files: [file], source: "note", kind: "template" }); event.currentTarget.value = ""; }} />
          <input ref={workspaceImportInput} hidden type="file" accept=".lattice,application/x-lattice+json,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importWorkspace(file); event.currentTarget.value = ""; }} />
          {referencesMapOpen ? <ReferencesMap
            nodes={referencesMapNodes}
            connections={referencesMapConnections}
            onOpenNode={openReferenceMapNode}
            onRepairLink={(linkId) => {
              const link = workspace.links.find((candidate) => candidate.id === linkId);
              if (link) setLinkDraft({ source: link.source, repairLinkId: link.id });
            }}
            onRemoveLink={unlink}
            onClose={() => openDashboard()}
          /> : dashboardOpen ? <div className="dashboard-content" aria-busy={!ready}>
            {!ready && <div className="dashboard-loading-screen" role="status"><span className="dashboard-loading-mark" /><strong>Loading workspace…</strong><small>Restoring your local notes, canvases, and material</small></div>}
            <header className="dashboard-hero">
              <div>
                <span className="dashboard-kicker"><LayoutDashboard size={14} /> Knowledge overview</span>
                <h1>Welcome back.</h1>
                <p>Continue a thought, review items that need substance, or bring new material into your local workspace.</p>
              </div>
              <div className="dashboard-hero-actions"><label className="dashboard-search" onClick={(event) => event.stopPropagation()}><Search size={15} /><input aria-label="Search dashboard" value={searchQuery} onFocus={() => showSidebar("search")} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search notes, canvases, pages, files…" /></label><button data-testid="new-note-button" className="primary-action" onClick={() => addNote()}><Plus size={17} />New note or canvas</button><button className="secondary-action dashboard-action" onClick={() => stickerInput.current?.click()}><Upload size={15} />Import material</button></div>
            </header>

            <div className="dashboard-lead-grid">
              <section className="dashboard-panel continue-panel" aria-labelledby="continue-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Pick up where you left off</span><h2 id="continue-heading">Continue working</h2></div><button className="text-action" onClick={() => openFileSystem(null, null, true, "recent")}>Recent notes &amp; canvases <ArrowUpRight size={14} /></button></div>
                <button className="continue-feature" onClick={() => navigateTo(activeNote.id, activePage.id)}>
                  <span className={`continue-page-preview template-${activePage.template}`} aria-hidden="true"><FileText size={24} /><i /><i /><i /></span>
                  <span className="continue-copy"><span className="card-eyebrow">{getFolderName(workspace, activeNote.folderId)} · {activePage.title}</span><strong>{activeNote.title}</strong><p>{stripHtml(activePage.blocks.find((block) => block.kind === "body")?.html ?? "A quiet place to continue the thread.").slice(0, 180)}</p><small><Clock3 size={13} /> Continue on {activePage.title}</small></span>
                  <ArrowUpRight size={19} />
                </button>
                {activeDashboardNote && <button className="activity-row" onClick={() => navigateTo(activeDashboardNote.id)}><Activity size={15} /><span><small>Most active</small><strong>{activeDashboardNote.title}</strong></span><small className="activity-summary">{activeDashboardSummary}</small><ChevronRight size={15} /></button>}
              </section>

              <section className="dashboard-panel workspace-entry-panel" aria-labelledby="entry-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Direct destinations</span><h2 id="entry-heading">Workspace at a glance</h2></div><button className="text-action" onClick={() => openFileSystem()}>Open files <ArrowUpRight size={14} /></button></div>
                <div className="workspace-entry-list">
                  <button onClick={() => openFileSystem(newNotesFolderId)}><span className="entry-icon"><FilePlus2 size={16} /></span><span><strong>New Notes</strong><small>Default destination for new notes and canvases</small></span><b>{workspace.notes.filter((note) => note.folderId === newNotesFolderId).length}</b><ChevronRight size={15} /></button>
                  <button onClick={() => openFileSystem(importedMaterialFolderId)}><span className="entry-icon"><FileStack size={16} /></span><span><strong>Imported Material</strong><small>Sources stored in the workspace</small></span><b>{importedFiles.length}</b><ChevronRight size={15} /></button>
                  <button onClick={() => openReferencesMap()}><span className="entry-icon"><Link2 size={16} /></span><span><strong>References</strong><small>Living map, backlinks, and repair</small></span><b>{workspace.links.length}</b><ChevronRight size={15} /></button>
                </div>
              </section>
            </div>

            <div className="dashboard-middle-grid">
              <section className="dashboard-panel recent-panel" aria-labelledby="recent-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Recently updated</span><h2 id="recent-heading">Recent notes &amp; canvases</h2></div><button className="text-action" onClick={() => openFileSystem(null, null, true, "notes")}>View all <ArrowUpRight size={14} /></button></div>
                <div className="recent-note-table">
                  <div className="recent-note-header" aria-hidden="true"><span>Title</span><span>Folder</span><span>Updated</span><span>Links</span></div>
                  {recentNotes.map((note) => <button key={note.id} onClick={() => navigateTo(note.id)}><span className="recent-title">{note.mode === "canvas" ? <LayoutGrid size={14} /> : <FileText size={14} />}<strong>{note.title}</strong></span><span>{getFolderName(workspace, note.folderId)}</span><time dateTime={note.updatedAt}>{shortDateFormatter.format(new Date(note.updatedAt))}</time><span>{backlinksFor(workspace, { kind: "note", id: note.id }).length}</span></button>)}
                  {!recentNotes.length && <div className="empty-dashboard-state"><FileText size={18} /><p>No notes or canvases yet.</p><button onClick={() => addNote()}>Create the first item</button></div>}
                </div>
              </section>

              <section className="dashboard-panel awaiting-panel" aria-labelledby="awaiting-heading">
                <div className="dashboard-panel-title"><div><span className="eyebrow">Deterministic completeness check</span><h2 id="awaiting-heading">Linked items awaiting content</h2></div><span className="panel-count">{awaitingContentNotes.length}</span></div>
                <p className="panel-description">Existing link targets with no non-title material beyond the standard new-item prompt. Broken links stay in References.</p>
                {awaitingContentNotes.length ? <div className="awaiting-list">{awaitingContentNotes.slice(0, 4).map((note) => <button key={note.id} onClick={() => navigateTo(note.id)}><span className="awaiting-icon"><Link2 size={15} /></span><span><strong>{note.title}</strong><small>{getFolderName(workspace, note.folderId)}</small></span><ChevronRight size={15} /></button>)}</div> : <div className="empty-dashboard-state awaiting-empty"><Link2 size={18} /><p>Every linked target has authored content.</p></div>}
              </section>
            </div>

            <div className="dashboard-library-grid">
              <section className="dashboard-panel sources-panel" aria-labelledby="sources-heading">
                <div className="dashboard-panel-title"><h2 id="sources-heading">Sources &amp; imports</h2><button className="text-action" onClick={() => openFileSystem(importedMaterialFolderId)}>View all</button></div>
                {importedFiles.length ? <div className="source-list">{importedFiles.slice(0, 4).map((file) => <button aria-label={`Open ${file.name}`} key={file.id} onClick={() => openFileSystem(importedMaterialFolderId, { kind: "file", id: file.id })}><span className="source-type">{file.mime === "application/pdf" ? <FileText size={15} /> : <ImageIcon size={15} />}</span><span><strong>{file.name}</strong><small>{file.mime} · {shortDateFormatter.format(new Date(file.updatedAt))}</small></span><ArrowUpRight size={15} /></button>)}</div> : <div className="empty-dashboard-state"><ImageIcon size={18} /><p>No imported material yet.</p><button onClick={() => stickerInput.current?.click()}>Bring in a source</button></div>}
              </section>

              <section className="dashboard-panel templates-panel" aria-labelledby="templates-heading">
                <div className="dashboard-panel-title"><h2 id="templates-heading">Start from a template</h2><button className="text-action" onClick={() => templateInput.current?.click()}><Upload size={14} />Import template</button></div>
                <div className="template-grid">
                  {notebookTemplates.map((template) => <button className="template-card template-custom" key={template.id} onClick={() => createNoteFromTemplate(template)}><span className="template-preview custom-template-preview" style={{ backgroundImage: template.mime === "image/png" && assetUrls[template.assetId] ? `url(${assetUrls[template.assetId]})` : undefined }}>{template.mime === "application/pdf" ? <FileText size={22} /> : <ImageIcon size={22} />}</span><span><strong>{template.name}</strong><small>{template.mime === "application/pdf" ? `${template.pageCount} PDF page${template.pageCount === 1 ? "" : "s"}` : "PNG page skin"}</small></span></button>)}
                  <button className="template-card template-blank" onClick={() => addNote()}><span className="template-preview"><Plus size={22} /></span><span><strong>Blank note or canvas</strong><small>Choose its permanent surface</small></span></button>
                  <button className="template-card template-ruled" onClick={() => addNote({ mode: "notebook", template: "ruled" })}><span className="template-preview"><i /><i /><i /><i /></span><span><strong>Ruled notebook</strong><small>Notebook surface</small></span></button>
                  <button className="template-card template-canvas" onClick={() => addNote({ mode: "canvas", template: "dots" })}><span className="template-preview"><i /><i /><i /></span><span><strong>Canvas board</strong><small>Open spatial surface</small></span></button>
                </div>
              </section>

              <section className="dashboard-panel folders-panel" aria-labelledby="folders-heading">
                <div className="dashboard-panel-title"><h2 id="folders-heading">Folders</h2><button className="text-action" onClick={() => openFileSystem()}>View all</button></div>
                <div className="dashboard-folder-list">{dashboardFolders.map((folder) => <button key={folder.id} onClick={() => openFileSystem(folder.id)}><Folder size={15} /><span>{folder.name}</span><b>{workspace.notes.filter((note) => note.folderId === folder.id).length}</b><ChevronRight size={14} /></button>)}</div>
              </section>
            </div>
          </div> : <>
          {activeNote.mode === "notebook" ? <><div ref={notebookScrollRef} className={`editor-surface notebook-scroll ${activeNote.continuousPageScroll ? "is-continuous" : ""}`} style={{ ["--zoom" as string]: notebookZoom / 100 }} onScroll={handleNotebookScroll} onWheel={handleNotebookWheel} onPointerDown={handleNotebookOutsidePointerDown}>
            {activeNote.continuousPageScroll ? <div ref={notebookWrapRef} className="continuous-pages-wrap" style={{ ["--zoom" as string]: notebookZoom / 100, ["--inverse-zoom" as string]: 100 / notebookZoom }}>
              {activeNote.pages.map((page) => {
                const isActive = page.id === activePage.id;
                const backgroundUrl = page.backgroundAssetId ? assetUrls[page.backgroundAssetId] : undefined;
                return <div key={page.id} className={`continuous-page-wrap ${isActive ? "active" : ""}`} data-continuous-page-id={page.id}>
                  <div
                    ref={isActive ? stageRef : undefined}
                    data-testid={isActive ? "note-stage" : `continuous-page-${page.id}`}
                    aria-label={`${page.title}${isActive ? ", current page" : ""}`}
                    className={`page-stage continuous-page-stage ${isActive ? "" : "continuous-page-preview"} template-${page.template} tool-${tool} ${page.backgroundAssetId && page.backgroundMime === "image/png" ? "has-bitmap-template" : ""} ${colorTheme === "dark" && !page.backgroundAssetId ? "dark-page" : ""}`}
                    style={{ backgroundImage: page.backgroundAssetId && page.backgroundMime !== "application/pdf" && backgroundUrl ? `url(${backgroundUrl})` : undefined, fontFamily: fontStack(activeNote.font), lineHeight: activeNote.lineHeight }}
                    onPointerDown={isActive ? handleSurfacePointerDown : (event) => { event.stopPropagation(); clearCanvasSelection(); setActivePageId(page.id); }}
                    onPointerMove={isActive ? handlePointerMove : undefined}
                    onPointerUp={isActive ? endPointerGesture : undefined}
                    onPointerCancel={isActive ? endPointerGesture : undefined}
                    onLostPointerCapture={isActive ? endPointerGesture : undefined}
                  >
                    {page.backgroundAssetId && page.backgroundMime === "application/pdf" && backgroundUrl && <PdfPreview
                      sourceUrl={backgroundUrl}
                      page={page.backgroundPageNumber ?? 1}
                      label={workspace.notebookTemplates.find((item) => item.id === page.notebookTemplateId)?.name ?? "Notebook template"}
                      presentation="template"
                      onPageChange={() => undefined}
                      onPageCount={isActive ? (pageCount) => page.notebookTemplateId && updateTemplatePageCount(page.notebookTemplateId, pageCount) : undefined}
                    />}
                    {isActive ? <>{tool === "shape" && shapeType === "arrow" && pendingArrowStart && pendingArrowPoint && <PendingArrowPreview start={pendingArrowStart} end={pendingArrowPoint} />}{renderPageObjects()}</> : renderStaticPageObjects(page)}
                  </div>
                </div>;
              })}
            </div> : <div ref={notebookWrapRef} className="canvas-wrap" style={{ ["--zoom" as string]: notebookZoom / 100, ["--inverse-zoom" as string]: 100 / notebookZoom }}>
              <div
                ref={stageRef}
                data-testid="note-stage"
                className={`page-stage template-${activePage.template} tool-${tool} ${activePage.backgroundAssetId && activePage.backgroundMime === "image/png" ? "has-bitmap-template" : ""} ${colorTheme === "dark" && !activePage.backgroundAssetId ? "dark-page" : ""}`}
                style={{ backgroundImage: activePage.backgroundAssetId && activePage.backgroundMime !== "application/pdf" && assetUrls[activePage.backgroundAssetId] ? `url(${assetUrls[activePage.backgroundAssetId]})` : undefined, fontFamily: fontStack(activeNote.font), lineHeight: activeNote.lineHeight }}
                onPointerDown={handleSurfacePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endPointerGesture}
                onPointerCancel={endPointerGesture}
                onLostPointerCapture={endPointerGesture}
              >
                {activePage.backgroundAssetId && activePage.backgroundMime === "application/pdf" && assetUrls[activePage.backgroundAssetId] && <PdfPreview sourceUrl={assetUrls[activePage.backgroundAssetId]} page={activePage.backgroundPageNumber ?? 1} label={workspace.notebookTemplates.find((item) => item.id === activePage.notebookTemplateId)?.name ?? "Notebook template"} presentation="template" onPageChange={() => undefined} onPageCount={(pageCount) => activePage.notebookTemplateId && updateTemplatePageCount(activePage.notebookTemplateId, pageCount)} />}
                {tool === "shape" && shapeType === "arrow" && pendingArrowStart && pendingArrowPoint && <PendingArrowPreview start={pendingArrowStart} end={pendingArrowPoint} />}
                {renderPageObjects()}
              </div>
            </div>}
          </div>{activeNote.continuousPageScroll && <div
            data-testid="continuous-page-pull-indicator"
            className={`continuous-page-pull-indicator ${continuousPagePullNoteId === activeNote.id && continuousPagePullProgress > 0 ? "is-visible" : ""} ${continuousPagePullNoteId === activeNote.id && continuousPageCreated ? "is-created" : ""}`}
            style={{ ["--pull-progress" as string]: `${Math.round(continuousPagePullProgress * 360)}deg` }}
            aria-hidden={continuousPagePullNoteId !== activeNote.id || (continuousPagePullProgress === 0 && !continuousPageCreated)}
            aria-live="polite"
          ><span className="continuous-page-pull-ring"><Plus size={18} /></span><strong>{continuousPageCreated ? "New page added" : "Keep scrolling to add a page"}</strong></div>}</> : <div
            ref={canvasAreaRef}
            className={`editor-surface infinite-canvas-area tool-${tool} ${spaceDown ? "is-pannable" : ""}`}
            data-testid="note-stage"
            onPointerDown={handleSurfacePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerGesture}
            onPointerCancel={endPointerGesture}
            onLostPointerCapture={endPointerGesture}
          ><div className="canvas-world" style={{ transform: `translate(${activeNote.canvas.panX}px,${activeNote.canvas.panY}px) scale(${activeNote.canvas.zoom})`, fontFamily: fontStack(activeNote.font), lineHeight: activeNote.lineHeight }}>{tool === "shape" && shapeType === "arrow" && pendingArrowStart && pendingArrowPoint && <PendingArrowPreview start={pendingArrowStart} end={pendingArrowPoint} />}{renderPageObjects()}</div><div className="canvas-origin" style={{ left: activeNote.canvas.panX, top: activeNote.canvas.panY }} /></div>}

          <ZoomControls
            mode={activeNote.mode}
            value={zoomPercent}
            minimum={zoomMin}
            maximum={zoomMax}
            onZoomChange={updateZoomPercent}
            onActualSize={() => updateZoomPercent(100)}
            onFit={activeNote.mode === "canvas" ? fitCanvasContent : fitNotebookPage}
          />
          {activeNote.mode === "notebook" && <div ref={filmstripRef} className={`page-filmstrip ui-chrome ${filmstripNear ? "is-proximity-visible" : ""}`} aria-label="Notebook pages">
            <div ref={filmstripPagesRef} className="filmstrip-pages">{activeNote.pages.map((page, index) => <div className={`filmstrip-page ${page.id === activePage.id ? "active" : ""}`} key={page.id} draggable onDragStart={() => setDraggedPageId(page.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (draggedPageId) updateNote(activeNote.id, (note) => reorderPage(note, draggedPageId, index)); setDraggedPageId(null); }}><button data-testid={`filmstrip-page-${page.id}`} aria-label={`Open ${page.title}`} aria-current={page.id === activePage.id ? "page" : undefined} onClick={() => openNotebookPage(page.id)}><span className={`filmstrip-preview template-${page.template} ${colorTheme === "dark" && !page.backgroundAssetId ? "dark-page" : ""}`}><strong>{stripHtml(page.blocks.find((block) => block.kind === "title")?.html ?? page.title)}</strong><i /><i /><i />{!!page.attachments.length && <ImageIcon size={11} />}</span><small>{index + 1}</small></button><span className="filmstrip-actions"><button aria-label={`Duplicate ${page.title}`} onClick={() => duplicatePage(page.id)}><Copy size={11} /></button><button aria-label={`Delete ${page.title}`} onClick={() => removePage(page.id)}><Trash2 size={11} /></button></span></div>)}</div>
            <div ref={filmstripNavigationRef} className="filmstrip-navigation"><span className="filmstrip-position" aria-label="Notebook page position">Page {activeNote.pages.findIndex((page) => page.id === activePage.id) + 1} of {activeNote.pages.length}</span><button aria-label="Previous notebook page" disabled={activeNote.pages[0].id === activePage.id} onClick={() => { const index = activeNote.pages.findIndex((page) => page.id === activePage.id); if (index > 0) openNotebookPage(activeNote.pages[index - 1].id); }}><ChevronLeft size={16} /></button><button aria-label="Next notebook page" disabled={activeNote.pages.at(-1)?.id === activePage.id} onClick={() => { const index = activeNote.pages.findIndex((page) => page.id === activePage.id); if (index < activeNote.pages.length - 1) openNotebookPage(activeNote.pages[index + 1].id); }}><ChevronRight size={16} /></button><button data-testid="filmstrip-new-page" aria-label="Add page" onClick={addPage}><Plus size={16} /></button></div>
          </div>}
          </>}
        </section>}

        {!fileSystemOpen && !globalSurfaceOpen && rightOpen && <aside ref={inspectorRef} id="page-settings-panel" className={`right-panel ui-chrome ${writingLayoutsOpen ? "writing-layouts-inspector" : ""}`} aria-label={writingLayoutsOpen ? "Writing layouts" : "Page settings"}>
          {writingLayoutsOpen ? <>
            <div className="writing-layouts-inspector-header">
              <button className="writing-layouts-back" aria-label="Back to Page settings" onClick={() => { setSavedLayoutChooserOpen(false); setWritingLayoutsOpen(false); }}><ArrowLeft size={16} /><span>Page settings</span></button>
              <div><span className="eyebrow">{activeNote.title}</span><h2>Writing layouts</h2><p>{noteLayouts.length} saved for pages in this note</p></div>
              <details className="writing-layout-create writing-layout-create-prominent">
                <summary><Plus size={14} />New layout<ChevronDown size={13} /></summary>
                <div className="writing-layout-create-menu" role="menu">
                  <button role="menuitem" aria-label="Suggest from template" onClick={() => setSuggestionFormatDialogOpen(true)} disabled={!!templateAnalysis}><Sparkles size={15} /><span><strong>Suggest from template</strong><small>Detect fields, then review them in Design.</small></span></button>
                  <button role="menuitem" aria-label="Draw fields" onClick={() => openLayoutDesigner()}><BoxSelect size={15} /><span><strong>Draw fields</strong><small>Open a blank layout in the Studio.</small></span></button>
                  <button role="menuitem" aria-label="Start from saved layout" onClick={() => { if (!noteLayouts.length) { setToast("Save a layout before starting from one."); return; } setSavedLayoutChooserOpen(true); }}><CopyPlus size={15} /><span><strong>Start from saved layout</strong><small>Choose a saved layout to make an editable copy.</small></span></button>
                  {savedLayoutChooserOpen && <div className="writing-layout-saved-chooser" role="menu" aria-label="Choose saved layout">{noteLayouts.map((layout) => <button key={layout.id} role="menuitem" aria-label={`Start from saved layout ${layout.name}`} onClick={() => startFromSavedLayout(layout)}><FileText size={14} /><span>{layout.name}</span><ChevronRight size={13} /></button>)}</div>}
                </div>
              </details>
            </div>
            <div className="inspector-scroll writing-layouts-overview">
              {noteLayouts.length ? <div className="writing-layout-library writing-layout-library-overview">
                {noteLayouts.map((layout) => {
                  const previewPage = layoutHasSourcePage(layout, activePage) ? activePage : activeNote.pages.find((page) => layoutHasSourcePage(layout, page)) ?? activePage;
                  const fields = fieldsForPage(layout, previewPage).map(({ field }) => field);
                  const previewBackground = previewPage.backgroundAssetId && previewPage.backgroundMime !== "application/pdf" ? assetUrls[previewPage.backgroundAssetId] : undefined;
                  const isCurrentPageLayout = layoutHasSourcePage(layout, activePage);
                  const isAppliedToCurrentPage = activePage.blocks.some((block) => block.templateField?.layoutId === layout.id);
                  return <article className={`writing-layout-card writing-layout-card-overview ${isCurrentPageLayout ? "is-current" : ""} ${isAppliedToCurrentPage ? "is-applied" : ""}`} key={layout.id}>
                    <div className={`writing-layout-card-preview writing-layout-card-preview-large template-${previewPage.template}`} style={{ backgroundImage: previewBackground ? `url(${previewBackground})` : undefined }} aria-label={`Preview of ${layout.name}`}>
                      {fields.slice(0, 22).map((field) => <i key={field.id} style={{ left: `${field.rect.x / 8.2}%`, top: `${field.rect.y / 10.6}%`, width: `${field.rect.width / 8.2}%`, height: `${Math.max(2, field.rect.height / 10.6)}%` }} />)}
                    </div>
                    <div className="writing-layout-card-content"><div className="writing-layout-card-copy"><strong>{layout.name}</strong><small>{fields.length} field{fields.length === 1 ? "" : "s"} · {layout.pages.length} source page{layout.pages.length === 1 ? "" : "s"}</small>{layout.instantiateOnNewPage && <span>Applies to new matching pages</span>}</div><div className="writing-layout-card-menu-wrap"><button className="icon" title="More layout actions" aria-label={`More actions for ${layout.name}`} aria-expanded={writingLayoutMenuOpen === layout.id} onClick={() => setWritingLayoutMenuOpen((current) => current === layout.id ? null : layout.id)}><MoreHorizontal size={16} /></button>{writingLayoutMenuOpen === layout.id && <div className="writing-layout-card-menu" role="menu"><button role="menuitem" onClick={() => { setWritingLayoutMenuOpen(null); const duplicate = saveTemplateLayout(workspace, { ...structuredClone(layout), id: undefined, name: `${layout.name} copy`, instantiateOnNewPage: false }); applyWorkspace(() => duplicate.workspace); setToast(`Writing layout “${duplicate.layout.name}” duplicated`); }}><Copy size={14} />Duplicate</button><button role="menuitem" className="danger" onClick={() => { setWritingLayoutMenuOpen(null); const linkedInstances = workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks.filter((block) => block.templateField?.layoutId === layout.id))).length; if (!window.confirm(`Delete “${layout.name}”? ${linkedInstances} linked instance${linkedInstances === 1 ? "" : "s"} will be reviewed. Empty unchanged fields are removed; authored or customized fields remain ordinary text boxes.`)) return; const reviewed = detachOrRemoveMissingLayoutFields(workspace, layout.id, layout.pages.flatMap((entry) => entry.fields.map((field) => field.id)), true); applyWorkspace(() => deleteTemplateLayout(reviewed, layout.id)); setToast(`Writing layout “${layout.name}” deleted; protected text was preserved.`); }}><Trash2 size={14} />Delete</button></div>}</div></div>
                    <footer className="writing-layout-card-actions"><button aria-label={`Edit ${layout.name}`} onClick={() => openLayoutFromLibrary(layout, "edit")}><PenLine size={14} />Edit</button><button className="primary" aria-label={`Apply ${layout.name}`} onClick={() => openLayoutFromLibrary(layout, "apply")}><CheckCircle2 size={14} />Apply</button></footer>
                  </article>;
                })}
              </div> : <div className="writing-layout-empty"><BoxSelect size={18} /><strong>No layouts for this note yet</strong><small>Suggest fields or draw a layout to make one reusable across matching pages.</small></div>}
            </div>
          </> : <>
          <div className="inspector-tabs">
            <div className="inspector-tablist" role="tablist" aria-label="Inspector">
              {(["references", "properties"] as InspectorTab[]).map((tab) => <button key={tab} role="tab" aria-selected={inspectorTab === tab} className={inspectorTab === tab ? "active" : ""} onClick={() => setInspectorTab(tab)}>{tab === "references" ? "Connections" : "Properties"}</button>)}
            </div>
            <button aria-label="Close inspector" onClick={() => setRightOpen(false)}><X size={16} /></button>
          </div>
          <div className="inspector-scroll">
            {inspectorTab === "references" && <>
              {openedFile && <section className="inspector-section file-connection-context" aria-label={`Connections for ${openedFile.name}`}><div className="inspector-heading"><span>File</span></div><strong>{openedFile.name}</strong><small>Connections created from this file</small></section>}
              <section className="inspector-section"><div className="inspector-heading"><span>Linked from</span><small>{incomingLinks.length}</small></div>{incomingLinks.length ? incomingLinks.map((link) => { const source = workspace.notes.find((note) => note.id === link.source.noteId); return <div className="connection-row reference-connection" key={link.id}><button className="reference-card" onPointerDown={(event) => beginLinkPress(link.source, { x: event.clientX, y: event.clientY }, link)} onPointerUp={endLinkPress} onPointerCancel={endLinkPress} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); previewLink(link.source, link); } }} onClick={() => activateLink(link.source, link)}><div><FileText size={15} /><span>{source?.title ?? "Missing source"}</span></div><p>{link.context}</p><small>{link.source.kind}<ArrowRight size={12} /></small></button><button className="connection-unlink" aria-label={`Remove incoming link from ${source?.title ?? "missing source"}`} title="Remove link only" onClick={() => unlink(link.id)}><X size={13} /></button></div>; }) : <div className="empty-references"><Link2 size={19} /><p>No material points here yet.</p><span>Select an object or text and press ⌘K.</span></div>}</section>
              {!openedFile && noteOutgoingLinks.length > 0 && <section className="inspector-section" aria-label={`Links from ${documentKind(activeNote)} ${activeNote.title}`}><div className="inspector-heading"><span>Links from this {documentKind(activeNote)}</span><small>{noteOutgoingLinks.length}</small></div>{noteOutgoingLinks.map(renderOutgoingConnection)}</section>}
              <section className="inspector-section"><div className="inspector-heading"><span>{openedFile ? "Links from this file" : "Links on this page"}</span><small>{outgoingLinks.length}</small></div>{outgoingLinks.map(renderOutgoingConnection)}</section>
              {!openedFile && <section className="inspector-section" aria-label={`Connections across ${documentKind(activeNote)} ${activeNote.title}`}><div className="inspector-heading"><span>Connections across this {documentKind(activeNote)}</span><small>{otherNotebookConnections.length}</small></div>{otherNotebookConnections.length ? otherNotebookConnections.map(renderNotebookConnection) : <div className="empty-references"><Link2 size={19} /><p>No connections on other pages yet.</p><span>Current page and whole-item links remain above so each connection is listed once.</span></div>}</section>}
            </>}
            {inspectorTab === "properties" && <>
              <section className="inspector-section settings-section"><div className="inspector-heading"><span>{documentKindTitle(activeNote)}</span></div><label>Folder<select value={activeNote.folderId} onChange={(event) => applyWorkspace((current) => moveNote(current, activeNote.id, event.target.value))}>{workspace.folders.map((folder) => <option key={folder.id} value={folder.id}>{getFolderName(workspace, folder.id)}</option>)}</select></label><label>Note name<input key={`${activeNote.id}:${activeNote.title}`} defaultValue={activeNote.title} onBlur={(event) => commitNoteName(event.currentTarget)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} /></label><label>Page name<input value={activePage.title} onChange={(event) => updatePage((page) => renamePage(page, event.target.value))} /></label><label>Template<select value={activePage.template} onChange={(event) => updatePage((page) => ({ ...page, template: event.target.value as PageTemplate, backgroundAssetId: undefined }))}><option value="plain">Plain</option><option value="ruled">Ruled</option><option value="grid">Grid</option><option value="dots">Dotted</option></select></label><label className="page-wrap-toggle"><input type="checkbox" checked={activePage.wrapTextAroundImages === true} onChange={(event) => updatePage((page) => ({ ...page, wrapTextAroundImages: event.target.checked }))} /><span><strong>Wrap text around images on this page</strong><small>Image-only obstacles; narrow columns flow below.</small></span></label><button className="secondary-action" onClick={() => templateInput.current?.click()}><ImageIcon size={15} />Use image as template</button>{activePage.backgroundAssetId && <button className="remove-background" onClick={() => updatePage((page) => ({ ...page, backgroundAssetId: undefined }))}><Trash2 size={14} />Remove custom template</button>}</section>
              {activeNote.mode === "notebook" && <section className="inspector-section settings-section page-flow-settings" aria-label="Page flow"><div className="inspector-heading"><span>Page flow</span></div><label className="page-wrap-toggle"><input type="checkbox" checked={activeNote.continuousPageScroll === true} onChange={(event) => updateNote(activeNote.id, (note) => ({ ...note, continuousPageScroll: event.target.checked }))} /><span><strong>Infinite scroll through pages</strong><small>Show every page in one continuous view while keeping visible page breaks.</small></span></label></section>}
              {activeNote.mode === "notebook" && <section className="inspector-section settings-section note-export-settings" aria-label="Export note"><div className="inspector-heading"><span>Export</span></div><button className="secondary-action" disabled={!!pdfExportNote} onClick={exportNoteAsPdf}><Download size={15} />{pdfExportNote ? "Preparing PDF…" : "Export note as PDF"}</button><small>Opens the print dialog with one PDF page for each notebook page.</small></section>}
              <section className="inspector-section writing-layouts-section" aria-label="Writing layouts">
                <div className="inspector-heading"><span>Writing layouts</span><small>{noteLayouts.length} saved</small></div>
                <button className="writing-layouts-entry" aria-label="Writing layouts" onClick={() => setWritingLayoutsOpen(true)}><span><strong>Open layout library</strong><small>Review layouts across this note’s {activeNote.pages.length} pages</small></span><ChevronRight size={15} /></button>
                <details className="writing-layout-create">
                  <summary><Plus size={14} />New layout<ChevronDown size={13} /></summary>
                  <div className="writing-layout-create-menu">
                    <button aria-label="Suggest fields" onClick={() => setSuggestionFormatDialogOpen(true)} disabled={!!templateAnalysis}><Sparkles size={15} /><span><strong>Suggest from template</strong><small>Detect fields, then review them in Design.</small></span></button>
                    <button aria-label="Design layout" onClick={() => openLayoutDesigner()}><BoxSelect size={15} /><span><strong>Draw fields</strong><small>Open a blank layout in the Studio.</small></span></button>
                    <button aria-label="Start from saved layout" onClick={() => { const source = noteLayouts[0]; if (!source) { setToast("Save a layout before starting from one."); return; } const duplicate = saveTemplateLayout(workspace, { ...structuredClone(source), id: undefined, name: `${source.name} copy`, instantiateOnNewPage: false }); applyWorkspace(() => duplicate.workspace); openLayoutFromLibrary(duplicate.layout, "edit"); }}><CopyPlus size={15} /><span><strong>Start from saved layout</strong><small>Make an editable copy of an existing layout.</small></span></button>
                  </div>
                </details>
                {matchingLayouts.length ? <div className="writing-layout-library">{matchingLayouts.map((layout) => {
                  const fields = layout.pages.flatMap((entry) => entry.fields);
                  return <article className="writing-layout-card" key={layout.id}>
                    <div className={`writing-layout-card-preview template-${activePage.template}`} style={{ backgroundImage: activePage.backgroundAssetId && activePage.backgroundMime !== "application/pdf" && assetUrls[activePage.backgroundAssetId] ? `url(${assetUrls[activePage.backgroundAssetId]})` : undefined }} aria-hidden="true">
                      {fields.slice(0, 14).map((field) => <i key={field.id} style={{ left: `${field.rect.x / 8.2}%`, top: `${field.rect.y / 10.6}%`, width: `${field.rect.width / 8.2}%`, height: `${Math.max(2, field.rect.height / 10.6)}%` }} />)}
                    </div>
                    <div className="writing-layout-card-copy"><strong>{layout.name}</strong><small>{fields.length} field{fields.length === 1 ? "" : "s"} · {layout.pages.length} source page{layout.pages.length === 1 ? "" : "s"}</small>{layout.instantiateOnNewPage && <span>Applies to new matching pages</span>}</div>
                    <div className="writing-layout-card-actions"><button aria-label={`Edit ${layout.name}`} onClick={() => openLayoutFromLibrary(layout, "edit")}>Edit</button><button className="icon" title="Duplicate" aria-label={`Duplicate ${layout.name}`} onClick={() => saveWritingLayout({ id: undefined, name: `${layout.name} copy`, target: structuredClone(layout.target), pages: structuredClone(layout.pages), instantiateOnNewPage: false })}><Copy size={11} /></button><button className="primary" aria-label="Apply layout" onClick={() => openLayoutApplyDialog(layout.id)}>Apply</button></div>
                  </article>;
                })}</div> : <div className="writing-layout-empty"><BoxSelect size={18} /><strong>No layouts for this template</strong><small>Suggest fields or draw a layout to make this page reusable.</small></div>}
                <small>Layouts stay local and preserve authored text when reapplied.</small>
              </section>
              {selected && selectedTransform && <section className="inspector-section transform-properties"><div className="inspector-heading"><span>Selected {selected.kind}</span></div>{(["x", "y", "width", "height", "rotation"] as const).map((key) => <label key={key}>{key[0].toUpperCase() + key.slice(1)}<input type="number" value={Math.round(selectedTransform[key])} onChange={(event) => updateSelectedTransform(selected, { [key]: Number(event.target.value) }, true)} /></label>)}</section>}
              <section className="inspector-section local-card"><div className="local-icon"><Sparkles size={18} /></div><div><strong>Durable and local</strong><p>Notes and canvases use IndexedDB; attachments are separate blobs. Export a .lattice file for backup or transfer.</p></div></section>
            </>}
          </div>
          </>}
        </aside>}
      </div>

      {pdfExportNote && <section ref={pdfExportRef} className="note-pdf-export" aria-hidden="true">
        {pdfExportNote.pages.map((page) => {
          const backgroundUrl = page.backgroundAssetId ? assetUrls[page.backgroundAssetId] : undefined;
          return <article
            key={page.id}
            className={`note-pdf-page page-stage template-${page.template} ${page.backgroundAssetId && page.backgroundMime === "image/png" ? "has-bitmap-template" : ""} ${colorTheme === "dark" && !page.backgroundAssetId ? "dark-page" : ""}`}
            style={{ backgroundImage: page.backgroundAssetId && page.backgroundMime !== "application/pdf" && backgroundUrl ? `url(${backgroundUrl})` : undefined, fontFamily: fontStack(pdfExportNote.font), lineHeight: pdfExportNote.lineHeight }}
          >
            {page.backgroundAssetId && page.backgroundMime === "application/pdf" && backgroundUrl && <PdfPreview sourceUrl={backgroundUrl} page={page.backgroundPageNumber ?? 1} label={workspace.notebookTemplates.find((item) => item.id === page.notebookTemplateId)?.name ?? "Notebook template"} presentation="template" onPageChange={() => undefined} />}
            {renderStaticPageObjects(page, pdfExportNote, true)}
          </article>;
        })}
      </section>}

      {!fileSystemOpen && <footer className={`bottom-navigation ui-chrome ${navigationTraceOpen ? "trace-open" : ""} ${sidebarShown ? "workspace-sheet-open" : ""} ${workspaceMenuOpen ? "menu-open" : ""} ${directoryMenuCollision ? "menu-collision" : ""}`} aria-label="File path and navigation">
        <div ref={navigationClusterRef} className="navigation-cluster">
        <div className="bottom-history" aria-label="Navigation history">
          <button data-testid="back-button" className="history-bauble" aria-label="Back" title="Back" disabled={historyIndex === 0} onClick={() => moveNavigationHistory(-1)}><ArrowLeft size={16} /><span>Back</span></button>
          <button data-testid="forward-button" className="history-bauble" aria-label="Forward" title="Forward" disabled={historyIndex >= navHistory.length - 1} onClick={() => moveNavigationHistory(1)}><span>Forward</span><ArrowRight size={16} /></button>
        </div>
        <nav className="breadcrumbs has-navigation-trace" aria-label="Current location">
          <button onClick={() => openDashboard()}>{workspace.title}</button><ChevronRight size={14} />
          {dashboardOpen ? <button className="current-crumb" onClick={() => openDashboard()}>Dashboard</button> : referencesMapOpen ? <button className="current-crumb" onClick={() => openReferencesMap(false)}>References</button> : <>
            {path.map((folder) => <span className="crumb-part" key={folder.id}><button onClick={() => openFileSystem(folder.id)}>{folder.name}</button><ChevronRight size={14} /></span>)}
            {immediatePredecessor?.kind === "note" && immediatePredecessor.canonicalId !== `note:${activeNote.id}` && <span className="crumb-part linked-path-crumb" data-testid="immediate-trail-predecessor"><button className="linked-path-button" title={`Open ${immediatePredecessor.label}`} onClick={() => navigateTo(immediatePredecessor.canonicalId.replace(/^note:/, ""), immediatePredecessor.pageId)}><Link2 size={11} /><span>{immediatePredecessor.label}</span></button><ChevronRight size={14} /></span>}
            <span className="current-crumb">{activeNote.title}</span><ChevronRight size={14} /><span className="page-crumb" aria-label={`Current page: ${activePage.title}`}>{directoryPageLabel}</span>
            <button ref={navigationTraceButtonRef} className="navigation-trace-trigger" aria-label={linkPathTriggerLabel} aria-haspopup="dialog" aria-expanded={navigationTraceOpen} aria-controls="navigation-trace-popover" title="Show current path" onClick={(event) => { setNavigationTraceOpenedByKeyboard(event.detail === 0); setNavigationTraceOpen((open) => !open); }}><ListTree size={13} /></button>
          </>}
        </nav>
        {navigationTraceOpen && <PathWeaveDialog
          open
          currentLabel={activeNote.title}
          activeTrace={activeTraceForView}
          openedByKeyboard={navigationTraceOpenedByKeyboard}
          onNavigateStation={(station) => {
            if (station.canonicalId.startsWith("note:")) navigateTo(station.canonicalId.replace(/^note:/, ""), station.pageId);
            else if (station.kind === "folder") openFileSystem(station.canonicalId.replace(/^folder:/, ""), null, true, "all", true);
            else if (station.kind === "file") openFileSystem(station.location.at(-1)?.id ?? null, { kind: "file", id: station.canonicalId.replace(/^file:/, "") }, true, "files", true);
          }}
          onNavigateLocation={(station) => {
            const folderId = station.location.at(-1)?.id ?? null;
            if (folderId) openFileSystem(folderId, null, true, "all", true);
          }}
          onClose={() => { setNavigationTraceOpen(false); setNavigationTraceOpenedByKeyboard(false); navigationTraceButtonRef.current?.focus(); }}
          popoverRef={navigationTracePopoverRef}
          listRef={navigationTraceListRef}
        />}
        </div>
      </footer>}

      {layoutDesigner && <TemplateLayoutDesigner
        page={activePage}
        sourcePageCount={sourcePageCount}
        backgroundUrl={activePage.backgroundAssetId ? assetUrls[activePage.backgroundAssetId] : undefined}
        initial={layoutDesigner.layout}
        suggestionsBySourcePage={layoutDesigner.suggestionsBySourcePage}
        guidesBySourcePage={layoutDesigner.guidesBySourcePage}
        onSave={saveWritingLayout}
        onApply={(draft) => saveWritingLayout(draft, "apply")}
        onDelete={(layoutId) => {
          const layout = workspace.templateLayouts.find((item) => item.id === layoutId);
          if (!layout) return;
          const linkedInstances = workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks.filter((block) => block.templateField?.layoutId === layoutId))).length;
          if (!window.confirm(`Delete “${layout.name}”? ${linkedInstances} linked instance${linkedInstances === 1 ? "" : "s"} will be reviewed. Empty unchanged fields are removed; authored or customized fields remain as ordinary text boxes.`)) return;
          const reviewed = detachOrRemoveMissingLayoutFields(workspace, layoutId, layout.pages.flatMap((entry) => entry.fields.map((field) => field.id)), true);
          applyWorkspace(() => deleteTemplateLayout(reviewed, layoutId));
          setLayoutDesigner(null);
          setToast(`Writing layout “${layout.name}” deleted; protected text was preserved.`);
        }}
        onClose={() => setLayoutDesigner(null)}
      />}

      {templateAnalysis && <div className="modal-backdrop template-analysis-backdrop" role="presentation">
        <section className="template-analysis-progress" role="dialog" aria-modal="true" aria-labelledby="template-analysis-title">
          <Sparkles size={21} /><div><span className="eyebrow">Local template analysis</span><h2 id="template-analysis-title">Reviewing source page {Math.min(templateAnalysis.completed + 1, templateAnalysis.total)} of {templateAnalysis.total}</h2><p>PDF widgets, text, vector rules, and raster pixels stay on this device. Nothing is written until you save a reviewed layout.</p><progress value={templateAnalysis.progress} max="1" /><small>{Math.round(templateAnalysis.progress * 100)}% complete</small></div><button onClick={() => templateAnalysis.controller.abort()}>Cancel analysis</button>
        </section>
      </div>}

      {suggestionFormatDialogOpen && <div className="modal-backdrop" role="presentation" onMouseDown={() => setSuggestionFormatDialogOpen(false)}>
        <section className="layout-apply-dialog suggestion-format-dialog" role="dialog" aria-modal="true" aria-labelledby="suggestion-format-title" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><span className="eyebrow">Local template analysis</span><h2 id="suggestion-format-title">Choose a suggestion format</h2><p>The same detected geometry can become separate inputs or natural multiline writing regions.</p></div><button aria-label="Close suggestion format" onClick={() => setSuggestionFormatDialogOpen(false)}><X size={16} /></button></header>
          <button type="button" className="suggestion-format-option" onClick={() => { setSuggestionFormatDialogOpen(false); void suggestWritingFields("individual"); }}><Rows3 size={20} /><span><strong>Individual fields</strong><small>One single-line field per detected row. Best for forms, checklists, and tabbed entry.</small></span><ChevronRight size={16} /></button>
          <button type="button" className="suggestion-format-option" onClick={() => { setSuggestionFormatDialogOpen(false); void suggestWritingFields("text-blocks"); }}><Type size={20} /><span><strong>Text blocks</strong><small>Merge stable repeated rows. Enter advances using the template’s measured line spacing.</small></span><ChevronRight size={16} /></button>
        </section>
      </div>}

      {layoutApplyDialog && selectedApplyLayout && <div className="template-layout-backdrop layout-apply-studio-backdrop" role="presentation" onMouseDown={() => setLayoutApplyDialog(null)}>
        <section className="layout-apply-studio" role="dialog" aria-modal="true" aria-label="Apply writing layout" onMouseDown={(event) => event.stopPropagation()}>
          <header className="layout-studio-header">
            <div><span className="eyebrow">Writing layout</span><h2 id="layout-apply-title">Writing Layout Studio</h2><p>Preview the result, choose its scope, and apply without overwriting authored text.</p></div>
            <nav className="layout-studio-tabs" aria-label="Writing layout workflow"><button onClick={() => { setLayoutApplyDialog(null); openLayoutDesigner(selectedApplyLayout); }}>Design</button><button className="active" aria-current="step">Apply</button></nav>
            <button aria-label="Close apply layout" onClick={() => setLayoutApplyDialog(null)}><X size={17} /></button>
          </header>
          <div className="layout-apply-studio-body">
            <section className="layout-apply-preview" aria-label="Layout preview">
              <div className="layout-apply-preview-heading"><div><span>Preview</span><strong>{selectedApplyLayout.name}</strong></div><small><Eye size={13} />{layoutApplyDialog.sampleWriting ? "Sample writing is temporary" : "Field labels shown for reference"}</small></div>
              <div className="layout-apply-page-shell">
                <div className={`page-stage layout-apply-preview-page template-${activePage.template} ${activePage.backgroundAssetId && activePage.backgroundMime === "image/png" ? "has-bitmap-template" : ""}`} style={{ ["--zoom" as string]: .5, backgroundImage: activePage.backgroundAssetId && activePage.backgroundMime !== "application/pdf" && assetUrls[activePage.backgroundAssetId] ? `url(${assetUrls[activePage.backgroundAssetId]})` : undefined }}>
                  {activePage.backgroundAssetId && activePage.backgroundMime === "application/pdf" && assetUrls[activePage.backgroundAssetId] && <PdfPreview sourceUrl={assetUrls[activePage.backgroundAssetId]} page={activePage.backgroundPageNumber ?? 1} label={activeNotebookTemplate?.name ?? "Notebook template"} presentation="template" onPageChange={() => undefined} />}
                  {layoutApplyPreviewFields.map((field, index) => <div key={field.id} className={`layout-apply-sample-field ${layoutApplyDialog.sampleWriting ? "has-sample" : ""}`} style={{ left: field.rect.x, top: field.rect.y, width: field.rect.width, height: field.rect.height, transform: `rotate(${field.rotation}deg)`, fontFamily: fontStack(field.fontFamily ?? activeNote.font), fontSize: field.fontSize, lineHeight: field.lineHeight, color: field.color, textAlign: field.textAlign, paddingTop: field.padding.top, paddingRight: field.padding.right, paddingBottom: field.padding.bottom, paddingLeft: field.padding.left, justifyContent: field.verticalAlign === "middle" ? "center" : field.verticalAlign === "bottom" ? "end" : "start" } as CSSProperties}>{layoutApplyDialog.sampleWriting ? sampleWritingForField(field, index, layoutApplyDialog.sampleStyle).map((line, lineIndex) => <span key={lineIndex}>{line}</span>) : <span>{field.name}</span>}</div>)}
                </div>
              </div>
            </section>
            <aside className="layout-apply-controls">
              <label className="layout-apply-layout-picker">Layout<select value={layoutApplyDialog.layoutId} onChange={(event) => setLayoutApplyDialog((current) => current ? { ...current, layoutId: event.target.value } : current)}>{matchingLayouts.map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}</select></label>
              <fieldset className="layout-apply-scope"><legend>Preview on pages</legend><label><input type="radio" aria-label="Current page" checked={layoutApplyDialog.scope === "current"} onChange={() => setLayoutApplyDialog((current) => current ? { ...current, scope: "current", pageIds: [activePage.id] } : current)} /><span><strong>Current page</strong><small>Only {activePage.title}</small></span></label><label><input type="radio" aria-label="Selected pages" checked={layoutApplyDialog.scope === "selected"} onChange={() => setLayoutApplyDialog((current) => current ? { ...current, scope: "selected", pageIds: current.pageIds.length ? current.pageIds : [activePage.id] } : current)} /><span><strong>Selected pages</strong><small>Choose pages in this notebook</small></span></label><label><input type="radio" aria-label="All matching pages" checked={layoutApplyDialog.scope === "matching"} onChange={() => setLayoutApplyDialog((current) => current ? { ...current, scope: "matching" } : current)} /><span><strong>All matching pages</strong><small>Across the workspace</small></span></label></fieldset>
            {layoutApplyDialog.scope === "selected" && <div className="layout-apply-pages">{activeNote.pages.filter((page) => layoutHasSourcePage(selectedApplyLayout, page)).map((page) => <label key={page.id}><input type="checkbox" checked={layoutApplyDialog.pageIds.includes(page.id)} onChange={(event) => setLayoutApplyDialog((current) => current ? { ...current, pageIds: event.target.checked ? [...current.pageIds, page.id] : current.pageIds.filter((id) => id !== page.id) } : current)} />{page.title}</label>)}</div>}
              <section className="layout-sample-writing-control"><div><span><strong>Sample writing</strong><small>Check alignment before applying</small></span><button role="switch" aria-checked={layoutApplyDialog.sampleWriting} aria-label="Sample writing" onClick={() => setLayoutApplyDialog((current) => current ? { ...current, sampleWriting: !current.sampleWriting } : current)}><i /></button></div>{layoutApplyDialog.sampleWriting && <label>Preview content<select aria-label="Sample writing style" value={layoutApplyDialog.sampleStyle} onChange={(event) => setLayoutApplyDialog((current) => current ? { ...current, sampleStyle: event.target.value as LayoutSampleStyle } : current)}><option value="notes">Everyday notes</option><option value="lorem">Lorem ipsum</option><option value="labels">Field labels</option></select></label>}{layoutApplyDialog.sampleWriting && <p><Info size={13} />Preview text will not be saved when you apply.</p>}</section>
              <section className="layout-apply-impact" aria-label="Impact on pages"><span>Impact on pages</span><strong>{layoutApplyPreviewReport?.pageIds.length ?? 0} page{layoutApplyPreviewReport?.pageIds.length === 1 ? "" : "s"} matched</strong><ul><li><Plus size={14} />{layoutApplyPreviewReport?.created ?? 0} field{layoutApplyPreviewReport?.created === 1 ? "" : "s"} will be added</li><li><CheckCircle2 size={14} />{layoutApplyPreviewReport?.synchronized ?? 0} empty field{layoutApplyPreviewReport?.synchronized === 1 ? "" : "s"} will be updated</li><li><CheckCircle2 size={14} />{layoutApplyPreviewReport?.preserved ?? 0} existing box{layoutApplyPreviewReport?.preserved === 1 ? "" : "es"} preserved</li></ul></section>
            </aside>
          </div>
          <footer className="layout-apply-studio-footer"><button onClick={() => setLayoutApplyDialog(null)}>Cancel</button><button onClick={() => { setLayoutApplyDialog(null); openLayoutDesigner(selectedApplyLayout); }}>Back to Design</button><button className="primary" disabled={layoutApplyDialog.scope === "selected" && !layoutApplyDialog.pageIds.length} onClick={applySelectedLayout}>Apply safely</button></footer>
        </section>
      </div>}

      {linkPeek && linkPeekContent && <aside
        ref={linkPeekRef}
        className={`link-peek ${linkPeek.pinned ? "is-pinned" : ""} ${linkPeekExpanded ? "is-expanded" : ""} ${linkPeekFrame ? "is-custom-sized" : ""}`}
        style={linkPeekFrame ? { width: linkPeekFrame.width, height: linkPeekFrame.height, right: linkPeekFrame.right, bottom: linkPeekFrame.bottom } : undefined}
        role={linkPeek.pinned ? "dialog" : "status"}
        aria-label={`Link preview: ${linkPeekContent.title}`}
      >
        <button type="button" className="link-peek-resize-handle" aria-label="Resize link preview" title="Drag to resize preview" onPointerDown={beginLinkPeekResize} onPointerUp={endLinkPeekResize} onPointerCancel={endLinkPeekResize}><MoveDiagonal2 size={14} /></button>
        <header><span><Link2 size={14} />Focus preview</span><span className="link-peek-header-actions"><small>{linkPeekContent.type}</small><button aria-label={linkPeekExpanded ? "Restore link preview size" : "Expand link preview"} onClick={() => { setLinkPeekFrame(null); setLinkPeekExpanded((expanded) => !expanded); }}>{linkPeekExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button></span></header>
        <div className="link-peek-media-shell">
          <div ref={linkPeekMediaRef} className="link-peek-media" onWheel={handleLinkPeekWheel}>
            <div className="link-peek-viewport" style={{ width: `${linkPeekViewport.zoom * 100}%`, height: `${linkPeekViewport.zoom * 100}%`, marginInline: linkPeekViewport.zoom <= 1 ? "auto" : 0 }}>
              {linkPeekContent.preview
                ? linkPeekContent.preview.kind === "pdf" ? <PdfPreview sourceUrl={linkPeekContent.preview.url} page={linkPeekContent.preview.page ?? 1} label={linkPeekContent.preview.label} presentation="peek" onPageChange={() => undefined} /> : <div className="link-peek-image" role="img" aria-label={`Preview of ${linkPeekContent.preview.label}`} style={{ backgroundImage: `url(${linkPeekContent.preview.url})` }} />
                : <ModelFocusPreview workspace={workspace} target={linkPeek.target} assetUrls={assetUrls} label={linkPeekContent.title} darkMode={colorTheme === "dark"} />}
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
          <button onClick={() => { suppressNextLinkActivationRef.current = false; activateLink(linkPeek.target, linkPeek.authoredLink); }}>Open <ArrowUpRight size={14} /></button>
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
            <div className="modal-search"><Search size={16} /><input autoFocus value={linkSearch} onChange={(event) => setLinkSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && webLinkTarget) { event.preventDefault(); chooseLinkTarget(webLinkTarget); } }} placeholder="Search notes, canvases, and pages, or enter a web link" /></div>
            <div className="link-targets">
              {webLinkTarget && <button className="web-link-target" aria-label={`Link to web address ${webLinkTarget.detail}`} onClick={() => chooseLinkTarget(webLinkTarget)}><Globe2 size={17} /><span><strong>{webLinkTarget.label}</strong><small>Web link · {webLinkTarget.detail}</small></span><ArrowUpRight size={15} /></button>}
              {linkTargets.map((target) => <button key={`${target.ref.kind}-${target.ref.id}`} onClick={() => chooseLinkTarget(target)}>{target.ref.kind === "folder" ? <Folder size={17} /> : target.ref.kind === "image" ? <ImageIcon size={17} /> : <FileText size={17} />}<span><strong>{target.label}</strong><small>{target.detail}</small></span><ArrowRight size={15} /></button>)}
            </div>
            <button className="create-target" onClick={() => { const note = nameLinkedNote(createEmptyNote(getDefaultFolderId(workspace, "new-notes"), "Untitled note", "notebook", "plain", "Page 1"), linkedNoteTitle()); createLink({ kind: "page", id: note.pages[0].id, noteId: note.id, pageId: note.pages[0].id }, note.title, note); }}><Plus size={16} />Create and link a notebook note</button>
          </>}
        </div>
      </div>}

      {explorerMoveDialog && <div className="modal-backdrop" role="presentation" onMouseDown={() => setExplorerMoveDialog(null)}>
        <form className="note-create-modal" role="dialog" aria-modal="true" aria-labelledby="move-items-title" onSubmit={(event) => { event.preventDefault(); completeExplorerMove(); }} onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon"><FolderInput size={20} /></div>
          <div className="modal-copy"><span className="eyebrow">Organize workspace</span><h2 id="move-items-title">Move {explorerMoveDialog.items.length} selected item{explorerMoveDialog.items.length === 1 ? "" : "s"}</h2><p>Choose one destination; every item is checked before anything moves.</p></div>
          <label className="create-field">Destination folder<select aria-label="Move selected items to" autoFocus value={explorerMoveDialog.destinationFolderId} onChange={(event) => setExplorerMoveDialog((current) => current ? { ...current, destinationFolderId: event.target.value } : current)}><option value="">Choose a folder</option>{workspace.folders.slice().sort((a, b) => getFolderName(workspace, a.id).localeCompare(getFolderName(workspace, b.id))).map((folder) => <option key={folder.id} value={folder.id}>{getFolderName(workspace, folder.id)}</option>)}</select></label>
          <div className="move-selection-summary" aria-label="Selected items">{explorerMoveDialog.items.map((item) => <span key={explorerRefKey(item)}>{explorerItemName(item) ?? "Missing item"}</span>)}</div>
          <div className="create-actions"><button type="button" className="secondary-action" onClick={() => setExplorerMoveDialog(null)}>Cancel</button><button className="primary-action" type="submit">Move items</button></div>
        </form>
      </div>}

      {noteDraft && <div className="modal-backdrop" role="presentation" onMouseDown={() => setNoteDraft(null)}>
        <form className="note-create-modal" role="dialog" aria-modal="true" aria-labelledby="note-create-title" onSubmit={(event) => { event.preventDefault(); createNote(noteDraft); }} onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon"><FilePlus2 size={20} /></div>
          <div className="modal-copy"><span className="eyebrow">Choose once</span><h2 id="note-create-title">Create a {documentKind(noteDraft)}</h2><p>The surface is permanent after creation, keeping each {documentKind(noteDraft)} focused.</p></div>
          <button type="button" className="modal-close" aria-label="Close" onClick={() => setNoteDraft(null)}><X size={17} /></button>
          <label className="create-field">Name<input autoFocus value={noteDraft.title} onChange={(event) => setNoteDraft({ ...noteDraft, title: event.target.value })} placeholder={noteDraft.mode === "canvas" ? "Untitled canvas" : "Untitled note"} /></label>
          <label className="create-field">Save in<select value={noteDraft.folderId} onChange={(event) => setNoteDraft({ ...noteDraft, folderId: event.target.value })}>{workspace.folders.map((folder) => <option key={folder.id} value={folder.id}>{getFolderName(workspace, folder.id)}</option>)}</select></label>
          <fieldset className="surface-choice"><legend>Permanent surface</legend><button type="button" className={noteDraft.mode === "notebook" ? "active" : ""} aria-pressed={noteDraft.mode === "notebook"} onClick={() => setNoteDraft({ ...noteDraft, mode: "notebook" })}><BookOpen size={19} /><span><strong>Notebook</strong><small>Ordered pages and reading flow</small></span></button><button type="button" className={noteDraft.mode === "canvas" ? "active" : ""} aria-pressed={noteDraft.mode === "canvas"} onClick={() => setNoteDraft({ ...noteDraft, mode: "canvas" })}><LayoutGrid size={19} /><span><strong>Canvas</strong><small>Open spatial workspace</small></span></button></fieldset>
          <label className="create-field">First page<select value={noteDraft.template} onChange={(event) => setNoteDraft({ ...noteDraft, template: event.target.value as PageTemplate })}><option value="plain">Plain</option><option value="ruled">Ruled</option><option value="grid">Grid</option><option value="dots">Dotted</option></select></label>
          <div className="create-actions"><button type="button" className="secondary-action" onClick={() => setNoteDraft(null)}>Cancel</button><button className="primary-action" type="submit">Create {noteDraft.mode === "notebook" ? "notebook" : "canvas"}</button></div>
        </form>
      </div>}

      {pendingMaterialImport && pendingImportFile && <div className="modal-backdrop" role="presentation" onMouseDown={() => setPendingMaterialImport(null)}>
        <div className="material-import-modal" role="dialog" aria-modal="true" aria-labelledby="material-import-title" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon">{pendingImportFile.type === "application/pdf" ? <FileText size={20} /> : <ImageIcon size={20} />}</div>
          <div className="modal-copy"><span className="eyebrow">Import into notebook</span><h2 id="material-import-title">How should {pendingImportIsBatch ? "these materials" : "this material"} be used?</h2><p>{pendingImportFile.name}{pendingImportIsBatch ? ` · ${pendingMaterialImport.files.length} files selected` : ""}</p></div>
          <button type="button" className="modal-close" aria-label="Close import choices" onClick={() => setPendingMaterialImport(null)}><X size={17} /></button>
          <div className="material-import-choices">
            {!pendingImportIsBatch && (pendingImportSupportsTemplate || pendingMaterialImport.kind === "template") && (pendingMaterialImport.templateStep === "saved-layout" ? <div className="template-import-layout-choice"><button type="button" className="pdf-link-back" onClick={() => setPendingMaterialImport((current) => current ? { ...current, templateStep: "choices" } : current)}><ChevronLeft size={15} />Back to template choices</button><label>Saved writing layout<select aria-label="Saved writing layout" value={pendingMaterialImport.layoutId ?? ""} onChange={(event) => setPendingMaterialImport((current) => current ? { ...current, layoutId: event.target.value } : current)}><option value="">Choose a layout</option>{workspace.templateLayouts.map((layout) => <option key={layout.id} value={layout.id}>{layout.name} · {layout.pages.reduce((count, entry) => count + entry.fields.length, 0)} fields</option>)}</select></label><fieldset><legend>Apply scope</legend><label><input type="radio" checked={(pendingMaterialImport.layoutScope ?? "all") === "current"} onChange={() => setPendingMaterialImport((current) => current ? { ...current, layoutScope: "current" } : current)} />Current imported page</label><label><input type="radio" checked={(pendingMaterialImport.layoutScope ?? "all") === "all"} onChange={() => setPendingMaterialImport((current) => current ? { ...current, layoutScope: "all" } : current)} />All imported matching pages</label></fieldset><small>The saved geometry is copied and explicitly retargeted to this new template; the original layout remains unchanged.</small><button type="button" className="primary" disabled={!pendingMaterialImport.layoutId} onClick={() => importPendingFile({ asTemplate: true, savedLayoutId: pendingMaterialImport.layoutId, layoutScope: pendingMaterialImport.layoutScope ?? "all" })}>Import background and apply layout</button></div> : pendingMaterialImport.templateStep === "suggest-format" ? <div className="template-import-layout-choice suggestion-format-choice"><button type="button" className="pdf-link-back" onClick={() => setPendingMaterialImport((current) => current ? { ...current, templateStep: "choices" } : current)}><ChevronLeft size={15} />Back to template choices</button><strong>Choose a suggestion format</strong><button type="button" onClick={() => importPendingFile({ asTemplate: true, analyze: true, suggestionFormat: "individual" })}><span className="import-choice-icon"><Rows3 size={21} /></span><span><b>Individual fields</b><small>One single-line field per detected row for form-like entry and tabbing.</small></span><ChevronRight size={16} /></button><button type="button" onClick={() => importPendingFile({ asTemplate: true, analyze: true, suggestionFormat: "text-blocks" })}><span className="import-choice-icon"><Type size={21} /></span><span><b>Text blocks</b><small>Merge stable repeated rows so Enter follows the template’s printed lines.</small></span><ChevronRight size={16} /></button></div> : <><button type="button" onClick={() => importPendingFile({ asTemplate: true })}><span className="import-choice-icon"><BookOpen size={21} /></span><span><strong>Background only</strong><small>Default. Adds the PNG/PDF as a writable background and creates no text fields.</small></span><ChevronRight size={16} /></button><button type="button" disabled={!workspace.templateLayouts.length} onClick={() => setPendingMaterialImport((current) => current ? { ...current, templateStep: "saved-layout", layoutScope: "all" } : current)}><span className="import-choice-icon"><BoxSelect size={21} /></span><span><strong>Use saved writing layout</strong><small>Choose a local layout and an explicit application scope.</small></span><ChevronRight size={16} /></button><button type="button" onClick={() => setPendingMaterialImport((current) => current ? { ...current, templateStep: "suggest-format" } : current)}><span className="import-choice-icon"><Sparkles size={21} /></span><span><strong>Suggest writing fields</strong><small>Choose individual fields or grouped multiline text blocks before local review.</small></span><ChevronRight size={16} /></button></>)}
            {pendingMaterialImport.kind === "material" && <button type="button" onClick={importPendingFilesAsElements}><span className="import-choice-icon"><BoxSelect size={21} /></span><span><strong>Place {pendingImportIsBatch ? "all as separate elements" : "as a separate element"}</strong><small>{pendingImportIsBatch ? "Place every selected file in order on the current notebook page." : "Move, resize, rotate, link, or remove it like any other notebook object."}</small></span><ChevronRight size={16} /></button>}
          </div>
          {pendingImportIsBatch && <small className="material-import-batch-note">To use a PDF or PNG as a notebook template, select it by itself so its template choices can be applied safely.</small>}
        </div>
      </div>}

      {clearWorkspaceDialogOpen && <div className="modal-backdrop" role="presentation" onMouseDown={closeClearWorkspaceDialog}>
        <section ref={clearWorkspaceDialogRef} className="clear-workspace-modal" role="dialog" aria-modal="true" aria-labelledby="clear-workspace-title" aria-describedby="clear-workspace-description" aria-busy={workspaceResetting} onKeyDown={handleClearWorkspaceDialogKeyDown} onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-icon clear-workspace-icon"><Trash2 size={20} /></div>
          <div className="modal-copy"><span className="eyebrow">Permanent reset</span><h2 id="clear-workspace-title">Clear this workspace?</h2><p id="clear-workspace-description">This permanently deletes every note, canvas, imported file, attachment, link, template, and item in Trash from this device.</p></div>
          <button type="button" className="modal-close" aria-label="Close clear workspace confirmation" disabled={workspaceResetting} onClick={closeClearWorkspaceDialog}><X size={17} /></button>
          <div className="clear-workspace-details"><strong>This cannot be undone.</strong><span>A fresh workspace will be created with the two required folders and one blank note.</span></div>
          {workspaceResetError && <div className="clear-workspace-error" role="alert">{workspaceResetError}</div>}
          <div className="clear-workspace-actions">
            <button ref={clearWorkspaceCancelRef} type="button" className="secondary-action" disabled={workspaceResetting} onClick={closeClearWorkspaceDialog}>Cancel</button>
            <button type="button" className="secondary-action" disabled={workspaceResetting} onClick={() => void exportWorkspace()}><Download size={14} />Export backup</button>
            <button type="button" className="clear-workspace-confirm" disabled={workspaceResetting} onClick={() => void clearWorkspaceFromScratch()}>{workspaceResetting ? "Clearing…" : "Clear workspace"}</button>
          </div>
        </section>
      </div>}

      {helpOpen && <div className="modal-backdrop" role="presentation" onMouseDown={() => setHelpOpen(false)}><div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-icon"><CircleHelp size={20} /></div><div className="modal-copy"><span className="eyebrow">Lattice basics</span><h2 id="help-title">Work locally, link deeply.</h2><p>Use the File system surface for folders and imported material. Select text or an object and press ⌘K to create a durable connection. Hold a link to peek without navigating.</p></div><button className="modal-close" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={17} /></button><div className="help-grid"><span><kbd>V</kbd>Select</span><span><kbd>T</kbd>Text</span><span><kbd>D</kbd>Draw</span><span><kbd>L</kbd>Lasso link</span><span><kbd>⌘ K</kbd>Deep link</span><span><kbd>⇧ Enter</kbd>Pin link peek</span><span><kbd>⌥ ←/→</kbd>History</span><span><kbd>Esc</kbd>Close</span></div></div></div>}

      {applicationSettingsOpen && <ApplicationSettingsDialog
        uiSize={uiSize}
        onUiSizeChange={handleUiSizeChange}
        colorTheme={colorTheme}
        onColorThemeChange={handleColorThemeChange}
        toolbarPreferences={toolbarPreferences}
        onToolbarPreferencesChange={handleToolbarPreferencesChange}
        toolbarPreviewState={{
          font: selectedFont,
          fontSize: fontSizeDraft ?? String(Math.round(selectedFontSize)),
          lineSpacing: selectedLineHeight,
          canUndo: !!history.past.length || hasPendingUndo,
          canRedo: !!history.future.length,
          hasTextBlock: !!selectedTextBlock,
          activeEditorMatchesSelection,
          formats: { ...formatState, textAlign: selectedTextAlignment },
        }}
        onClose={closeApplicationSettings}
      />}

      {saveError && <div className="save-error-banner" role="alert">{saveError}<button onClick={() => setSaveError(null)} aria-label="Dismiss save error"><X size={14} /></button></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
