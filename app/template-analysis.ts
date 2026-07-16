import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, TemplateFieldDefinition, TemplateGuide, createTemplateField } from "./template-layout-model";

export const TEMPLATE_ANALYSIS_VERSION = "1";

export type SourceRect = { x: number; y: number; width: number; height: number };
export type SourceSize = { width: number; height: number };
export type AnalysisOrigin = "pdf-form" | "pdf-vector" | "raster" | "ocr";
export type FieldSuggestion = { id: string; field: TemplateFieldDefinition; confidence: number; origin: AnalysisOrigin; selected: boolean; reasons: string[] };
export type AnalysisResult = { suggestions: FieldSuggestion[]; guides: TemplateGuide[]; cacheKey: string; sourcePage: number; sourcePageCount?: number; warnings: string[] };
export type RasterPixels = { width: number; height: number; data: Uint8ClampedArray };

const cache = new Map<string, AnalysisResult>();
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "field";

export function templateAnalysisCacheKey(assetIdentity: string, page: number, transform: SourceSize, version = TEMPLATE_ANALYSIS_VERSION) {
  return `${version}:${assetIdentity}:${page}:${Math.round(transform.width)}x${Math.round(transform.height)}`;
}

/** This is exactly the non-uniform 820×1060 mapping used by PNG/PDF template rendering. */
export function sourceRectToCanonical(rect: SourceRect, source: SourceSize) {
  return {
    x: rect.x * CANONICAL_PAGE_WIDTH / source.width,
    y: rect.y * CANONICAL_PAGE_HEIGHT / source.height,
    width: rect.width * CANONICAL_PAGE_WIDTH / source.width,
    height: rect.height * CANONICAL_PAGE_HEIGHT / source.height,
  };
}

export function canonicalRectToSource(rect: SourceRect, source: SourceSize) {
  return {
    x: rect.x * source.width / CANONICAL_PAGE_WIDTH,
    y: rect.y * source.height / CANONICAL_PAGE_HEIGHT,
    width: rect.width * source.width / CANONICAL_PAGE_WIDTH,
    height: rect.height * source.height / CANONICAL_PAGE_HEIGHT,
  };
}

export function formFieldSuggestion(input: { id?: string; name?: string; rect: [number, number, number, number]; source: SourceSize; multiline?: boolean; alignment?: "left" | "center" | "right" }) : FieldSuggestion {
  const [x1, y1, x2, y2] = input.rect;
  // PDF rectangles originate at bottom-left; the rendered template originates at top-left.
  const canonical = sourceRectToCanonical({ x: Math.min(x1, x2), y: input.source.height - Math.max(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }, input.source);
  const name = input.name?.trim() || "PDF field";
  const field = createTemplateField({
    id: input.id || `pdf-form-${safe(name)}`,
    name,
    rect: canonical,
    multiline: input.multiline ?? canonical.height > 56,
    textAlign: input.alignment ?? "left",
    origin: "pdf-form",
    confidence: 1,
  });
  return { id: field.id, field, confidence: 1, origin: "pdf-form", selected: true, reasons: ["PDF form widget"] };
}

/**
 * PDF.js owns crop-box and rotation handling.  Analysis always converts PDF
 * coordinates through the same viewport space that PdfPreview renders before
 * applying the canonical notebook transform.
 */
export type PdfViewport = {
  width: number;
  height: number;
  convertToViewportRectangle?: (rectangle: [number, number, number, number]) => number[];
  convertToViewportPoint?: (x: number, y: number) => readonly number[];
};

export function pdfViewportRectangleToSource(rect: [number, number, number, number], viewport: PdfViewport): SourceRect {
  const converted = viewport.convertToViewportRectangle?.(rect);
  // The fallback only supports deliberately minimal test doubles. Real PDF.js
  // always supplies the conversion methods above, including rotation/crop-box.
  const [x1, y1, x2, y2] = converted && converted.length >= 4 ? converted : rect;
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}

export function pdfFormFieldSuggestion(input: Omit<Parameters<typeof formFieldSuggestion>[0], "rect" | "source"> & { rect: [number, number, number, number]; viewport: PdfViewport }): FieldSuggestion {
  const source = { width: input.viewport.width, height: input.viewport.height };
  const sourceRect = pdfViewportRectangleToSource(input.rect, input.viewport);
  const canonical = sourceRectToCanonical(sourceRect, source);
  const name = input.name?.trim() || "PDF field";
  const field = createTemplateField({
    id: input.id || `pdf-form-${safe(name)}`,
    name,
    rect: canonical,
    multiline: input.multiline ?? canonical.height > 56,
    textAlign: input.alignment ?? "left",
    origin: "pdf-form",
    confidence: 1,
  });
  return { id: field.id, field, confidence: 1, origin: "pdf-form", selected: true, reasons: ["PDF form widget"] };
}

export function vectorRuleSuggestions(input: { source: SourceSize; rules: SourceRect[]; labels?: Array<{ text: string; x: number; y: number }> }): FieldSuggestion[] {
  return input.rules.flatMap((rule, index) => {
    if (rule.width < input.source.width * .12 || rule.height > input.source.height * .07) return [];
    const nearby = input.labels?.filter((label) => label.y >= rule.y - 28 && label.y <= rule.y + 28 && label.x <= rule.x + 12).sort((left, right) => right.x - left.x)[0];
    const confidence = nearby ? .78 : .56;
    const canonical = sourceRectToCanonical({ x: rule.x, y: Math.max(0, rule.y - 20), width: rule.width, height: Math.max(32, rule.height + 28) }, input.source);
    const field = createTemplateField({ id: `pdf-vector-${index + 1}`, name: nearby?.text?.replace(/[:\s]+$/, "") || `Writing field ${index + 1}`, rect: canonical, multiline: false, verticalAlign: "baseline", origin: "pdf-vector", confidence });
    return [{ id: field.id, field, confidence, origin: "pdf-vector" as const, selected: confidence >= .75, reasons: nearby ? ["Label adjacent to vector rule"] : ["Unlabeled horizontal vector rule"] }];
  });
}

const luminance = (pixels: RasterPixels, x: number, y: number) => {
  const offset = (y * pixels.width + x) * 4;
  return pixels.data[offset] * .2126 + pixels.data[offset + 1] * .7152 + pixels.data[offset + 2] * .0722;
};

type RasterRun = { axis: "horizontal" | "vertical"; position: number; start: number; end: number; density: number };
type RasterAnalysis = { suggestions: FieldSuggestion[]; guides: TemplateGuide[] };

const longestInkRun = (pixels: RasterPixels, axis: RasterRun["axis"], position: number) => {
  const limit = axis === "horizontal" ? pixels.width : pixels.height;
  let longestStart = 0; let longestEnd = 0; let start = -1;
  for (let offset = 2; offset < limit - 2; offset += 1) {
    const dark = luminance(pixels, axis === "horizontal" ? offset : position, axis === "horizontal" ? position : offset) < 150;
    if (dark && start < 0) start = offset;
    if ((!dark || offset === limit - 3) && start >= 0) {
      const end = dark ? offset + 1 : offset;
      if (end - start > longestEnd - longestStart) { longestStart = start; longestEnd = end; }
      start = -1;
    }
  }
  return { start: longestStart, end: longestEnd };
};

const clusteredRuns = (runs: RasterRun[], tolerance = 3) => runs.reduce<RasterRun[]>((grouped, run) => {
  const previous = grouped.at(-1);
  if (previous && run.position - previous.position <= tolerance && Math.abs(run.start - previous.start) <= 10 && Math.abs(run.end - previous.end) <= 10) {
    previous.position = Math.round((previous.position + run.position) / 2);
    previous.start = Math.min(previous.start, run.start); previous.end = Math.max(previous.end, run.end); previous.density = Math.max(previous.density, run.density);
  } else grouped.push({ ...run });
  return grouped;
}, []);

const sourceGuide = (id: string, axis: "x" | "y", position: number, kind: TemplateGuide["kind"], source: SourceSize): TemplateGuide => ({
  id,
  axis,
  position: axis === "x" ? position * CANONICAL_PAGE_WIDTH / source.width : position * CANONICAL_PAGE_HEIGHT / source.height,
  kind,
});

const overlaps = (left: SourceRect, right: SourceRect) => {
  const x = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const y = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  return x * y / Math.max(1, left.width * left.height + right.width * right.height - x * y);
};

/** Local rectangle/cell and line detector for scanned PNG/PDF raster pages. */
export function analyzeRasterPixels(pixels: RasterPixels, source: SourceSize = { width: pixels.width, height: pixels.height }): RasterAnalysis {
  if (!pixels.width || !pixels.height || pixels.data.length < pixels.width * pixels.height * 4) return { suggestions: [], guides: [] };
  const horizontal = clusteredRuns(Array.from({ length: Math.max(0, pixels.height - 6) }, (_, index) => index + 3).flatMap((y) => {
    const { start, end } = longestInkRun(pixels, "horizontal", y); const width = end - start;
    return width >= pixels.width * .18 && width < pixels.width * .92 ? [{ axis: "horizontal" as const, position: y, start, end, density: width / pixels.width }] : [];
  })).filter((run) => run.position > pixels.height * .04 && run.position < pixels.height * .96);
  const vertical = clusteredRuns(Array.from({ length: Math.max(0, pixels.width - 6) }, (_, index) => index + 3).flatMap((x) => {
    const { start, end } = longestInkRun(pixels, "vertical", x); const height = end - start;
    return height >= pixels.height * .045 && height < pixels.height * .92 ? [{ axis: "vertical" as const, position: x, start, end, density: height / pixels.height }] : [];
  })).filter((run) => run.position > pixels.width * .04 && run.position < pixels.width * .96);

  const cells: SourceRect[] = [];
  // Adjacent horizontal boundaries form a row/cell. Pairing every later line
  // would create nested 2-, 3-, … row boxes in grids and quadratic work.
  for (let topIndex = 0; topIndex + 1 < horizontal.length; topIndex += 1) {
    const top = horizontal[topIndex]; const bottom = horizontal[topIndex + 1];
    const height = bottom.position - top.position;
    if (height < 16 || height > pixels.height * .58) continue;
    const left = Math.max(top.start, bottom.start); const right = Math.min(top.end, bottom.end);
    const width = right - left;
    if (width < pixels.width * .16 || width > pixels.width * .9) continue;
    const leftBoundary = vertical.find((line) => Math.abs(line.position - left) <= 6 && line.start <= top.position + 5 && line.end >= bottom.position - 5);
    const rightBoundary = vertical.find((line) => Math.abs(line.position - right) <= 6 && line.start <= top.position + 5 && line.end >= bottom.position - 5);
    if (!leftBoundary || !rightBoundary) continue;
    const cell = { x: Math.max(0, Math.min(leftBoundary.position, rightBoundary.position) + 1), y: top.position + 1, width: Math.abs(rightBoundary.position - leftBoundary.position) - 2, height: height - 2 };
    if (cell.width < pixels.width * .12 || cell.height < 12 || cell.x < pixels.width * .025 || cell.y < pixels.height * .025 || cell.x + cell.width > pixels.width * .975 || cell.y + cell.height > pixels.height * .975) continue;
    const contains = (outer: SourceRect, inner: SourceRect) => outer.x <= inner.x + 2 && outer.y <= inner.y + 2 && outer.x + outer.width >= inner.x + inner.width - 2 && outer.y + outer.height >= inner.y + inner.height - 2;
    if (!cells.some((existing) => overlaps(existing, cell) > .86 || contains(existing, cell) || contains(cell, existing))) cells.push(cell);
  }

  const suggestions: FieldSuggestion[] = [];
  cells.forEach((cell, index) => {
    const canonical = sourceRectToCanonical(cell, source);
    const multiline = cell.height >= Math.max(52, pixels.height * .075);
    const confidence = .87;
    const field = createTemplateField({ id: `raster-cell-${index + 1}`, name: `Writing field ${index + 1}`, rect: canonical, multiline, verticalAlign: multiline ? "top" : "baseline", origin: "raster", confidence });
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected: true, reasons: ["Detected rectangular writing cell", multiline ? "Tall cell supports multiple lines" : "Paired horizontal and vertical boundaries"] });
  });
  const rules = horizontal.filter((row) => !cells.some((cell) => Math.abs(row.position - cell.y) < 5 || Math.abs(row.position - (cell.y + cell.height)) < 5));
  rules.forEach((row) => {
    const repeated = rules.filter((other) => Math.abs(other.end - other.start - (row.end - row.start)) < 18).length;
    const confidence = clamp(.5 + Math.min(.22, repeated * .05) + Math.min(.18, row.density * .2), 0, .9);
    const sourceRect = { x: row.start, y: Math.max(0, row.position - 27), width: row.end - row.start, height: 34 };
    if (cells.some((cell) => overlaps(cell, sourceRect) > .58)) return;
    const rect = sourceRectToCanonical(sourceRect, source);
    const field = createTemplateField({ id: `raster-rule-${suggestions.length + 1}`, name: `Writing field ${suggestions.length + 1}`, rect, multiline: false, verticalAlign: "baseline", origin: "raster", confidence });
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected: confidence >= .75, reasons: repeated > 1 ? ["Repeated horizontal writing rule"] : ["Horizontal writing rule"] });
  });
  const guides = [
    ...vertical.map((line, index) => sourceGuide(`raster-v-${index + 1}`, "x", line.position, "edge", source)),
    ...horizontal.map((line, index) => sourceGuide(`raster-h-${index + 1}`, "y", line.position, "line", source)),
  ];
  return { suggestions: suggestions.sort((left, right) => right.confidence - left.confidence || left.id.localeCompare(right.id)), guides };
}

export function suggestRasterFields(pixels: RasterPixels, source: SourceSize = { width: pixels.width, height: pixels.height }): FieldSuggestion[] {
  return analyzeRasterPixels(pixels, source).suggestions;
}

export function normalizeAnalysisResult(input: Omit<AnalysisResult, "suggestions"> & { suggestions: FieldSuggestion[] }): AnalysisResult {
  const seen = new Set<string>();
  const suggestions = input.suggestions.filter((suggestion) => {
    const rect = suggestion.field.rect;
    const key = `${Math.round(rect.x / 8)}:${Math.round(rect.y / 8)}:${Math.round(rect.width / 8)}:${Math.round(rect.height / 8)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return rect.width > 12 && rect.height > 12;
  }).sort((left, right) => right.confidence - left.confidence || left.id.localeCompare(right.id));
  return { ...input, suggestions };
}

export function cachedAnalysis(cacheKey: string) { return cache.get(cacheKey); }
export function clearTemplateAnalysisCache(assetIdentity?: string) {
  if (!assetIdentity) { cache.clear(); return; }
  [...cache.keys()].filter((key) => key.includes(`:${assetIdentity}:`)).forEach((key) => cache.delete(key));
}

export async function analyzeRasterInWorker(input: { assetIdentity: string; page: number; pixels: RasterPixels; source?: SourceSize; signal?: AbortSignal; onProgress?: (progress: number) => void }): Promise<AnalysisResult> {
  const source = input.source ?? { width: input.pixels.width, height: input.pixels.height };
  const cacheKey = templateAnalysisCacheKey(input.assetIdentity, input.page, source);
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  if (input.signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  // Workers are only constructed after an explicit suggestion request; regular editing never loads them.
  if (typeof Worker === "undefined") {
    const raster = analyzeRasterPixels(input.pixels, source);
    const result = normalizeAnalysisResult({ suggestions: raster.suggestions, guides: raster.guides, cacheKey, sourcePage: input.page, warnings: ["Worker unavailable; used local synchronous analysis."] });
    cache.set(cacheKey, result); return result;
  }
  return new Promise<AnalysisResult>((resolve, reject) => {
    const worker = new Worker(new URL("./template-analysis.worker.ts", import.meta.url), { type: "module" });
    const cancel = () => { worker.terminate(); reject(new DOMException("Analysis cancelled", "AbortError")); };
    input.signal?.addEventListener("abort", cancel, { once: true });
    worker.onmessage = (event: MessageEvent<{ type: "progress"; value: number } | { type: "result"; suggestions: FieldSuggestion[]; guides: TemplateGuide[] }>) => {
      if (event.data.type === "progress") { input.onProgress?.(event.data.value); return; }
      const result = normalizeAnalysisResult({ suggestions: event.data.suggestions, guides: event.data.guides, cacheKey, sourcePage: input.page, warnings: [] });
      cache.set(cacheKey, result); input.signal?.removeEventListener("abort", cancel); worker.terminate(); resolve(result);
    };
    worker.onerror = () => { input.signal?.removeEventListener("abort", cancel); worker.terminate(); reject(new Error("Local template analysis failed.")); };
    input.onProgress?.(.05);
    worker.postMessage({ pixels: input.pixels, source });
  });
}

type PdfLikePage = {
  getViewport: (options: { scale: number }) => PdfViewport;
  getAnnotations: () => Promise<Array<{ subtype?: string; fieldName?: string; rect?: [number, number, number, number]; multiLine?: boolean; textAlignment?: number }>>;
  getTextContent: () => Promise<{ items: Array<{ str?: string; transform?: number[]; width?: number }> }>;
  getOperatorList?: () => Promise<{ fnArray: number[]; argsArray: unknown[] }>;
  render: (options: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<unknown>; cancel: () => void };
};

const textAlignment = (alignment?: number): "left" | "center" | "right" => alignment === 1 ? "center" : alignment === 2 ? "right" : "left";

/** Isolates intentionally conservative PDF.js operator inspection behind this module. */
const pdfViewportPoint = (viewport: PdfViewport, x: number, y: number): [number, number] => {
  const converted = viewport.convertToViewportPoint?.(x, y);
  return converted && converted.length >= 2 ? [converted[0], converted[1]] : [x, y];
};

async function extractPdfVectorRules(pdfjs: { OPS?: Record<string, number> }, page: PdfLikePage, viewport: PdfViewport) {
  if (!page.getOperatorList || !pdfjs.OPS?.constructPath) return [] as SourceRect[];
  try {
    const operators = await page.getOperatorList();
    const lines: SourceRect[] = [];
    operators.fnArray.forEach((operation, index) => {
      if (operation !== pdfjs.OPS!.constructPath) return;
      const args = operators.argsArray[index];
      if (!Array.isArray(args) || !Array.isArray(args[1])) return;
      const coordinates = args[1].filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      for (let coordinate = 0; coordinate + 3 < coordinates.length; coordinate += 4) {
        const [pdfX1, pdfY1, pdfX2, pdfY2] = coordinates.slice(coordinate, coordinate + 4);
        const [x1, y1] = pdfViewportPoint(viewport, pdfX1, pdfY1);
        const [x2, y2] = pdfViewportPoint(viewport, pdfX2, pdfY2);
        if (Math.abs(y1 - y2) > 3 || Math.abs(x2 - x1) < viewport.width * .12) continue;
        lines.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: 2 });
      }
    });
    return lines;
  } catch { return []; }
}

async function rasterizePdfPage(page: PdfLikePage, source: SourceSize, signal?: AbortSignal): Promise<RasterPixels> {
  if (signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  const scale = Math.max(1, Math.min(2, 1400 / Math.max(source.width, source.height)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas analysis is unavailable.");
  const task = page.render({ canvas, canvasContext: context, viewport });
  const cancel = () => task.cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  try { await task.promise; } finally { signal?.removeEventListener("abort", cancel); }
  if (signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
}

export async function analyzePdfTemplate(input: { assetIdentity: string; sourceUrl: string; page: number; signal?: AbortSignal; onProgress?: (progress: number) => void }): Promise<AnalysisResult> {
  if (input.signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // PDF.js is deliberately lazy-loaded. An abort may arrive while that module
  // resolves, before there is a loading task to cancel.
  if (input.signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  input.onProgress?.(.05);
  const task = pdfjs.getDocument({ url: input.sourceUrl });
  let rejectAbort: ((reason: DOMException) => void) | undefined;
  const aborted = new Promise<never>((_, reject) => { rejectAbort = reject; });
  const cancel = () => { void task.destroy(); rejectAbort?.(new DOMException("Analysis cancelled", "AbortError")); };
  input.signal?.addEventListener("abort", cancel, { once: true });
  try {
    const document = await Promise.race([task.promise, aborted]);
    const sourcePageCount = Math.max(1, Number(document.numPages) || 1);
    const page = await document.getPage(Math.min(input.page, sourcePageCount)) as PdfLikePage;
    const viewport = page.getViewport({ scale: 1 });
    const source = { width: viewport.width, height: viewport.height };
    const cacheKey = templateAnalysisCacheKey(input.assetIdentity, input.page, source);
    const cached = cache.get(cacheKey);
    if (cached) return { ...cached, sourcePageCount };
    input.onProgress?.(.2);
    const annotations = await page.getAnnotations();
    const formSuggestions = annotations.flatMap((annotation, index) => annotation.subtype === "Widget" && annotation.rect
      ? [pdfFormFieldSuggestion({ id: `pdf-form-${index + 1}`, name: annotation.fieldName, rect: annotation.rect, viewport, multiline: annotation.multiLine, alignment: textAlignment(annotation.textAlignment) })] : []);
    input.onProgress?.(.42);
    const textContent = await page.getTextContent();
    const labels = textContent.items.flatMap((item) => {
      const transform = item.transform ?? [];
      if (!item.str || transform.length < 6) return [];
      const [x, y] = pdfViewportPoint(viewport, transform[4], transform[5]);
      return [{ text: item.str, x, y }];
    });
    const vectorRules = await extractPdfVectorRules(pdfjs, page, viewport);
    const vectorSuggestions = vectorRuleSuggestions({ source, rules: vectorRules, labels });
    input.onProgress?.(.58);
    const pixels = await rasterizePdfPage(page, source, input.signal);
    const raster = await analyzeRasterInWorker({ assetIdentity: `${input.assetIdentity}-raster`, page: input.page, pixels, source: { width: pixels.width, height: pixels.height }, signal: input.signal, onProgress: (progress) => input.onProgress?.(.58 + progress * .42) });
    const result = normalizeAnalysisResult({ suggestions: [...formSuggestions, ...vectorSuggestions, ...raster.suggestions], guides: raster.guides, cacheKey, sourcePage: input.page, sourcePageCount, warnings: raster.warnings });
    cache.set(cacheKey, result);
    return result;
  } finally {
    input.signal?.removeEventListener("abort", cancel);
    void task.destroy();
  }
}

export async function analyzeImageTemplate(input: { assetIdentity: string; sourceUrl: string; page?: number; signal?: AbortSignal; onProgress?: (progress: number) => void }): Promise<AnalysisResult> {
  if (typeof document === "undefined") throw new Error("Image analysis requires a browser canvas.");
  const page = input.page ?? 1;
  const image = new Image();
  image.decoding = "async";
  let abort: (() => void) | undefined;
  const loaded = new Promise<void>((resolve, reject) => {
    abort = () => { image.src = ""; reject(new DOMException("Analysis cancelled", "AbortError")); };
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Template image could not be read."));
  });
  image.src = input.sourceUrl;
  input.signal?.addEventListener("abort", abort!, { once: true });
  try { await loaded; } finally { input.signal?.removeEventListener("abort", abort!); }
  if (input.signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
  const scale = Math.max(1, Math.min(2, 1400 / Math.max(image.naturalWidth, image.naturalHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas analysis is unavailable.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  input.onProgress?.(.18);
  return analyzeRasterInWorker({ assetIdentity: input.assetIdentity, page, pixels: { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data }, source: { width: canvas.width, height: canvas.height }, signal: input.signal, onProgress: (progress) => input.onProgress?.(.18 + progress * .82) });
}
