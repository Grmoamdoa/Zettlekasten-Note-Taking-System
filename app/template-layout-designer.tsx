"use client";

import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ChevronDown, ChevronRight, ChevronUp, Columns3, Copy, Eye, EyeOff, GripVertical, Lock, Minus, Plus, Save, Trash2, Unlock, X } from "lucide-react";
import { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, useMemo, useRef, useState } from "react";
import { PdfPreview } from "./pdf-preview";
import { Page } from "./workspace-model";
import { alignGeometry, distributeGeometry, equalizeGeometry, repeatGeometry } from "./multi-selection";
import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "./baseline-metrics";
import { objectSnapGuides, pageSnapGuides, resolveResizeSnap, resolveSnap, SnapGuide } from "./snap-engine";
import { FieldSuggestion } from "./template-analysis";
import { TemplateFieldDefinition, TemplateGuide, TemplateLayout, TemplateLayoutTarget, createTemplateField, templateFieldTypographyFits } from "./template-layout-model";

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
  onApply?: (draft: TemplateLayoutDraft) => void;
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

const distinctGuidePositions = (guides: readonly TemplateGuide[]) => [...new Set(guides
  .filter((guide) => guide.axis === "y" && (guide.kind === "baseline" || guide.kind === "line") && Number.isFinite(guide.position))
  .map((guide) => Math.round(guide.position * 100) / 100))].sort((left, right) => left - right);

/** Returns a measured baseline pitch only from guides inside or immediately around the field. */
const measuredLineSpacing = (guides: readonly TemplateGuide[], field: TemplateFieldDefinition) => {
  const positions = distinctGuidePositions(guides).filter((position) => position >= field.rect.y - field.rect.height && position <= field.rect.y + field.rect.height * 2);
  const differences = positions.slice(1).map((position, index) => position - positions[index]).filter((difference) => difference >= 4);
  if (!differences.length) return undefined;
  const smallest = Math.min(...differences);
  const largest = Math.max(...differences);
  if (largest / smallest > 1.25) return undefined;
  const ordered = [...differences].sort((left, right) => left - right);
  const middle = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
  const spacing = Math.round(median * 100) / 100;
  return spacing >= 8 && spacing <= 768 ? spacing : undefined;
};

const fittedLineTypography = (field: TemplateFieldDefinition, spacing: number) => {
  if (spacing < 8 || spacing > 768) return undefined;
  const currentFontSize = field.fontSize ?? 17;
  const fontSize = spacing / currentFontSize >= 1 && spacing / currentFontSize <= 8
    ? currentFontSize
    : clamp(spacing / 1.35, 8, 96);
  return { fontSize: Math.round(fontSize * 100) / 100, lineHeight: Math.round(spacing / fontSize * 100) / 100 };
};

export function TemplateLayoutDesigner({ page, sourcePageCount, backgroundUrl, initial, suggestionsBySourcePage, guidesBySourcePage, suggestions = [], onSave, onDelete, onApply, onClose }: Props) {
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
  const initialSourcePage = initial && page.backgroundPageNumber !== undefined && draft.pages.some((entry) => entry.sourcePage === page.backgroundPageNumber)
    ? page.backgroundPageNumber
    : draft.pages[0]?.sourcePage ?? "all";
  const [sourcePage, setSourcePage] = useState<number | "all">(initialSourcePage);
  const [preview, setPreview] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [drawing, setDrawing] = useState<{ start: Point; current: Point; preview?: TemplateFieldDefinition["rect"]; bypass: boolean } | null>(null);
  const [marquee, setMarquee] = useState<{ start: Point; current: Point } | null>(null);
  const [activeGuides, setActiveGuides] = useState<SnapGuide[]>([]);
  const [measurement, setMeasurement] = useState<TemplateFieldDefinition["rect"] | null>(null);
  const [acceptedSuggestions, setAcceptedSuggestions] = useState<Set<string>>(() => new Set(Object.entries(suggestionsBySourcePage ?? {}).flatMap(([sourcePage, candidates]) => candidates.filter((suggestion) => suggestion.selected).map((suggestion) => `${sourcePage}:${suggestion.id}`)).concat(suggestions.filter((suggestion) => suggestion.selected).map((suggestion) => `${page.backgroundPageNumber ?? 1}:${suggestion.id}`))));
  const [openInspectorSections, setOpenInspectorSections] = useState({ suggestions: false, fields: true, guides: false });
  const [openInspectorSettings, setOpenInspectorSettings] = useState(false);
  const [paddingLinked, setPaddingLinked] = useState(true);
  const [fieldPickerOpen, setFieldPickerOpen] = useState(false);
  const pageLayout = useMemo(() => draft.pages.find((entry) => entry.sourcePage === sourcePage) ?? { sourcePage, fields: [], guides: [] }, [draft.pages, sourcePage]);
  const currentSuggestions = pageSuggestions(sourcePage);
  const sortedFields = useMemo(() => [...pageLayout.fields].sort((left, right) => left.tabOrder - right.tabOrder || left.id.localeCompare(right.id)), [pageLayout.fields]);
  const selectedField = sortedFields.find((field) => field.id === selectedIds.at(-1)) ?? sortedFields[0];
  const selectedFieldIndex = selectedField ? sortedFields.findIndex((field) => field.id === selectedField.id) : -1;
  const lineGuideSpacing = useMemo(() => selectedField ? measuredLineSpacing(pageLayout.guides, selectedField) : undefined, [pageLayout.guides, selectedField]);
  const fitLineTypography = selectedField && lineGuideSpacing !== undefined ? fittedLineTypography(selectedField, lineGuideSpacing) : undefined;
  const lineSpacingValue = selectedField && fitLineTypography && Math.abs((selectedField.fontSize ?? 17) - fitLineTypography.fontSize) < .01 && Math.abs((selectedField.lineHeight ?? 1.6) - fitLineTypography.lineHeight) < .01 ? "fit-lines" : String(selectedField?.lineHeight ?? 1.6);
  const reliableSuggestions = currentSuggestions.filter((suggestion) => suggestion.confidence >= .8);
  const reviewSuggestions = currentSuggestions.filter((suggestion) => suggestion.confidence < .8);
  const reliableSuggestionsAccepted = reliableSuggestions.every((suggestion) => acceptedSuggestions.has(suggestion.id));
  const displayedPdfPage = sourcePage === "all" ? page.backgroundPageNumber ?? 1 : sourcePage;
  const pageSurfaceRef = useRef<HTMLDivElement>(null);
  const suggestionSectionRef = useRef<HTMLElement>(null);

  const updatePageLayout = (update: (current: typeof pageLayout) => typeof pageLayout) => setDraft((current) => {
    const base = current.pages.find((entry) => entry.sourcePage === sourcePage) ?? { sourcePage, fields: [], guides: [] };
    const next = update(base);
    const pages = current.pages.some((entry) => entry.sourcePage === sourcePage) ? current.pages.map((entry) => entry.sourcePage === sourcePage ? next : entry) : [...current.pages, next];
    return { ...current, pages };
  });
  const updateField = (id: string, update: (field: TemplateFieldDefinition) => TemplateFieldDefinition) => updatePageLayout((current) => ({ ...current, fields: current.fields.map((field) => field.id === id ? update(field) : field) }));
  const updateGeometry = (id: string, update: Partial<TemplateFieldDefinition["rect"]> & { rotation?: number }) => updateField(id, (field) => ({ ...field, rotation: update.rotation ?? field.rotation, rect: boundedRect({ ...field.rect, ...update }) }));
  const updatePadding = (id: string, side: keyof TemplateFieldDefinition["padding"], raw: string) => updateField(id, (field) => {
    const value = numberValue(raw, field.padding[side], 0, 240);
    if (!paddingLinked) return { ...field, padding: { ...field.padding, [side]: value } };
    const horizontal = side === "left" || side === "right";
    return { ...field, padding: horizontal ? { ...field.padding, left: value, right: value } : { ...field.padding, top: value, bottom: value } };
  });
  const togglePaddingLink = () => {
    setPaddingLinked((linked) => !linked);
  };
  const updateLineSpacing = (value: string) => {
    if (!selectedField) return;
    if (value === "fit-lines") {
      if (fitLineTypography) updateField(selectedField.id, (field) => ({ ...field, ...fitLineTypography }));
      return;
    }
    const lineHeight = Number(value);
    if (Number.isFinite(lineHeight)) updateField(selectedField.id, (field) => ({ ...field, lineHeight: clamp(lineHeight, 1, 8) }));
  };
  const chooseField = (id: string) => {
    setSelectedIds([id]);
    setFieldPickerOpen(false);
  };
  const moveSelectedField = (direction: -1 | 1) => {
    if (!selectedField || selectedFieldIndex < 0) return;
    const targetIndex = selectedFieldIndex + direction;
    if (targetIndex < 0 || targetIndex >= sortedFields.length) return;
    setSelectedIds([selectedField.id]);
    const reordered = [...sortedFields];
    [reordered[selectedFieldIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[selectedFieldIndex]];
    const orderById = new Map(reordered.map((field, index) => [field.id, index]));
    updatePageLayout((current) => ({ ...current, fields: current.fields.map((field) => ({ ...field, tabOrder: orderById.get(field.id) ?? field.tabOrder })) }));
  };
  const pointFor = (event: ReactPointerEvent<HTMLElement>): Point => {
    const rect = pageSurfaceRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const scale = rect.width > 0 ? rect.width / 820 : SCALE;
    return { x: clamp((event.clientX - rect.left) / scale, 0, 820), y: clamp((event.clientY - rect.top) / scale, 0, 1060) };
  };
  const fieldGuides = (excludedIds: readonly string[] = []) => objectSnapGuides(pageLayout.fields.filter((field) => !excludedIds.includes(field.id)).map((field) => ({ ...asGeometry(field), baseline: field.rect.y + renderedFirstLineBaselineOffset({ fontFamily: field.fontFamily ?? "Inter", fontSize: field.fontSize ?? 17, lineHeight: field.lineHeight ?? 1.6, paddingTop: field.padding.top }) })));
  const preIndexedGuides = (excludedIds: readonly string[]) => [...pageSnapGuides(), ...fieldGuides(excludedIds), ...pageLayout.guides.map((guide) => ({ id: guide.id, axis: guide.kind === "baseline" ? "baseline" as const : guide.axis, position: guide.position, kind: "template" as const, priority: 0 }))];
  const snap = (field: TemplateFieldDefinition, guides: readonly SnapGuide[], bypass = false, axes?: readonly ("x" | "y")[]) => {
    const result = resolveSnap({ ...asGeometry(field) }, guides, { zoom: SCALE, enabled: !bypass, axes, baselineOffset: renderedFirstLineBaselineOffset({ fontFamily: field.fontFamily ?? "Inter", fontSize: field.fontSize ?? 17, lineHeight: field.lineHeight ?? 1.6, paddingTop: field.padding.top }) });
    return { field: { ...field, rect: boundedRect(result.rect), rotation: result.rect.rotation }, guides: result.guides };
  };
  const addField = (rect?: TemplateFieldDefinition["rect"]) => {
    const field = createTemplateField({ name: `Field ${pageLayout.fields.length + 1}`, rect: boundedRect(rect ?? { x: 90, y: 140 + pageLayout.fields.length * 54, width: 300, height: 42 }), tabOrder: pageLayout.fields.length });
    updatePageLayout((current) => ({ ...current, fields: [...current.fields, field] }));
    setSelectedIds([field.id]);
    setFieldPickerOpen(false);
  };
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
    setSelectedIds([suggestion.field.id]);
  };
  const acceptReliableSuggestions = () => {
    const additions = reliableSuggestions.filter((suggestion) => !acceptedSuggestions.has(suggestion.id));
    if (!additions.length) return;
    updatePageLayout((current) => ({ ...current, fields: [...current.fields, ...additions.map((suggestion, index) => ({ ...clone(suggestion.field), tabOrder: current.fields.length + index }))] }));
    setAcceptedSuggestions((current) => new Set([...current, ...additions.map((suggestion) => suggestion.id)]));
    setSelectedIds([additions[0].field.id]);
  };
  const rejectSuggestion = (suggestion: FieldSuggestion) => {
    setAcceptedSuggestions((current) => { const next = new Set(current); next.delete(suggestion.id); return next; });
    updatePageLayout((current) => ({ ...current, fields: current.fields.filter((field) => field.id !== suggestion.field.id) }));
  };
  const toggleInspectorSection = (section: keyof typeof openInspectorSections) => setOpenInspectorSections((current) => ({ ...current, [section]: !current[section] }));
  const focusSuggestions = () => {
    setOpenInspectorSections((current) => ({ ...current, suggestions: true }));
    window.requestAnimationFrame(() => {
      suggestionSectionRef.current?.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      suggestionSectionRef.current?.focus();
    });
  };

  return <div className="template-layout-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="template-layout-designer" role="dialog" aria-modal="true" aria-label={initial ? "Update writing layout" : "Design writing layout"} onMouseDown={(event) => event.stopPropagation()}>
      <header className="layout-studio-header">
        <div className="layout-studio-title-block"><span className="eyebrow">Writing layout</span><h2 id="layout-designer-title">Layout Studio</h2><p>{initial ? `Editing ${draft.name}` : "Review suggestions and arrange fields over the exact page surface."}</p></div>
        <nav className="layout-studio-tabs" aria-label="Writing layout workflow">
          <button className="layout-studio-step" aria-controls="layout-suggestions-panel" onClick={focusSuggestions}>Suggest</button>
          <button className="layout-studio-step active" aria-current="step">Design</button>
          <button className="layout-studio-step" disabled={!onApply} onClick={() => onApply?.(draft)}>Apply</button>
        </nav>
        <button className="layout-studio-close" aria-label="Close writing layout designer" onClick={onClose}><X size={18} /></button>
      </header>
      <div className="layout-designer-body">
        <div className="layout-designer-canvas-wrap">
          <div ref={pageSurfaceRef} tabIndex={0} className={`layout-designer-page template-${page.template} ${page.backgroundAssetId && page.backgroundMime === "image/png" ? "has-bitmap-template" : ""}`} aria-label={`Layout surface for ${sourcePageLabel(sourcePage)}`} onKeyDown={handleCanvasKey} onPointerDown={pointerDownSurface} onPointerMove={pointerMoveSurface} onPointerUp={pointerUpSurface} onPointerCancel={pointerUpSurface}>
            {/* Imported local Blob/data URLs cannot use Next image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {backgroundUrl && page.backgroundMime?.startsWith("image/") && <img className="layout-designer-bitmap" src={backgroundUrl} alt="Imported template" />}
            {backgroundUrl && page.backgroundMime === "application/pdf" && <PdfPreview sourceUrl={backgroundUrl} page={displayedPdfPage} onPageChange={() => undefined} label="Imported PDF template" presentation="template" />}
            {!preview && activeGuides.map((guide) => <i key={guide.id} className={`layout-snap-guide axis-${guide.axis}`} aria-hidden="true" style={guide.axis === "x" ? { left: guide.position * SCALE } : { top: guide.position * SCALE }} />)}
            {!preview && pageLayout.guides.map((guide) => <i key={guide.id} className={`layout-saved-guide axis-${guide.axis}`} aria-hidden="true" style={guide.axis === "x" ? { left: guide.position * SCALE } : { top: guide.position * SCALE }} />)}
            {sortedFields.map((field) => {
              const isSelected = !preview && (selectedField?.id === field.id || selectedIds.includes(field.id));
              const isCompact = field.rect.width < 220 || field.rect.height < 44;
              const fieldMeta = `${field.origin}${field.confidence !== undefined ? ` · ${Math.round(field.confidence * 100)}%` : ""}`;
              const fieldLabel = preview ? field.placeholder || "Planning, quality, progress" : field.name;
              return <div key={field.id} data-layout-field data-text-fit={templateFieldTypographyFits(field) ? "safe" : "overflow"} title={preview ? fieldLabel : `${field.name} · ${fieldMeta}`} className={`layout-designer-field ${preview ? "is-preview" : ""} ${isSelected ? "selected" : ""} ${isCompact ? "is-compact" : ""} ${templateFieldTypographyFits(field) ? "" : "has-text-overflow"}`} style={{ left: field.rect.x * SCALE, top: field.rect.y * SCALE, width: field.rect.width * SCALE, height: field.rect.height * SCALE, transform: `rotate(${field.rotation}deg)`, padding: `${(TEXT_BLOCK_CHROME.paddingTop + field.padding.top) * SCALE}px ${(TEXT_BLOCK_CHROME.paddingTop + field.padding.right) * SCALE}px ${(TEXT_BLOCK_CHROME.paddingBottom + field.padding.bottom) * SCALE}px ${(TEXT_BLOCK_CHROME.paddingTop + field.padding.left) * SCALE}px`, borderWidth: TEXT_BLOCK_CHROME.borderTop * SCALE, textAlign: field.textAlign, color: field.color, fontFamily: field.fontFamily, fontSize: (field.fontSize ?? 17) * SCALE, lineHeight: field.lineHeight, justifyContent: field.verticalAlign === "middle" ? "center" : field.verticalAlign === "bottom" ? "flex-end" : "flex-start", whiteSpace: field.multiline ? "normal" : "nowrap" }} onPointerDown={(event) => beginFieldGesture(event, field, "move")}><span>{fieldLabel}</span>{!preview && <>{!isCompact && <small className="layout-field-meta">{fieldMeta}</small>}{isSelected && <><span className="layout-field-handles" aria-hidden="true"><i className="layout-field-handle handle-se" /></span><button className="layout-field-resize" aria-label={`Resize ${field.name}`} onPointerDown={(event) => beginFieldGesture(event, field, "resize")} /></>}</>}</div>;
            })}
            {drawing && <div className="layout-drawing-preview" style={{ left: (drawing.preview?.x ?? Math.min(drawing.start.x, drawing.current.x)) * SCALE, top: (drawing.preview?.y ?? Math.min(drawing.start.y, drawing.current.y)) * SCALE, width: (drawing.preview?.width ?? Math.abs(drawing.current.x - drawing.start.x)) * SCALE, height: (drawing.preview?.height ?? Math.abs(drawing.current.y - drawing.start.y)) * SCALE }} />}
            {marquee && <div className="layout-selection-marquee" style={{ left: Math.min(marquee.start.x, marquee.current.x) * SCALE, top: Math.min(marquee.start.y, marquee.current.y) * SCALE, width: Math.abs(marquee.current.x - marquee.start.x) * SCALE, height: Math.abs(marquee.current.y - marquee.start.y) * SCALE }} />}
          </div>
          {measurement && <output className="layout-precision-measurement" aria-live="polite">x {Math.round(measurement.x)} · y {Math.round(measurement.y)} · {Math.round(measurement.width)} × {Math.round(measurement.height)}</output>}
          {selectedIds.length > 0 && <div className="layout-arrange-toolbar" role="toolbar" aria-label={`${selectedIds.length} selected fields`}><button disabled={selectedIds.length < 2} aria-label="Align fields left" onClick={() => applyGeometry((items) => alignGeometry(items, "left"))}><AlignLeft size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields center" onClick={() => applyGeometry((items) => alignGeometry(items, "center"))}><AlignCenter size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields right" onClick={() => applyGeometry((items) => alignGeometry(items, "right"))}><AlignRight size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields top" onClick={() => applyGeometry((items) => alignGeometry(items, "top"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields middle" onClick={() => applyGeometry((items) => alignGeometry(items, "middle"))}><AlignCenter size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Align fields bottom" onClick={() => applyGeometry((items) => alignGeometry(items, "bottom"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 3} aria-label="Distribute fields horizontally" onClick={() => applyGeometry((items) => distributeGeometry(items, "horizontal"))}><Columns3 size={14} /></button><button disabled={selectedIds.length < 3} aria-label="Distribute fields vertically" onClick={() => applyGeometry((items) => distributeGeometry(items, "vertical"))}><AlignJustify size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Equalize field widths" onClick={() => applyGeometry((items) => equalizeGeometry(items, "width"))}><AlignLeft size={14} /></button><button disabled={selectedIds.length < 2} aria-label="Equalize field heights" onClick={() => applyGeometry((items) => equalizeGeometry(items, "height"))}><AlignJustify size={14} /></button><button aria-label="Repeat selected field" onClick={repeatSelected}><Copy size={14} /></button><button aria-label="Duplicate selected fields" onClick={duplicateSelected}><Copy size={14} /></button><button aria-label="Delete selected fields" onClick={deleteSelected}><Trash2 size={14} /></button></div>}
        </div>
        <aside className="layout-field-list" aria-label="Writing layout fields">
          <div className="layout-inspector-summary"><div><strong>{pageLayout.fields.length} field{pageLayout.fields.length === 1 ? "" : "s"}</strong><span>{sourcePageLabel(sourcePage)}</span></div><ChevronRight size={17} aria-hidden="true" /></div>
          <section className={`layout-inspector-settings ${openInspectorSettings ? "is-open" : "is-collapsed"}`} aria-label="Layout settings">
            <button className="layout-inspector-settings-toggle" aria-label="Layout settings" aria-expanded={openInspectorSettings} aria-controls="layout-settings-content" onClick={() => setOpenInspectorSettings((current) => !current)}><span><ChevronRight size={14} aria-hidden="true" /><strong>Layout settings</strong></span><small>{draft.name}</small></button>
            <div id="layout-settings-content" className="layout-inspector-settings-content">
              <label>Name<input aria-label="Layout name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
              <label>Source page<select aria-label="Layout source page" value={sourcePage} onChange={(event) => selectSource(event.target.value)}><option value="all">Every matching page</option>{Array.from({ length: sourcePageCount }, (_, index) => <option key={index + 1} value={index + 1}>Source page {index + 1}</option>)}</select></label>
              <label className="layout-auto-instantiate"><input type="checkbox" checked={draft.instantiateOnNewPage} onChange={(event) => setDraft({ ...draft, instantiateOnNewPage: event.target.checked })} />Instantiate on matching new pages</label>
              {initial && onDelete && <button className="layout-delete-action" aria-label="Delete writing layout" onClick={() => onDelete(initial.id)}><Trash2 size={13} />Delete layout</button>}
            </div>
          </section>
          <section ref={suggestionSectionRef} id="layout-suggestions-panel" className={`layout-inspector-section layout-suggestion-review ${openInspectorSections.suggestions ? "is-open" : "is-collapsed"}`} aria-label="Suggested fields" tabIndex={-1}>
            <button className="layout-inspector-section-toggle" aria-label="Suggestions" aria-expanded={openInspectorSections.suggestions} aria-controls="layout-suggestions-content" onClick={() => toggleInspectorSection("suggestions")}><span><ChevronRight size={15} aria-hidden="true" /><strong>Suggestions</strong></span><small>{reliableSuggestions.length} reliable · {reviewSuggestions.length} review</small></button>
            <div id="layout-suggestions-content" className="layout-inspector-section-content"><header><div><strong>Suggestion review</strong><span>{reliableSuggestions.length} reliable · {reviewSuggestions.length} need review</span></div>{reliableSuggestions.length > 0 && <button disabled={reliableSuggestionsAccepted} onClick={acceptReliableSuggestions}>{reliableSuggestionsAccepted ? "Reliable accepted" : "Accept reliable"}</button>}</header>{currentSuggestions.length ? currentSuggestions.map((suggestion) => <div className={suggestion.confidence >= .8 ? "is-reliable" : "needs-review"} key={suggestion.id}><span><b>{suggestion.field.name}</b><small>{suggestion.origin} · {Math.round(suggestion.confidence * 100)}% · {suggestion.reasons.join(", ")}</small></span>{acceptedSuggestions.has(suggestion.id) ? <button onClick={() => rejectSuggestion(suggestion)}>Reject</button> : <button onClick={() => acceptSuggestion(suggestion)}>Accept</button>}</div>) : <small>No automatic suggestions for this source page. Draw a field or add one above.</small>}</div>
          </section>
          <section className={`layout-inspector-section layout-fields-section ${openInspectorSections.fields ? "is-open" : "is-collapsed"}`} aria-label="Field list">
            <button className="layout-inspector-section-toggle" aria-label="Fields" aria-expanded={openInspectorSections.fields} aria-controls="layout-fields-content" onClick={() => toggleInspectorSection("fields")}><span><ChevronRight size={15} aria-hidden="true" /><strong>Fields</strong></span><small>{pageLayout.fields.length}</small></button>
            <div id="layout-fields-content" className="layout-inspector-section-content"><div className="layout-field-section-actions"><small>Select one to edit</small><button aria-label="Add writing field" onClick={() => addField()}><Plus size={14} />Add field</button></div>{sortedFields.length > 0 && <details className="layout-field-picker" open={fieldPickerOpen} onToggle={(event) => setFieldPickerOpen(event.currentTarget.open)}><summary><span>Choose field</span><small>{selectedField?.name ?? "None selected"}</small></summary><div className="layout-field-index"><div>{sortedFields.map((field, index) => <button key={field.id} className={selectedField?.id === field.id ? "active" : ""} onClick={() => chooseField(field.id)}><span><i />{field.name}</span><small>{field.multiline ? "Text area" : "Short text"} · {index + 1}</small></button>)}</div></div></details>}
          {selectedField && <fieldset className="layout-field-editor"><legend><GripVertical size={13} />Field {selectedFieldIndex + 1}<span className="layout-field-reorder"><button disabled={selectedFieldIndex <= 0} aria-label={`Move ${selectedField.name} up`} title="Move field up" onClick={() => moveSelectedField(-1)}><ChevronUp size={13} /></button><button disabled={selectedFieldIndex < 0 || selectedFieldIndex >= sortedFields.length - 1} aria-label={`Move ${selectedField.name} down`} title="Move field down" onClick={() => moveSelectedField(1)}><ChevronDown size={13} /></button></span><button aria-label={`Duplicate ${selectedField.name}`} onClick={() => updatePageLayout((current) => ({ ...current, fields: [...current.fields, { ...clone(selectedField), id: createTemplateField().id, name: `${selectedField.name} copy`, rect: boundedRect({ ...selectedField.rect, y: selectedField.rect.y + 12 }), tabOrder: current.fields.length }] }))}><Copy size={13} /></button><button aria-label={`Remove ${selectedField.name}`} onClick={() => { updatePageLayout((current) => ({ ...current, fields: current.fields.filter((item) => item.id !== selectedField.id) })); setSelectedIds([]); }}><Trash2 size={13} /></button></legend>
            <div className="layout-field-common-controls">
              <label>Name<input value={selectedField.name} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, name: event.target.value }))} /></label>
              <label>Text type<select aria-label="Text type" value={selectedField.multiline ? "multiline" : "single-line"} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, multiline: event.target.value === "multiline" }))}><option value="single-line">Single line</option><option value="multiline">Multiline</option></select></label>
              <label>Line spacing<select aria-label="Line spacing" value={lineSpacingValue} onChange={(event) => updateLineSpacing(event.target.value)}>{lineGuideSpacing === undefined ? <option value="fit-lines" disabled>Fit Lines (needs nearby line guides)</option> : <option value="fit-lines">Fit Lines</option>}<option value="1.2">Tight</option><option value="1.35">Standard</option><option value="1.6">Relaxed</option>{![1.2, 1.35, 1.6].includes(selectedField.lineHeight ?? 1.6) && lineSpacingValue !== "fit-lines" && <option value={lineSpacingValue}>{selectedField.lineHeight}× custom</option>}</select></label>
              {lineGuideSpacing === undefined && <small className="layout-fit-lines-help">Fit Lines needs two distinct nearby horizontal line or baseline guides.</small>}
              <div className="layout-padding-control" role="group" aria-label={`Padding for ${selectedField.name}`}>
                <label className="padding-top">Top<input aria-label="Padding top" type="number" min="0" value={selectedField.padding.top} onChange={(event) => updatePadding(selectedField.id, "top", event.target.value)} /></label>
                <label className="padding-right">Right<input aria-label="Padding right" type="number" min="0" value={selectedField.padding.right} onChange={(event) => updatePadding(selectedField.id, "right", event.target.value)} /></label>
                <label className="padding-bottom">Bottom<input aria-label="Padding bottom" type="number" min="0" value={selectedField.padding.bottom} onChange={(event) => updatePadding(selectedField.id, "bottom", event.target.value)} /></label>
                <label className="padding-left">Left<input aria-label="Padding left" type="number" min="0" value={selectedField.padding.left} onChange={(event) => updatePadding(selectedField.id, "left", event.target.value)} /></label>
                <button type="button" className="padding-link-toggle" aria-label={paddingLinked ? "Unlock linked padding" : "Lock linked padding"} aria-pressed={paddingLinked} title={paddingLinked ? "Unlock linked padding" : "Lock linked padding"} onClick={togglePaddingLink}>{paddingLinked ? <Lock size={16} /> : <Unlock size={16} />}</button>
              </div>
              <div className="layout-alignment-control" role="group" aria-label={`Alignment for ${selectedField.name}`}><span>Alignment</span><div role="group" aria-label="Text alignment"><button type="button" aria-label="Align left" aria-pressed={selectedField.textAlign === "left"} onClick={() => updateField(selectedField.id, (current) => ({ ...current, textAlign: "left" }))}><AlignLeft size={17} /></button><button type="button" aria-label="Align center" aria-pressed={selectedField.textAlign === "center"} onClick={() => updateField(selectedField.id, (current) => ({ ...current, textAlign: "center" }))}><AlignCenter size={17} /></button><button type="button" aria-label="Align right" aria-pressed={selectedField.textAlign === "right"} onClick={() => updateField(selectedField.id, (current) => ({ ...current, textAlign: "right" }))}><AlignRight size={17} /></button></div></div>
            </div>
            <details className="layout-field-advanced"><summary>Geometry &amp; typography</summary><div className="layout-field-advanced-content">
              <label>Placeholder<input value={selectedField.placeholder ?? ""} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, placeholder: event.target.value || undefined }))} /></label>
              <div className="layout-field-options"><label>Family<select value={selectedField.fontFamily ?? "Inter"} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, fontFamily: event.target.value }))}><option>Inter</option><option>Source Serif 4</option><option>Georgia</option><option>Monospace</option></select></label><label>Color<input aria-label={`Color for ${selectedField.name}`} type="color" value={selectedField.color ?? "#242424"} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, color: event.target.value }))} /></label><label>Vertical<select value={selectedField.verticalAlign} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, verticalAlign: event.target.value as TemplateFieldDefinition["verticalAlign"] }))}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option><option value="baseline">Baseline</option></select></label><label>Overflow<select value={selectedField.overflow} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, overflow: event.target.value as TemplateFieldDefinition["overflow"] }))}><option value="grow">Grow</option><option value="clip">Clip</option><option value="shrink">Shrink</option></select></label></div>
              <div className="layout-number-grid"><label>x<input type="number" value={Math.round(selectedField.rect.x)} onChange={(event) => updateGeometry(selectedField.id, { x: numberValue(event.target.value, selectedField.rect.x, 0, 800) })} /></label><label>y<input type="number" value={Math.round(selectedField.rect.y)} onChange={(event) => updateGeometry(selectedField.id, { y: numberValue(event.target.value, selectedField.rect.y, 0, 1040) })} /></label><label>width<input type="number" value={Math.round(selectedField.rect.width)} onChange={(event) => updateGeometry(selectedField.id, { width: numberValue(event.target.value, selectedField.rect.width, 20, 820) })} /></label><label>height<input type="number" value={Math.round(selectedField.rect.height)} onChange={(event) => updateGeometry(selectedField.id, { height: numberValue(event.target.value, selectedField.rect.height, 20, 1060) })} /></label><label>Rotate<input type="number" value={selectedField.rotation} onChange={(event) => updateGeometry(selectedField.id, { rotation: numberValue(event.target.value, selectedField.rotation, -360, 360) })} /></label></div>
              <div className="layout-number-grid"><label>Tab<input type="number" min="0" value={selectedField.tabOrder} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, tabOrder: numberValue(event.target.value, current.tabOrder, 0, 999) }))} /></label><label>Font size<input type="number" min="8" max="96" value={selectedField.fontSize ?? 17} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, fontSize: numberValue(event.target.value, current.fontSize ?? 17, 8, 96) }))} /></label><label>Leading<input type="number" min="1" max="8" step=".05" value={selectedField.lineHeight ?? 1.6} onChange={(event) => updateField(selectedField.id, (current) => ({ ...current, lineHeight: numberValue(event.target.value, current.lineHeight ?? 1.6, 1, 8) }))} /></label></div>
            </div></details>{!templateFieldTypographyFits(selectedField) && <small className="field-fit-warning">Text style exceeds this field. Applied text will shrink without changing the rectangle.</small>}<small className="field-origin">Origin: {selectedField.origin}{selectedField.confidence !== undefined ? ` · ${Math.round(selectedField.confidence * 100)}% confidence` : ""}</small>
          </fieldset>}</div>
          </section>
          <section className={`layout-inspector-section layout-guides-section ${openInspectorSections.guides ? "is-open" : "is-collapsed"}`} aria-label="Template guides">
            <button className="layout-inspector-section-toggle" aria-label="Guides" aria-expanded={openInspectorSections.guides} aria-controls="layout-guides-content" onClick={() => toggleInspectorSection("guides")}><span><ChevronRight size={15} aria-hidden="true" /><strong>Guides</strong></span><small>{pageLayout.guides.length}</small></button>
            <div id="layout-guides-content" className="layout-inspector-section-content"><div className="layout-guide-editor"><div className="layout-guide-section-heading"><strong>Saved guides</strong><button aria-label="Add horizontal baseline guide" onClick={() => updatePageLayout((current) => ({ ...current, guides: [...current.guides, { id: `guide-${Date.now()}`, axis: "y", position: 160, kind: "baseline", label: "Baseline" }] }))}><Plus size={13} />Baseline</button></div>{pageLayout.guides.map((guide) => <label key={guide.id}>{guide.label ?? guide.kind}<select value={guide.axis} onChange={(event) => updatePageLayout((current) => ({ ...current, guides: current.guides.map((item) => item.id === guide.id ? { ...item, axis: event.target.value as TemplateGuide["axis"] } : item) }))}><option value="x">Vertical</option><option value="y">Horizontal</option></select><input aria-label={`${guide.label ?? guide.kind} position`} type="number" value={guide.position} onChange={(event) => updatePageLayout((current) => ({ ...current, guides: current.guides.map((item) => item.id === guide.id ? { ...item, position: numberValue(event.target.value, item.position, 0, item.axis === "x" ? 820 : 1060) } : item) }))} /><button aria-label={`Remove ${guide.label ?? guide.kind}`} onClick={() => updatePageLayout((current) => ({ ...current, guides: current.guides.filter((item) => item.id !== guide.id) }))}><Minus size={12} /></button></label>)}</div></div>
          </section>
        </aside>
      </div>
      <footer className="layout-studio-footer" aria-label="Layout actions">
        <div className="layout-studio-status" role="status"><span className="layout-studio-status-icon"><Save size={17} /></span><span><strong>{pageLayout.fields.length ? `${pageLayout.fields.length} field${pageLayout.fields.length === 1 ? "" : "s"} ${initial ? "ready to update" : "will be added"}` : "No fields yet"}</strong><small>{sourcePageLabel(sourcePage)} · Existing writing stays protected</small></span></div>
        <div className="layout-studio-footer-actions">
          <button aria-pressed={preview} aria-label="Toggle layout preview" onClick={() => setPreview((value) => !value)}>{preview ? <EyeOff size={15} /> : <Eye size={15} />}{preview ? "Edit layout" : "Preview writing"}</button>
          {initial && <button aria-label="Save a duplicate writing layout" onClick={() => onSave({ ...draft, id: undefined, name: `${draft.name} copy` })}><Copy size={15} />Save duplicate</button>}
          <button onClick={() => onSave(draft)}><Save size={15} />{initial ? "Update layout" : "Save layout"}</button>
          <button className="primary layout-apply-action" disabled={!onApply} onClick={() => onApply?.(draft)}>Apply safely</button>
          <button className="layout-cancel-action" onClick={onClose}>Cancel</button>
        </div>
      </footer>
    </section>
  </div>;
}
