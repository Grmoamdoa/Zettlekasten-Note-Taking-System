import { createId, Page, PageTemplate, TextBlock, WorkspaceDocument } from "./workspace-model";
import { textBlockEditorHeight } from "./baseline-metrics";

export const CANONICAL_PAGE_WIDTH = 820;
export const CANONICAL_PAGE_HEIGHT = 1060;

export type TemplateLayoutTarget =
  | { kind: "built-in"; template: PageTemplate }
  | { kind: "notebook-template"; templateId: string };

export type TemplateGuide = {
  id: string;
  axis: "x" | "y";
  position: number;
  kind: "edge" | "center" | "margin" | "line" | "baseline" | "field";
  label?: string;
};

export type TemplateFieldDefinition = {
  id: string;
  name: string;
  placeholder?: string;
  rect: { x: number; y: number; width: number; height: number };
  rotation: number;
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  /** Typography mode for detected repeated rows. Numeric leading remains the fallback. */
  lineSpacingMode?: "fixed" | "fit-lines";
  /** Measured local baseline anchor and canonical pitch for a ruled text block. */
  fitLines?: { firstBaseline: number; pitch: number; lineCount?: number };
  color?: string;
  textAlign: "left" | "center" | "right";
  verticalAlign: "top" | "middle" | "bottom" | "baseline";
  padding: { top: number; right: number; bottom: number; left: number };
  multiline: boolean;
  overflow: "grow" | "clip" | "shrink";
  tabOrder: number;
  origin: "manual" | "pdf-form" | "pdf-vector" | "raster" | "ocr";
  confidence?: number;
};

export type TemplatePageLayout = {
  sourcePage: number | "all";
  fields: TemplateFieldDefinition[];
  guides: TemplateGuide[];
};

export type TemplateLayout = {
  id: string;
  name: string;
  target: TemplateLayoutTarget;
  version: number;
  pages: TemplatePageLayout[];
  instantiateOnNewPage: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Snapshot lets future layout edits distinguish safe instances from local customization. */
export type TemplateFieldSnapshot = Pick<TemplateFieldDefinition,
  "rect" | "rotation" | "fontFamily" | "fontSize" | "lineHeight" | "lineSpacingMode" | "fitLines" | "color" | "textAlign" | "verticalAlign" | "padding" | "multiline" | "overflow" | "placeholder">;

export type TemplateFieldProvenance = {
  layoutId: string;
  layoutVersion: number;
  fieldId: string;
  sourcePage: number | "all";
  snapshot: TemplateFieldSnapshot;
};

export type LayoutValidation = { valid: true; layout: TemplateLayout } | { valid: false; errors: string[] };
export type LayoutApplyReport = { created: number; synchronized: number; preserved: number; skipped: number; pageIds: string[] };
export type LayoutApplyResult = { workspace: WorkspaceDocument; report: LayoutApplyReport };

const now = () => new Date().toISOString();
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const clone = <T,>(value: T): T => structuredClone(value);
const emptyHtml = (html: string) => html.replace(/<br\s*\/?\s*>/gi, "").replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").trim() === "";
const close = (left: number | undefined, right: number | undefined) => left === right || (typeof left === "number" && Number.isFinite(left) && typeof right === "number" && Number.isFinite(right) && Math.abs(left - right) < .01);
const validFitLines = (value: unknown): value is NonNullable<TemplateFieldDefinition["fitLines"]> => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return finite(candidate.firstBaseline) && finite(candidate.pitch) && Number(candidate.firstBaseline) >= 0 && Number(candidate.pitch) > 0
    && (candidate.lineCount === undefined || (finite(candidate.lineCount) && Number.isInteger(candidate.lineCount) && Number(candidate.lineCount) >= 2));
};

export const MIN_TEMPLATE_FIELD_FONT_SIZE = 8;

export type FittedTemplateFieldTypography = Pick<TemplateFieldDefinition, "fontSize" | "lineHeight" | "padding"> & {
  editorHeight: number;
  contentHeight: number;
  fits: boolean;
};

/**
 * Produces a readable first-line style that fits the real nested editor box.
 * Field geometry stays authoritative; short rows compact their vertical
 * padding and leading before reducing the font.
 */
export function fitTemplateFieldTypography(rect: TemplateFieldDefinition["rect"], multiline: boolean): FittedTemplateFieldTypography {
  const editorHeight = textBlockEditorHeight(rect.height);
  const lineHeight = multiline ? 1.35 : 1.2;
  const preferredVerticalPadding = multiline ? 4 : 2;
  const maximumVerticalPadding = Math.max(0, (editorHeight - MIN_TEMPLATE_FIELD_FONT_SIZE * lineHeight) / 2);
  const verticalPadding = Math.round(Math.min(preferredVerticalPadding, maximumVerticalPadding) * 10) / 10;
  const availableLineHeight = Math.max(0, editorHeight - verticalPadding * 2);
  const fontSize = Math.max(MIN_TEMPLATE_FIELD_FONT_SIZE, Math.min(17, Math.floor(availableLineHeight / lineHeight * 10) / 10));
  const contentHeight = verticalPadding * 2 + fontSize * lineHeight;
  return {
    fontSize,
    lineHeight,
    padding: { top: verticalPadding, right: 10, bottom: verticalPadding, left: 10 },
    editorHeight,
    contentHeight,
    fits: contentHeight <= editorHeight + .01,
  };
}

/** Static first-line guard shared by the designer and model tests. */
export function templateFieldTypographyFits(field: Pick<TemplateFieldDefinition, "rect" | "fontSize" | "lineHeight" | "padding">) {
  const editorHeight = textBlockEditorHeight(field.rect.height);
  const required = field.padding.top + field.padding.bottom + (field.fontSize ?? 17) * (field.lineHeight ?? 1.6);
  return required <= editorHeight + .01;
}

export const defaultFieldPadding = (): TemplateFieldDefinition["padding"] => ({ top: 4, right: 10, bottom: 4, left: 10 });

const isLegacyAutomaticTypography = (field: TemplateFieldDefinition) => field.origin !== "manual"
  && field.fontSize === 17
  && field.lineHeight === 1.6
  && field.padding.top === 8
  && field.padding.right === 10
  && field.padding.bottom === 8
  && field.padding.left === 10
  && field.overflow === "clip";

/** Repairs only the exact earlier automatic preset, preserving user styling. */
export function upgradeAutomaticFieldTypography(field: TemplateFieldDefinition): TemplateFieldDefinition {
  if (!isLegacyAutomaticTypography(field)) return field;
  const fitted = fitTemplateFieldTypography(field.rect, field.multiline);
  const verticalAlign = field.origin === "raster" && field.id.startsWith("raster-cell-") && !field.multiline && field.verticalAlign === "baseline"
    ? "middle"
    : field.verticalAlign;
  return { ...field, fontSize: fitted.fontSize, lineHeight: fitted.lineHeight, padding: fitted.padding, overflow: "shrink", verticalAlign };
}

export function createTemplateField(partial: Partial<TemplateFieldDefinition> = {}): TemplateFieldDefinition {
  const rect = partial.rect ? clone(partial.rect) : { x: 82, y: 130, width: 300, height: 42 };
  const multiline = partial.multiline ?? true;
  const fitted = fitTemplateFieldTypography(rect, multiline);
  return {
    id: partial.id ?? createId("field"),
    name: partial.name?.trim() || "Writing field",
    placeholder: partial.placeholder,
    rect,
    rotation: partial.rotation ?? 0,
    fontFamily: partial.fontFamily,
    fontSize: partial.fontSize ?? fitted.fontSize,
    lineHeight: partial.lineHeight ?? fitted.lineHeight,
    lineSpacingMode: partial.lineSpacingMode,
    fitLines: partial.fitLines ? clone(partial.fitLines) : undefined,
    color: partial.color ?? "#242424",
    textAlign: partial.textAlign ?? "left",
    verticalAlign: partial.verticalAlign ?? "baseline",
    padding: partial.padding ? clone(partial.padding) : fitted.padding,
    multiline,
    overflow: partial.overflow ?? "grow",
    tabOrder: partial.tabOrder ?? 0,
    origin: partial.origin ?? "manual",
    confidence: partial.confidence,
  };
}

export function builtInTemplateGuides(template: PageTemplate): TemplateGuide[] {
  if (template === "ruled") return Array.from({ length: 31 }, (_, index) => ({ id: `ruled-${index + 1}`, axis: "y" as const, position: 32 * (index + 1), kind: "baseline" as const, label: "Ruled baseline" }));
  if (template === "grid") return [
    ...Array.from({ length: 31 }, (_, index): TemplateGuide => ({ id: `grid-x-${index}`, axis: "x", position: index * 26, kind: "line" })),
    ...Array.from({ length: 41 }, (_, index): TemplateGuide => ({ id: `grid-y-${index}`, axis: "y", position: index * 26, kind: "line" })),
  ];
  if (template === "dots") return Array.from({ length: 42 }, (_, index) => ({ id: `dots-y-${index}`, axis: "y" as const, position: index * 20, kind: "line" as const }));
  return [];
}

export function validateTemplateLayout(value: unknown, workspace?: WorkspaceDocument): LayoutValidation {
  const errors: string[] = [];
  if (!value || typeof value !== "object") return { valid: false, errors: ["A layout is required."] };
  const layout = value as Partial<TemplateLayout>;
  if (!layout.id || typeof layout.id !== "string") errors.push("Layout ID is required.");
  if (!layout.name?.trim()) errors.push("Layout name is required.");
  if (!layout.target || (layout.target.kind !== "built-in" && layout.target.kind !== "notebook-template")) errors.push("Layout target is invalid.");
  if (layout.target?.kind === "built-in" && !["plain", "ruled", "grid", "dots"].includes(layout.target.template)) errors.push("Built-in template target is invalid.");
  const notebookTarget = layout.target?.kind === "notebook-template" ? layout.target : undefined;
  if (notebookTarget && (!notebookTarget.templateId || (workspace && !workspace.notebookTemplates.some((template) => template.id === notebookTarget.templateId)))) errors.push("Notebook template target is invalid.");
  if (!Array.isArray(layout.pages) || !layout.pages.length) errors.push("A layout needs at least one page definition.");
  const fieldIds = new Set<string>();
  for (const page of layout.pages ?? []) {
    if (page.sourcePage !== "all" && (!Number.isInteger(page.sourcePage) || page.sourcePage < 1)) errors.push("Source page must be a positive number or all pages.");
    if (!Array.isArray(page.fields)) { errors.push("Fields must be an array."); continue; }
    for (const field of page.fields) {
      if (!field.id || fieldIds.has(field.id)) errors.push("Field IDs must be unique.");
      fieldIds.add(field.id);
      if (!field.name?.trim()) errors.push("Every field needs a name.");
      const rect = field.rect;
      if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(finite) || rect.width <= 0 || rect.height <= 0 || rect.x < 0 || rect.y < 0 || rect.x + rect.width > CANONICAL_PAGE_WIDTH || rect.y + rect.height > CANONICAL_PAGE_HEIGHT) errors.push(`Field “${field.name || field.id}” has invalid geometry.`);
      if (![field.rotation, field.fontSize, field.lineHeight].filter((item) => item !== undefined).every(finite)) errors.push(`Field “${field.name || field.id}” has invalid typography.`);
      if (field.lineSpacingMode !== undefined && field.lineSpacingMode !== "fixed" && field.lineSpacingMode !== "fit-lines") errors.push(`Field “${field.name || field.id}” has invalid line spacing mode.`);
      if (field.fitLines !== undefined && !validFitLines(field.fitLines)) errors.push(`Field “${field.name || field.id}” has invalid fitted line metadata.`);
      if (field.lineSpacingMode === "fit-lines" && !validFitLines(field.fitLines)) errors.push(`Field “${field.name || field.id}” needs fitted line metadata.`);
      if (!field.padding || !Object.values(field.padding).every((item) => finite(item) && item >= 0)) errors.push(`Field “${field.name || field.id}” has invalid padding.`);
      if (!Number.isInteger(field.tabOrder) || field.tabOrder < 0) errors.push(`Field “${field.name || field.id}” has invalid tab order.`);
    }
  }
  if (errors.length) return { valid: false, errors: [...new Set(errors)] };
  return { valid: true, layout: clone(layout as TemplateLayout) };
}

export function normalizeTemplateLayout(value: Partial<TemplateLayout>, workspace?: WorkspaceDocument): TemplateLayout {
  const timestamp = now();
  const layout: TemplateLayout = {
    id: value.id ?? createId("layout"),
    name: value.name?.trim() || "Untitled writing layout",
    target: value.target ?? { kind: "built-in", template: "plain" },
    version: Math.max(1, Math.floor(value.version ?? 1)),
    pages: (value.pages ?? [{ sourcePage: "all", fields: [], guides: [] }]).map((page) => ({
      sourcePage: page.sourcePage === "all" ? "all" : Math.max(1, Math.floor(page.sourcePage ?? 1)),
      fields: (page.fields ?? []).map((field, index) => upgradeAutomaticFieldTypography(createTemplateField({ ...field, tabOrder: field.tabOrder ?? index }))),
      guides: (page.guides ?? []).filter((guide) => guide && (guide.axis === "x" || guide.axis === "y") && finite(guide.position)).map((guide) => ({ ...guide, id: guide.id || createId("guide") })),
    })),
    instantiateOnNewPage: value.instantiateOnNewPage ?? false,
    createdAt: value.createdAt ?? timestamp,
    updatedAt: value.updatedAt ?? timestamp,
  };
  const validation = validateTemplateLayout(layout, workspace);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  return validation.layout;
}

export function layoutMatchesPage(layout: TemplateLayout, page: Page) {
  return layout.target.kind === "built-in"
    ? !page.notebookTemplateId && page.template === layout.target.template
    : page.notebookTemplateId === layout.target.templateId;
}

export const layoutSourcePageFor = (page: Page) => page.backgroundPageNumber ?? 1;

export function fieldsForPage(layout: TemplateLayout, page: Page) {
  if (!layoutMatchesPage(layout, page)) return [] as Array<{ field: TemplateFieldDefinition; sourcePage: number | "all" }>;
  const sourcePage = layoutSourcePageFor(page);
  return layout.pages.flatMap((definition) => definition.sourcePage === "all" || definition.sourcePage === sourcePage
    ? definition.fields.map((field) => ({ field, sourcePage: definition.sourcePage }))
    : []);
}

export function templateFieldSnapshot(field: TemplateFieldDefinition): TemplateFieldSnapshot {
  const { rect, rotation, fontFamily, fontSize, lineHeight, lineSpacingMode, fitLines, color, textAlign, verticalAlign, padding, multiline, overflow, placeholder } = field;
  return { rect: clone(rect), rotation, fontFamily, fontSize, lineHeight, lineSpacingMode, fitLines: fitLines ? clone(fitLines) : undefined, color, textAlign, verticalAlign, padding: clone(padding), multiline, overflow, placeholder };
}

const hasSameSnapshot = (block: TextBlock, snapshot: TemplateFieldSnapshot) =>
  close(block.x, snapshot.rect.x) && close(block.y, snapshot.rect.y) && close(block.width, snapshot.rect.width) && close(block.height, snapshot.rect.height) && close(block.rotation, snapshot.rotation)
  && block.fontFamily === snapshot.fontFamily && close(block.fontSize, snapshot.fontSize) && close(block.lineHeight, snapshot.lineHeight)
  && block.lineSpacingMode === snapshot.lineSpacingMode
  && JSON.stringify(block.fitLines) === JSON.stringify(snapshot.fitLines)
  && block.color === snapshot.color
  && block.textAlign === snapshot.textAlign && block.verticalAlign === snapshot.verticalAlign && block.overflow === snapshot.overflow
  && block.multiline === snapshot.multiline && block.placeholder === snapshot.placeholder
  && !!block.padding && close(block.padding.top, snapshot.padding.top) && close(block.padding.right, snapshot.padding.right) && close(block.padding.bottom, snapshot.padding.bottom) && close(block.padding.left, snapshot.padding.left);

export function isTemplateFieldCustomized(block: TextBlock) {
  return !!block.templateField && !hasSameSnapshot(block, block.templateField.snapshot);
}

export function isTemplateFieldAuthored(block: TextBlock) {
  return !emptyHtml(block.html);
}

const detachTemplateField = (block: TextBlock): TextBlock => {
  const detached = { ...block };
  delete detached.templateField;
  return detached;
};

export function createTemplateFieldBlock(field: TemplateFieldDefinition, layout: TemplateLayout, sourcePage: number | "all"): TextBlock {
  return {
    id: createId("block"), type: "text", kind: "body", html: "<div><br></div>",
    x: field.rect.x, y: field.rect.y, width: field.rect.width, height: field.rect.height, rotation: field.rotation,
    fontFamily: field.fontFamily, fontSize: field.fontSize, lineHeight: field.lineHeight, lineSpacingMode: field.lineSpacingMode, fitLines: field.fitLines ? clone(field.fitLines) : undefined, color: field.color,
    textAlign: field.textAlign, verticalAlign: field.verticalAlign, padding: clone(field.padding), overflow: field.overflow,
    placeholder: field.placeholder, multiline: field.multiline,
    templateField: { layoutId: layout.id, layoutVersion: layout.version, fieldId: field.id, sourcePage, snapshot: templateFieldSnapshot(field) },
  };
}

const synchronizeBlock = (block: TextBlock, field: TemplateFieldDefinition, layout: TemplateLayout, sourcePage: number | "all"): TextBlock => ({
  ...createTemplateFieldBlock(field, layout, sourcePage), id: block.id, html: block.html,
});

export function applyTemplateLayoutToPage(page: Page, layout: TemplateLayout): { page: Page; report: Omit<LayoutApplyReport, "pageIds"> } {
  const report = { created: 0, synchronized: 0, preserved: 0, skipped: 0 };
  if (!layoutMatchesPage(layout, page)) return { page, report: { ...report, skipped: 1 } };
  let blocks = page.blocks;
  for (const { field, sourcePage } of fieldsForPage(layout, page)) {
    const existing = blocks.find((block) => block.templateField?.layoutId === layout.id && block.templateField.fieldId === field.id);
    if (!existing) {
      blocks = [...blocks, createTemplateFieldBlock(field, layout, sourcePage)];
      report.created += 1;
      continue;
    }
    if (isTemplateFieldAuthored(existing) || isTemplateFieldCustomized(existing)) {
      report.preserved += 1;
      continue;
    }
    const next = synchronizeBlock(existing, field, layout, sourcePage);
    if (JSON.stringify(next) === JSON.stringify(existing)) report.skipped += 1;
    else { blocks = blocks.map((block) => block.id === existing.id ? next : block); report.synchronized += 1; }
  }
  return { page: blocks === page.blocks ? page : { ...page, blocks }, report };
}

export function applyTemplateLayout(workspace: WorkspaceDocument, layoutId: string, pageIds?: readonly string[]): LayoutApplyResult {
  const layout = workspace.templateLayouts.find((candidate) => candidate.id === layoutId);
  if (!layout) throw new Error("Writing layout was not found.");
  const allowed = pageIds ? new Set(pageIds) : null;
  const report: LayoutApplyReport = { created: 0, synchronized: 0, preserved: 0, skipped: 0, pageIds: [] };
  let changed = false;
  const notes = workspace.notes.map((note) => {
    const pages = note.pages.map((page) => {
      if (allowed && !allowed.has(page.id)) return page;
      const result = applyTemplateLayoutToPage(page, layout);
      report.created += result.report.created; report.synchronized += result.report.synchronized; report.preserved += result.report.preserved; report.skipped += result.report.skipped;
      if (layoutMatchesPage(layout, page)) report.pageIds.push(page.id);
      if (result.page !== page) changed = true;
      return result.page;
    });
    return pages.some((page, index) => page !== note.pages[index]) ? { ...note, pages } : note;
  });
  return { workspace: changed ? { ...workspace, notes, updatedAt: now() } : workspace, report };
}

export function instantiateLayoutsForNewPage(workspace: WorkspaceDocument, page: Page) {
  return workspace.templateLayouts.filter((layout) => layout.instantiateOnNewPage && layoutMatchesPage(layout, page))
    .reduce((current, layout) => applyTemplateLayoutToPage(current, layout).page, page);
}

/** A single atomic save point for layout creation or revision. */
export function saveTemplateLayout(workspace: WorkspaceDocument, draft: Partial<TemplateLayout>): { workspace: WorkspaceDocument; layout: TemplateLayout } {
  const existing = draft.id ? workspace.templateLayouts.find((layout) => layout.id === draft.id) : undefined;
  const layout = normalizeTemplateLayout({ ...draft, version: existing ? existing.version + 1 : draft.version ?? 1, createdAt: existing?.createdAt ?? draft.createdAt, updatedAt: now() }, workspace);
  const templateLayouts = existing ? workspace.templateLayouts.map((candidate) => candidate.id === layout.id ? layout : candidate) : [...workspace.templateLayouts, layout];
  return { workspace: { ...workspace, templateLayouts, updatedAt: now() }, layout };
}

/** Returns conflicts for a review UI; it never overwrites text or local geometry. */
export function layoutSynchronizationConflicts(workspace: WorkspaceDocument, layout: TemplateLayout): Array<{ pageId: string; blockId: string; reason: "removed" | "authored" | "customized" }> {
  const activeFields = new Set(layout.pages.flatMap((page) => page.fields.map((field) => field.id)));
  return workspace.notes.flatMap((note) => note.pages.flatMap((page) => page.blocks.flatMap((block): Array<{ pageId: string; blockId: string; reason: "removed" | "authored" | "customized" }> => {
    if (block.templateField?.layoutId !== layout.id) return [];
    if (!activeFields.has(block.templateField.fieldId)) return [{ pageId: page.id, blockId: block.id, reason: "removed" as const }];
    if (isTemplateFieldAuthored(block)) return [{ pageId: page.id, blockId: block.id, reason: "authored" as const }];
    if (isTemplateFieldCustomized(block)) return [{ pageId: page.id, blockId: block.id, reason: "customized" as const }];
    return [];
  })));
}

/** Safely removes empty unchanged instances for explicitly confirmed field removals; other boxes detach. */
export function detachOrRemoveMissingLayoutFields(workspace: WorkspaceDocument, layoutId: string, removedFieldIds: readonly string[], removeEmpty = false): WorkspaceDocument {
  const removed = new Set(removedFieldIds);
  let changed = false;
  const notes = workspace.notes.map((note) => {
    const pages = note.pages.map((page) => {
      const blocks = page.blocks.flatMap((block) => {
        if (block.templateField?.layoutId !== layoutId || !removed.has(block.templateField.fieldId)) return [block];
        changed = true;
        if (removeEmpty && !isTemplateFieldAuthored(block) && !isTemplateFieldCustomized(block)) return [];
        return [detachTemplateField(block)];
      });
      return blocks.length === page.blocks.length && blocks.every((block, index) => block === page.blocks[index]) ? page : { ...page, blocks };
    });
    return pages.some((page, index) => page !== note.pages[index]) ? { ...note, pages } : note;
  });
  return changed ? { ...workspace, notes, updatedAt: now() } : workspace;
}

export function deleteTemplateLayout(workspace: WorkspaceDocument, layoutId: string) {
  const withoutLayout = workspace.templateLayouts.filter((layout) => layout.id !== layoutId);
  if (withoutLayout.length === workspace.templateLayouts.length) return workspace;
  const notes = workspace.notes.map((note) => ({ ...note, pages: note.pages.map((page) => ({
    ...page,
    blocks: page.blocks.map((block) => block.templateField?.layoutId === layoutId ? detachTemplateField(block) : block),
  })) }));
  return { ...workspace, templateLayouts: withoutLayout, notes, updatedAt: now() };
}
