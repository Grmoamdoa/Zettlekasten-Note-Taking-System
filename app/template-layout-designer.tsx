"use client";

import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Columns3, Copy, Eye, EyeOff, GripVertical, Minus, Plus, Save, Trash2, X } from "lucide-react";
import { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, useMemo, useRef, useState } from "react";
import { PdfPreview } from "./pdf-preview";
import { Page } from "./workspace-model";
import { pageContentScaleY } from "./page-geometry";
import { alignGeometry, distributeGeometry, equalizeGeometry, repeatGeometry } from "./multi-selection";
import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "./baseline-metrics";
import { objectSnapGuides, pageSnapGuides, resolveResizeSnap, resolveSnap, SnapGuide } from "./snap-engine";
import { FieldSuggestion } from "./template-analysis";
import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, TemplateFieldDefinition, TemplateGuide, TemplateLayout, TemplateLayoutTarget, createTemplateField, templateFieldTypographyFits } from "./template-layout-model";

export type TemplateLayoutDraft = {
  id?: string;
  name: string;
  target: TemplateLayoutTarget;
  pages: TemplateLayout["pages"];
  instantiateOnNewPage: boolean;
};

type Props = {
  page: Page;
  sourcePageCount: number;
  backgroundUrl?: string;
  initial?: TemplateLayout;
  /** Results are deliberately indexed by original PDF page, never flattened. */
  suggestionsBySourcePage?: Record<number, FieldSuggestion[]>;
  guidesBySourcePage?: Record<number, TemplateGuide[]>;
  suggestions?: FieldSuggestion[];
  onSave: (draft: TemplateLayoutDraft) => void;
  onDelete?: (layoutId: string) => void;
  onClose: () => void;
};

type Point = { x: number; y: number };
type Gesture = { action: "create" | "select" | "move" | "resize"; start: Point; original: Map<string, TemplateFieldDefinition>; selectedIds: string[]; guides: SnapGuide[] };
const SCALE = .5;
const clone = <T,>(value: T): T => structuredClone(value);
const sourcePageLabel = (sourcePage: number | "all") => sourcePage === "all" ? "Every source page" : `Source PDF page ${sourcePage}`;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const numberValue = (raw: string, fallback: number, min: number, max: number) => {
  const value = Number(raw);
  return Number.isFinite(value) ? clamp(value, min, max) : fallback;
};
const boundedRect = (rect: TemplateFieldDefinition["rect"]) => {
  const width = clamp(rect.width, 20, 820);
  const height = clamp(rect.height, 20, 1060);
  return { width, height, x: clamp(rect.x, 0, 820 - width), y: clamp(rect.y, 0, 1060 - height) };
};
const asGeometry = (field: TemplateFieldDefinition) => ({ id: field.id, ...field.rect, rotation: field.rotation });

export function TemplateLayoutDesigner({ page, sourcePageCount, backgroundUrl, initial, suggestionsBySourcePage, guidesBySourcePage, suggestions = [], onSave, onDelete, onClose }: Props) {
  // Imported pages retain the detector's canonical 820 × 1060 coordinates, but
  // their displayed surface follows the source aspect ratio. Keep the review
  // surface and every pointer/field coordinate in that same transform so a
  // landscape source is never squeezed into the portrait designer frame.
  const contentScaleY = pageContentScaleY(page);
  const surfaceScaleX = SCALE;
  const surfaceScaleY = SCALE * contentScaleY;
  const surfaceWidth = CANONICAL_PAGE_WIDTH * surfaceScaleX;
  const surfaceHeight = CANONICAL_PAGE_HEIGHT * surfaceScaleY;
  const pageSuggestions = (sourcePage: number | "all") => {
    const raw = sourcePage === "all" ? suggestions : suggestionsBySourcePage?.[sourcePage] ?? suggestions;
    return raw.map((suggestion) => sourcePage === "all" ? suggestion : {
      ...suggestion,
      id: `${sourcePage}:${suggestion.id}`,
      field: { ...suggestion.field, id: `${suggestion.field.id}-p${sourcePage}` },
    });
  };
  const [draft, setDraft] = useState<TemplateLayoutDraft>(() => initial ? {
    id: initial.id, name: initial.name, target: clone(initial.target), pages: clone(initial.pages), instantiateOnNewPage: initial.instantiateOnNewPage,
  } : {
    name: "Untitled writing layout", target: page.notebookTemplateId ? { kind: "notebook-template", templateId: page.notebookTemplateId } : { kind: "built-in", template: page.template },
    pages: suggestionsBySourcePage && Object.keys(suggestionsBySourcePage).length
      ? Object.entries(suggestionsBySourcePage).map(([sourcePage, candidates]) => ({ sourcePage: Number(sourcePage), fields: candidates.filter((suggestion) => suggestion.selected).map((suggestion) => ({ ...clone(suggestion.field), id: `${suggestion.field.id}-p${sourcePage}` })), guides: clone(guidesBySourcePage?.[Number(sourcePage)] ?? []) }))
      : [{ sourcePage: page.backgroundPageNumber ?? "all", fields: pageSuggestions(page.backgroundPageNumber ?? "all").filter((suggestion) => suggestion.selected).map((suggestion) => clone(suggestion.field)), guides: [] }], instantiateOnNewPage: false,
  });
  const [sourcePage, setSourcePage] = useState<number | "all">(draft.pages[0]?.sourcePage ?? "all");
  const [preview, setPreview] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [drawing, setDrawing] = useState<{ start: Point; current: Point; preview?: TemplateFieldDefinition["rect"]; bypass: boolean } | null>(null);
  const [marquee, setMarquee] = useState<{ start: Point; current: Point } | null>(null);
  const [activeGuides, setActiveGuides] = useState<SnapGuide[]>([]);
  const [measurement, setMeasurement] = useState<TemplateFieldDefinition["rect"] | null>(null);
  const [acceptedSuggestions, setAcceptedSuggestions] = useState<Set<string>>(() => new Set(Object.entries(suggestionsBySourcePage ?? {}).flatMap(([sourcePage, candidates]) => candidates.filter((suggestion) => suggestion.selected).map((suggestion) => `${sourcePage}:${suggestion.id}`)).concat(suggestions.filter((suggestion) => suggestion.selected).map((suggestion) => `${page.backgroundPageNumber ?? 1}:${suggestion.id}`))));
  const pageLayout = useMemo(() => draft.pages.find((entry) => entry.sourcePage === sourcePage) ?? { sourcePage, fields: [], guides: [] }, [draft.pages, sourcePage]);
  const currentSuggestions = pageSuggestions(sourcePage);
  const sortedFields = useMemo(() => [...pageLayout.fields].sort((left, right) => left.tabOrder - right.tabOrder || left.id.localeCompare(right.id)), [pageLayout.fields]);
  const displayedPdfPage = sourcePage === "all" ? page.backgroundPageNumber ?? 1 : sourcePage;
  const pageSurfaceRef = useRef<HTMLDivElement>(null);

  const updatePageLayout = (update: (current: typeof pageLayout) => typeof pageLayout) => setDraft((current) => {
    const base = current.pages.find((entry) => entry.sourcePage === sourcePage) ?? { sourcePage, fields: [], guides: [] };
    const next = update(base);
    const pages = current.pages.some((entry) => entry.sourcePage === sourcePage) ? current.pages.map((entry) => entry.sourcePage === sourcePage ? next : entry) : [...current.pages, next];
    return { ...current, pages };
  });
  const updateField = (id: string, update: (field: TemplateFieldDefinition) => TemplateFieldDefinition) => updatePageLayout((current) => ({ ...current, fields: current.fields.map((field) => field.id === id ? update(field) : field) }));
  const updateGeometry = (id: string, update: Partial<TemplateFieldDefinition["rect"]> & { rotation?: number }) => updateField(id, (field) => ({ ...field, rotation: update.rotation ?? field.rotation, rect: boundedRect({ ...field.rect, ...update }) }));
  const pointFor = (event: ReactPointerEvent<HTMLElement>): Point => {
    const rect = pageSurfaceRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clamp((event.clientX - rect.left) / surfaceScaleX, 0, CANONICAL_PAGE_WIDTH), y: clamp((event.clientY - rect.top) / surfaceScaleY, 0, CANONICAL_PAGE_HEIGHT) };
  };
  const fieldBaselineOffset = (field: TemplateFieldDefinition) => field.lineSpacingMode === "fit-lines" && field.fitLines
    ? field.fitLines.firstBaseline
    : renderedFirstLineBaselineOffset({ fontFamily: field.fontFamily ?? "Inter", fontSize: field.fontSize ?? 17, lineHeight: field.lineHeight ?? 1.6, paddingTop: field.padding.top });
  const fieldLineHeight = (field: TemplateFieldDefinition) => field.lineSpacingMode === "fit-lines" && field.fitLines
    ? field.fitLines.pitch * contentScaleY / Math.max(1, field.fontSize ?? 17)
    : field.lineHeight ?? 1.6;
  const fieldGuides = (excludedIds: readonly string[] = []) => objectSnapGuides(pageLayout.fields.filter((field) => !excludedIds.includes(field.id)).map((field) => ({ ...asGeometry(field), baseline: field.rect.y + fieldBaselineOffset(field) })));
  const preIndexedGuides = (excludedIds: readonly string[]) => [...pageSnapGuides(), ...fieldGuides(excludedIds), ...pageLayout.guides.map((guide) => ({ id: guide.id, axis: guide.kind === "baseline" ? "baseline" as const : guide.axis, position: guide.position, kind: "template" as const, priority: 0 }))];
  const snap = (field: TemplateFieldDefinition, guides: readonly SnapGuide[], bypass = false, axes?: readonly ("x" | "y")[]) => {
    const result = resolveSnap({ ...asGeometry(field) }, guides, { zoom: SCALE, enabled: !bypass, axes, baselineOffset: fieldBaselineOffset(field) });
    return { field: { ...field, rect: boundedRect(result.rect), rotation: result.rect.rotation }, guides: result.guides };
  };
  const addField = (rect?: TemplateFieldDefinition["rect"]) => updatePageLayout((current) => ({ ...current, fields: [...current.fields, createTemplateField({ name: `Field ${current.fields.length + 1}`, rect: boundedRect(rect ?? { x: 90, y: 140 + current.fields.length * 54, width: 300, height: 42 }), tabOrder: current.fields.length })] }));
  const resolveDrawing = (start: Point, current: Point, guides: readonly SnapGuide[], bypass: boolean) => {
    const screenDistance = Math.hypot((current.x - start.x) * SCALE, (current.y - start.y) * SCALE);
    const rect = screenDistance < 8
      ? boundedRect({ x: start.x, y: start.y, width: 340, height: 130 })
      : boundedRect({ x: Math.min(start.x, current.x), y: Math.min(start.y, current.y), width: Math.abs(current.x - start.x), height: Math.abs(current.y - start.y) });
    return snap(createTemplateField({ name: "Preview field", rect }), guides, bypass);
  };
  const selectSource = (value: string) => { setSourcePage(value === "all" ? "all" : Number(value)); setSelectedIds([]); };
  const pointerDownSurface = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (preview || (event.target as HTMLElement).closest("[data-layout-field]")) return;
    const point = pointFor(event);
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      setMarquee({ start: point, current: point });
      setGesture({ action: "select", start: point, original: new Map(), selectedIds: [], guides: [] });
    } else {
      setDrawing({ start: point, current: point, bypass: event.altKey });
      setGesture({ action: "create", start: point, original: new Map(), selectedIds: [], guides: preIndexedGuides([]) });
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const pointerMoveSurface = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!gesture) return;
    const point = pointFor(event);
    if (gesture.action === "create") {
      if (!drawing) return;
      const resolved = resolveDrawing(drawing.start, point, gesture.guides, event.altKey);
      setDrawing({ ...drawing, current: point, preview: resolved.field.rect, bypass: event.altKey });
      setActiveGuides(resolved.guides);
      setMeasurement(resolved.field.rect);
      return;
    }
    if (gesture.action === "select") { setMarquee((current) => current ? { ...current, current: point } : current); return; }
    let dx = point.x - gesture.start.x;
    let dy = point.y - gesture.start.y;
    let axes: readonly ("x" | "y")[] | undefined;
    if (gesture.action === "move" && event.shiftKey) {
      if (Math.abs(dx) >= Math.abs(dy)) { dy = 0; axes = ["x"]; }
      else { dx = 0; axes = ["y"]; }
    }
    const originals = [...gesture.original.values()];
    const primary = originals[0];
    if (!primary) return;
    let nextFields: TemplateFieldDefinition[];
    let nextGuides: SnapGuide[] = [];
    if (gesture.action === "move") {
      const proposed = { ...primary, rect: boundedRect({ ...primary.rect, x: primary.rect.x + dx, y: primary.rect.y + dy }) };
      const snapped = snap(proposed, gesture.guides, event.altKey, axes);
      nextGuides = snapped.guides;
      const correctionX = snapped.field.rect.x - proposed.rect.x;
      const correctionY = snapped.field.rect.y - proposed.rect.y;
      nextFields = pageLayout.fields.map((field) => {
        const original = gesture.original.get(field.id);
        return !original ? field : { ...original, rect: boundedRect({ ...original.rect, x: original.rect.x + dx + correctionX, y: original.rect.y + dy + correctionY }) };
      });
    } else {
      nextFields = pageLayout.fields.map((field) => {
        const original = gesture.original.get(field.id);
        if (!original) return field;
        const width = Math.max(20, original.rect.width + dx);
        const height = event.shiftKey ? Math.max(20, width * original.rect.height / original.rect.width) : Math.max(20, original.rect.height + dy);
        const result = resolveResizeSnap({ ...asGeometry(original), ...boundedRect({ ...original.rect, width, height }) }, gesture.guides, { zoom: SCALE, enabled: !event.altKey });
        nextGuides = result.guides;
        return { ...original, rect: boundedRect(result.rect), rotation: result.rect.rotation };
      });
    }
    setActiveGuides(nextGuides);
    setMeasurement(nextFields.find((field) => field.id === primary.id)?.rect ?? null);
    updatePageLayout((current) => ({ ...current, fields: nextFields }));
  };
  const pointerUpSurface = (event?: ReactPointerEvent<HTMLDivElement>) => {
    if (gesture?.action === "create" && drawing) {
      // A pointer-up modifier can arrive after the final pointer move. Commit
      // the already-visible resolved preview to keep Alt bypass exact.
      const rect = drawing.preview ?? resolveDrawing(drawing.start, drawing.current, gesture.guides, drawing.bypass || !!event?.altKey).field.rect;
      addField(rect);
    }
    if (gesture?.action === "select" && marquee) {
      const left = Math.min(marquee.start.x, marquee.current.x); const right = Math.max(marquee.start.x, marquee.current.x);
      const top = Math.min(marquee.start.y, marquee.current.y); const bottom = Math.max(marquee.start.y, marquee.current.y);
      setSelectedIds(pageLayout.fields.filter((field) => field.rect.x < right && field.rect.x + field.rect.width > left && field.rect.y < bottom && field.rect.y + field.rect.height > top).map((field) => field.id));
    }
    setGesture(null); setDrawing(null); setMarquee(null); setActiveGuides([]); setMeasurement(null);
  };
  const beginFieldGesture = (event: ReactPointerEvent<HTMLElement>, field: TemplateFieldDefinition, action: "move" | "resize") => {
    if (preview) return;
    event.stopPropagation();
    const extend = event.metaKey || event.ctrlKey;
    const ids = extend ? (selectedIds.includes(field.id) ? selectedIds.filter((id) => id !== field.id) : [...selectedIds, field.id]) : selectedIds.includes(field.id) ? selectedIds : [field.id];
    setSelectedIds(ids);
    const original = new Map(pageLayout.fields.filter((item) => ids.includes(item.id)).map((item) => [item.id, clone(item)]));
    setGesture({ action, start: pointFor(event), original, selectedIds: ids, guides: preIndexedGuides(ids) });
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  };
  const applyGeometry = (operation: (items: ReturnType<typeof asGeometry>[]) => ReturnType<typeof asGeometry>[]) => {
    const geometries = operation(pageLayout.fields.filter((field) => selectedIds.includes(field.id)).map(asGeometry));
    const byId = new Map(geometries.map((geometry) => [geometry.id, geometry]));
    updatePageLayout((current) => ({ ...current, fields: current.fields.map((field) => byId.has(field.id) ? { ...field, rect: boundedRect(byId.get(field.id)!), rotation: byId.get(field.id)!.rotation } : field) }));
  };
  const repeatSelected = () => {
    const field = pageLayout.fields.find((item) => item.id === selectedIds.at(-1));
    if (!field) return;
    const count = numberValue(window.prompt("Additional fields", "3") ?? "", 0, 0, 50);
    const gap = numberValue(window.prompt("Exact gap", "12") ?? "", 12, -400, 400);
    if (!count) return;
    const horizontal = window.confirm("Repeat horizontally? Choose Cancel for vertical.");
    const copies = repeatGeometry(asGeometry(field), { count, axis: horizontal ? "horizontal" : "vertical", gap, id: () => createTemplateField().id }).map((geometry, index) => ({ ...clone(field), ...geometry, name: `${field.name} ${index + 2}`, rect: boundedRect(geometry), tabOrder: pageLayout.fields.length + index, origin: "manual" as const, confidence: undefined }));
    updatePageLayout((current) => ({ ...current, fields: [...current.fields, ...copies] }));
    setSelectedIds((current) => [...current, ...copies.map((copy) => copy.id)]);
  };
  const duplicateSelected = () => {
    const copies = pageLayout.fields.filter((field) => selectedIds.includes(field.id)).map((field, index) => ({ ...clone(field), id: createTemplateField().id, name: `${field.name} copy`, rect: boundedRect({ ...field.rect, x: field.rect.x + 12 * (index + 1), y: field.rect.y + 12 * (index + 1) }), tabOrder: pageLayout.fields.length + index, origin: "manual" as const, confidence: undefined }));
    if (!copies.length) return;
    updatePageLayout((current) => ({ ...current, fields: [...current.fields, ...copies] }));
    setSelectedIds(copies.map((copy) => copy.id));
  };
  const deleteSelected = () => {
    if (!selectedIds.length) return;
    const ids = new Set(selectedIds);
    updatePageLayout((current) => ({ ...current, fields: current.fields.filter((field) => !ids.has(field.id)) }));
    setSelectedIds([]);
  };
  const handleCanvasKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "d") { event.preventDefault(); duplicateSelected(); return; }
    if ((event.key === "Delete" || event.key === "Backspace") && selectedIds.length) { event.preventDefault(); deleteSelected(); return; }
    if (!selectedIds.length || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const amount = event.shiftKey ? 10 : 1;
    const ids = new Set(selectedIds);
    updatePageLayout((current) => ({ ...current, fields: current.fields.map((field) => !ids.has(field.id) ? field : ({ ...field, rect: boundedRect({ ...field.rect, x: field.rect.x + (event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0), y: field.rect.y + (event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0) }) })) }));
  };
  const acceptSuggestion = (suggestion: FieldSuggestion) => {
    if (!acceptedSuggestions.has(suggestion.id)) updatePageLayout((current) => ({ ...current, fields: [...current.fields, { ...clone(suggestion.field), tabOrder: current.fields.length }] }));
    setAcceptedSuggestions((current) => new Set(current).add(suggestion.id));
  };
  const rejectSuggestion = (suggestion: FieldSuggestion) => {
    setAcceptedSuggestions((current) => { const next = new Set(current); next.delete(suggestion.id); return next; });
    updatePageLayout((current) => ({ ...current, fields: current.fields.filter((field) => field.id !== suggestion.field.id) }));
  };

  return <div className="template-layout-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="template-layout-designer" role="dialog" aria-modal="true" aria-labelledby="layout-designer-title" onMouseDown={(event) => event.stopPropagation()}>
      <header><div><span className="eyebrow">Writing layout</span><h2 id="layout-designer-title">{initial ? "Update writing layout" : "Design writing layout"}</h2><p>Draw or arrange fields over the exact page surface. Geometry uses the notebook’s canonical 820 × 1060 transform.</p></div><button aria-label="Close writing layout designer" onClick={onClose}><X size={17} /></button></header>
      <div className="layout-designer-toolbar">
        <label>Name<input aria-label="Layout name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>Source page<select aria-label="Layout source page" value={sourcePage} onChange={(event) => selectSource(event.target.value)}><option value="all">Every matching page</option>{Array.from({ length: sourcePageCount }, (_, index) => <option key={index + 1} value={index + 1}>Source page {index + 1}</option>)}</select></label>
        <label className="layout-auto-instantiate"><input type="checkbox" checked={draft.instantiateOnNewPage} onChange={(event) => setDraft({ ...draft, instantiateOnNewPage: event.target.checked })} />Instantiate on matching new pages</label>
        <button aria-pressed={preview} aria-label="Toggle layout preview" onClick={() => setPreview((value) => !value)}>{preview ? <EyeOff size={15} /> : <Eye size={15} />}{preview ? "Edit" : "Preview"}</button>
        {initial && <button aria-label="Save a duplicate writing layout" onClick={() => onSave({ ...draft, id: undefined, name: `${draft.name} copy` })}><Copy size={15} />Duplicate</button>}
        {initial && onDelete && <button aria-label="Delete writing layout" onClick={() => onDelete(initial.id)}><Trash2 size={15} />Delete</button>}
        <button className="primary" onClick={() => onSave(draft)}><Save size={15} />{initial ? "Update layout" : "Save layout"}</button>
      </div>
      <div className="layout-designer-body">
        <div className="layout-designer-canvas-wrap">
          <div ref={pageSurfaceRef} tabIndex={0} className={`layout-designer-page template-${page.template} ${page.backgroundAssetId && page.backgroundMime === "image/png" ? "has-bitmap-template" : ""}`} style={{ width: surfaceWidth, height: surfaceHeight }} aria-label={`Layout surface for ${sourcePageLabel(sourcePage)}`} onKeyDown={handleCanvasKey} onPointerDown={pointerDownSurface} onPointerMove={pointerMoveSurface} onPointerUp={pointerUpSurface} onPointerCancel={pointerUpSurface}>
            {/* Imported local Blob/data URLs cannot use Next image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {backgroundUrl && page.backgroundMime?.startsWith("image/") && <img className="layout-designer-bitmap" src={backgroundUrl} alt="Imported template" />}
            {backgroundUrl && page.backgroundMime === "application/pdf" && <PdfPreview sourceUrl={backgroundUrl} page={displayedPdfPage} onPageChange={() => undefined} label="Imported PDF template" presentation="template" />}
            {activeGuides.map((guide) => <i key={guide.id} className={`layout-snap-guide axis-${guide.axis}`} aria-hidden="true" style={guide.axis === "x" ? { left: guide.position * surfaceScaleX } : { top: guide.position * surfaceScaleY }} />)}
            {pageLayout.guides.map((guide) => <i key={guide.id} className={`layout-saved-guide axis-${guide.axis}`} aria-hidden="true" style={guide.axis === "x" ? { left: guide.position * surfaceScaleX } : { top: guide.position * surfaceScaleY }} />)}
            {sortedFields.map((field) => <div key={field.id} data-layout-field data-text-fit={templateFieldTypographyFits(field) ? "safe" : "overflow"} className={`layout-designer-field ${preview ? "is-preview" : ""} ${selectedIds.includes(field.id) ? "selected" : ""} ${templateFieldTypographyFits(field) ? "" : "has-text-overflow"}`} style={{ left: field.rect.x * surfaceScaleX, top: field.rect.y * surfaceScaleY, width: field.rect.width * surfaceScaleX, height: field.rect.height * surfaceScaleY, transform: `rotate(${field.rotation}deg)`, padding: `${(TEXT_BLOCK_CHROME.paddingTop + field.padding.top) * surfaceScaleY}px ${(TEXT_BLOCK_CHROME.paddingTop + field.padding.right) * surfaceScaleX}px ${(TEXT_BLOCK_CHROME.paddingBottom + field.padding.bottom) * surfaceScaleY}px ${(TEXT_BLOCK_CHROME.paddingTop + field.padding.left) * surfaceScaleX}px`, borderWidth: TEXT_BLOCK_CHROME.borderTop * surfaceScaleX, textAlign: field.textAlign, color: field.color, fontFamily: field.fontFamily, fontSize: (field.fontSize ?? 17) * SCALE, lineHeight: fieldLineHeight(field), justifyContent: field.verticalAlign === "middle" ? "center" : field.verticalAlign === "bottom" ? "flex-end" : "flex-start", whiteSpace: field.multiline ? "normal" : "nowrap" }} onPointerDown={(event) => beginFieldGesture(event, field, "move")}><span>{preview ? field.placeholder || "Planning, quality, progress" : field.name}</span>{!preview && <><small>{field.origin}{field.confidence !== undefined ? ` · ${Math.round(field.confidence * 100)}%` : ""}</small><button className="layout-field-resize" aria-label={`Resize ${field.name}`} onPointerDown={(event) => beginFieldGesture(event, field, "resize")} /></>}</div>)}
            {drawing && <div className="layout-drawing-preview" style={{ left: (drawing.preview?.x ?? Math.min(drawing.start.x, drawing.current.x)) * surfaceScaleX, top: (drawing.preview?.y ?? Math.min(drawing.start.y, drawing.current.y)) * surfaceScaleY, width: (drawing.preview?.width ?? Math.abs(drawing.current.x - drawing.start.x)) * surfaceScaleX, height: (drawing.preview?.height ?? Math.abs(drawing.current.y - drawing.start.y)) * surfaceScaleY }} />}
            {marquee && <div className="layout-selection-marquee" style={{ left: Math.min(marquee.start.x, marquee.current.x) * surfaceScaleX, top: Math.min(marquee.start.y, marquee.current.y) * surfaceScaleY, width: Math.abs(marquee.current.x - marquee.start.x) * surfaceScaleX, height: Math.abs(marquee.current.y - marquee.start.y) * surfaceScaleY }} />}
          </div>
          {measurement && <output className="layout-precision-measurement" aria-live="polite">x {Math.round(measurement.x)} · y {Math.round(measurement.y)} · {Math.round(measurement.width)} × {Math.round(measurement.height)}</output>}
          {selectedIds.length > 0 && <div className="layout-arrange-toolbar" role="toolbar" aria-label={`${selectedIds.length} selected fields`}><button disabled={selectedIds.length < 2} aria-label="Align fields left" onClick={() => applyGeometry((items) => alignGeometry(items, "left"))}><AlignLeft size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields center" onClick={() => applyGeometry((items) => alignGeometry(items, "center"))}><AlignCenter size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields right" onClick={() => applyGeometry((items) => alignGeometry(items, "right"))}><AlignRight size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields top" onClick={() => applyGeometry((items) => alignGeometry(items, "top"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields middle" onClick={() => applyGeometry((items) => alignGeometry(items, "middle"))}><AlignCenter size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields bottom" onClick={() => applyGeometry((items) => alignGeometry(items, "bottom"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 3} aria-label="Distribute fields horizontally" onClick={() => applyGeometry((items) => distributeGeometry(items, "horizontal"))}><Columns3 size={14} /></button><button disabled={selectedIds.length < 3} aria-label="Distribute fields vertically" onClick={() => applyGeometry((items) => distributeGeometry(items, "vertical"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Equalize field widths" onClick={() => applyGeometry((items) => equalizeGeometry(items, "width"))}><AlignLeft size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Equalize field heights" onClick={() => applyGeometry((items) => equalizeGeometry(items, "height"))}><AlignJustify size={14} /></button><button aria-label="Repeat selected field" onClick={repeatSelected}><Copy size={14} /></button><button aria-label="Duplicate selected fields" onClick={duplicateSelected}><Copy size={14} /></button><button aria-label="Delete selected fields" onClick={deleteSelected}><Trash2 size={14} /></button></div>}
        </div>
        <aside className="layout-field-list" aria-label="Writing layout fields">
          <div className="layout-field-list-heading"><div><span>{sourcePageLabel(sourcePage)}</span><strong>{pageLayout.fields.length} fields</strong></div><button aria-label="Add writing field" onClick={() => addField()}><Plus size={15} />Add field</button></div>
          <section className="layout-guide-editor" aria-label="Template guides"><strong>Saved guides</strong><button aria-label="Add horizontal baseline guide" onClick={() => updatePageLayout((current) => ({ ...current, guides: [...current.guides, { id: `guide-${Date.now()}`, axis: "y", position: 160, kind: "baseline", label: "Baseline" }] }))}><Plus size={13} />Baseline</button>{pageLayout.guides.map((guide) => <label key={guide.id}>{guide.label ?? guide.kind}<select value={guide.axis} onChange={(event) => updatePageLayout((current) => ({ ...current, guides: current.guides.map((item) => item.id === guide.id ? { ...item, axis: event.target.value as TemplateGuide["axis"] } : item) }))}><option value="x">Vertical</option><option value="y">Horizontal</option></select><input aria-label={`${guide.label ?? guide.kind} position`} type="number" value={guide.position} onChange={(event) => updatePageLayout((current) => ({ ...current, guides: current.guides.map((item) => item.id === guide.id ? { ...item, position: numberValue(event.target.value, item.position, 0, item.axis === "x" ? 820 : 1060) } : item) }))} /><button aria-label={`Remove ${guide.label ?? guide.kind}`} onClick={() => updatePageLayout((current) => ({ ...current, guides: current.guides.filter((item) => item.id !== guide.id) }))}><Minus size={12} /></button></label>)}</section>
          <section className="layout-suggestion-review" aria-label="Suggested fields"><strong>Suggestions</strong>{currentSuggestions.length ? currentSuggestions.map((suggestion) => <div key={suggestion.id}><span><b>{suggestion.field.name}</b><small>{suggestion.origin} · {Math.round(suggestion.confidence * 100)}% · {suggestion.reasons.join(", ")}</small></span>{acceptedSuggestions.has(suggestion.id) ? <button onClick={() => rejectSuggestion(suggestion)}>Reject</button> : <button onClick={() => acceptSuggestion(suggestion)}>Accept</button>}</div>) : <small>No automatic suggestions for this source page. Draw a field or add one above.</small>}</section>
          {sortedFields.map((field, index) => <fieldset key={field.id} className="layout-field-editor"><legend><GripVertical size={13} />Field {index + 1}<button aria-label={`Duplicate ${field.name}`} onClick={() => updatePageLayout((current) => ({ ...current, fields: [...current.fields, { ...clone(field), id: createTemplateField().id, name: `${field.name} copy`, rect: boundedRect({ ...field.rect, y: field.rect.y + 12 }), tabOrder: current.fields.length }] }))}><Copy size={13} /></button><button aria-label={`Remove ${field.name}`} onClick={() => updatePageLayout((current) => ({ ...current, fields: current.fields.filter((item) => item.id !== field.id) }))}><Trash2 size={13} /></button></legend>
            <label>Name<input value={field.name} onChange={(event) => updateField(field.id, (current) => ({ ...current, name: event.target.value }))} /></label><label>Placeholder<input value={field.placeholder ?? ""} onChange={(event) => updateField(field.id, (current) => ({ ...current, placeholder: event.target.value || undefined }))} /></label>
            <div className="layout-number-grid">{(["x", "y", "width", "height"] as const).map((key) => <label key={key}>{key}<input type="number" value={Math.round(field.rect[key])} onChange={(event) => updateGeometry(field.id, { [key]: numberValue(event.target.value, field.rect[key], key === "width" ? 20 : 0, key === "width" ? 820 : key === "height" ? 1060 : key === "x" ? 800 : 1040) })} /></label>)}<label>Rotate<input type="number" value={field.rotation} onChange={(event) => updateGeometry(field.id, { rotation: numberValue(event.target.value, field.rotation, -360, 360) })} /></label></div>
            <div className="layout-number-grid"><label>Tab<input type="number" min="0" value={field.tabOrder} onChange={(event) => updateField(field.id, (current) => ({ ...current, tabOrder: numberValue(event.target.value, current.tabOrder, 0, 999) }))} /></label><label>Font size<input type="number" min="8" max="96" value={field.fontSize ?? 17} onChange={(event) => updateField(field.id, (current) => ({ ...current, fontSize: numberValue(event.target.value, current.fontSize ?? 17, 8, 96) }))} /></label><label>Line spacing<select value={field.lineSpacingMode === "fit-lines" && field.fitLines ? "fit-lines" : String(field.lineHeight ?? 1.6)} onChange={(event) => updateField(field.id, (current) => event.target.value === "fit-lines" && current.fitLines ? { ...current, lineSpacingMode: "fit-lines" } : { ...current, lineHeight: Number(event.target.value), lineSpacingMode: "fixed" })}>{field.fitLines && <option value="fit-lines">Fit Lines</option>}<option value="1.3">Tight</option><option value="1.55">Normal</option><option value="1.85">Relaxed</option><option value="2.15">Airy</option></select></label></div>
            <div className="layout-field-options"><label>Family<select value={field.fontFamily ?? "Inter"} onChange={(event) => updateField(field.id, (current) => ({ ...current, fontFamily: event.target.value }))}><option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option></select></label><label>Color<input aria-label={`Color for ${field.name}`} type="color" value={field.color ?? "#242424"} onChange={(event) => updateField(field.id, (current) => ({ ...current, color: event.target.value }))} /></label><label>Align<select value={field.textAlign} onChange={(event) => updateField(field.id, (current) => ({ ...current, textAlign: event.target.value as TemplateFieldDefinition["textAlign"] }))}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label><label>Vertical<select value={field.verticalAlign} onChange={(event) => updateField(field.id, (current) => ({ ...current, verticalAlign: event.target.value as TemplateFieldDefinition["verticalAlign"] }))}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option><option value="baseline">Baseline</option></select></label><label>Overflow<select value={field.overflow} onChange={(event) => updateField(field.id, (current) => ({ ...current, overflow: event.target.value as TemplateFieldDefinition["overflow"] }))}><option value="grow">Grow</option><option value="clip">Clip</option><option value="shrink">Shrink</option></select></label><label><input type="checkbox" checked={field.multiline} onChange={(event) => updateField(field.id, (current) => ({ ...current, multiline: event.target.checked }))} />Multiline</label></div>
            <div className="layout-number-grid">{(["top", "right", "bottom", "left"] as const).map((key) => <label key={key}>Pad {key[0]}<input type="number" min="0" value={field.padding[key]} onChange={(event) => updateField(field.id, (current) => ({ ...current, padding: { ...current.padding, [key]: numberValue(event.target.value, current.padding[key], 0, 240) } }))} /></label>)}</div>{!templateFieldTypographyFits(field) && <small className="field-fit-warning">Text style exceeds this field. Applied text will shrink without changing the rectangle.</small>}<small className="field-origin">Origin: {field.origin}{field.confidence !== undefined ? ` · ${Math.round(field.confidence * 100)}% confidence` : ""}</small>
          </fieldset>)}
        </aside>
      </div>
    </section>
  </div>;
}
