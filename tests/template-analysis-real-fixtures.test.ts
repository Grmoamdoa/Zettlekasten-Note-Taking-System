import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyzeImageTemplate,
  analyzeRasterInWorker,
  analyzeRasterPixels,
  canonicalRectToSource,
  clearTemplateAnalysisCache,
  formatFieldSuggestions,
  normalizeAnalysisResult,
  pdfFormFieldSuggestion,
  type FieldSuggestion,
  type RasterPixels,
  type SourceRect,
} from "../app/template-analysis";
import { renderedFirstLineBaselineOffset } from "../app/baseline-metrics";
import { applyTemplateLayout, saveTemplateLayout, templateFieldTypographyFits } from "../app/template-layout-model";
import { starterWorkspace } from "../app/starter-workspace";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis");
const rect = (x: number, y: number, width: number, height: number): SourceRect => ({ x, y, width, height });
const edges = (value: SourceRect) => [value.x, value.y, value.x + value.width, value.y + value.height] as const;
const iou = (left: SourceRect, right: SourceRect) => {
  const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  const overlap = width * height;
  return overlap / Math.max(1, left.width * left.height + right.width * right.height - overlap);
};

async function loadRaster(name: string, resize?: { width: number; height: number }) {
  let image = sharp(join(fixtures, name));
  if (resize) image = image.resize(resize.width, resize.height);
  const decoded = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
}

function actualSourceRects(pixels: RasterPixels) {
  const source = { width: pixels.width, height: pixels.height };
  return analyzeRasterPixels(pixels, source).suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, source));
}

function expectVisualMatch(actual: SourceRect[], expected: SourceRect[], tolerance = .55, minimumIou = .99) {
  const unmatched = new Set(actual.keys());
  const missing: SourceRect[] = [];
  expected.forEach((field) => {
    const match = [...unmatched].find((index) => edges(field).every((edge, edgeIndex) => Math.abs(edge - edges(actual[index])[edgeIndex]) <= tolerance) && iou(field, actual[index]) >= minimumIou);
    if (match === undefined) missing.push(field); else unmatched.delete(match);
  });
  expect({ missing, extras: [...unmatched].map((index) => actual[index]) }).toEqual({ missing: [], extras: [] });
}

const plannerHourly = [72, 142, 212, 281.5, 350.5, 420.5, 489.5, 559.5, 629.5, 698.5, 768.5, 837.5, 907.5, 976.5, 1_046.5, 1_116.5, 1_185.5];
const plannerDaily = [1_185.5, 1_255, 1_324, 1_394, 1_463, 1_533, 1_602, 1_671, 1_741, 1_810, 1_878, 1_949, 2_017, 2_088, 2_157.5];
const plannerFields = [
  ...plannerHourly.slice(0, -1).flatMap((top, index) => [rect(142, top, 1_165, plannerHourly[index + 1] - top), rect(1_394, top, 524, plannerHourly[index + 1] - top)]),
  ...plannerDaily.slice(0, -1).map((top, index) => rect(142, top, 1_776, plannerDaily[index + 1] - top)),
];

afterEach(() => {
  clearTemplateAnalysisCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("real imported-template visual fixtures", () => {
  it("keeps the committed complex planner byte-identical to the supplied image", async () => {
    const bytes = await readFile(join(fixtures, "complex-monthly-planner.png"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("0d3baeabf1a4e6daa15f1b5a37cce6d40ba1eeb4663098e020e9f1137051c666");
  });

  it("matches every measured field in the real supplied complex planner", async () => {
    const pixels = await loadRaster("complex-monthly-planner.png");
    const analysis = analyzeRasterPixels(pixels);
    expect(plannerFields).toHaveLength(46);
    expect(analysis.suggestions.every((suggestion) => suggestion.field.overflow === "shrink")).toBe(true);
    expect(analysis.suggestions.every((suggestion) => templateFieldTypographyFits(suggestion.field))).toBe(true);
    expectVisualMatch(analysis.suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels)), plannerFields);
  });

  it("offers three stable multiline regions without changing individual mode", async () => {
    const pixels = await loadRaster("complex-monthly-planner.png");
    const individual = analyzeRasterPixels(pixels).suggestions;
    const untouched = formatFieldSuggestions(individual, "individual");
    expect(untouched).toEqual(individual);
    expect(untouched).not.toBe(individual);

    const blocks = formatFieldSuggestions(individual, "text-blocks");
    expect(blocks.map((suggestion) => suggestion.reasons[0])).toEqual([
      "Merged 16 repeating rows",
      "Merged 16 repeating rows",
      "Merged 14 repeating rows",
    ]);
    expect(blocks.map((suggestion) => {
      const source = canonicalRectToSource(suggestion.field.rect, pixels);
      return { x: source.x, width: source.width, bottom: Math.round((source.y + source.height) * 10) / 10, multiline: suggestion.field.multiline, overflow: suggestion.field.overflow };
    })).toEqual([
      { x: 142, width: 1_165, bottom: 1_195.7, multiline: true, overflow: "clip" },
      { x: 1_394, width: 524, bottom: 1_195.7, multiline: true, overflow: "clip" },
      { x: 142, width: 1_776, bottom: 2_160, multiline: true, overflow: "clip" },
    ]);

    const baseline = (field: FieldSuggestion["field"]) => field.rect.y + renderedFirstLineBaselineOffset({
      fontFamily: field.fontFamily ?? "Inter",
      fontSize: field.fontSize ?? 17,
      lineHeight: field.lineHeight ?? 1.6,
      paddingTop: field.padding.top,
    });
    const firstHourly = [...individual].sort((left, right) => left.field.rect.y - right.field.rect.y || left.field.rect.x - right.field.rect.x)[0];
    expect(baseline(blocks[0].field)).toBeCloseTo(baseline(firstHourly.field), 5);
    expect(blocks.every((block) => block.field.lineSpacingMode === "fit-lines")).toBe(true);
    expect(blocks.map((block) => block.field.fitLines?.lineCount)).toEqual([16, 16, 14]);
    expect((blocks[0].field.fitLines!.pitch) * pixels.height / 1_060).toBeCloseTo(69.57, 1);
    expect((blocks[2].field.fitLines!.pitch) * pixels.height / 1_060).toBeCloseTo(69.35, 1);
  });

  it("groups only stable repeated lanes on varied real templates", async () => {
    const simple = analyzeRasterPixels(await loadRaster("simple-ruled.png")).suggestions;
    const simpleBlocks = formatFieldSuggestions(simple, "text-blocks");
    expect(simple).toHaveLength(8);
    expect(simpleBlocks).toHaveLength(1);
    expect(simpleBlocks[0].reasons[0]).toBe("Merged 8 repeating rows");

    const dense = analyzeRasterPixels(await loadRaster("dense-sixteen-column-grid.png")).suggestions;
    expect(formatFieldSuggestions(dense, "text-blocks")).toHaveLength(32);
    const mixed = analyzeRasterPixels(await loadRaster("colored-antialiased-form.png")).suggestions;
    expect(formatFieldSuggestions(mixed, "text-blocks")).toEqual(mixed);
  });

  it("matches real simple, merged, colored, and dense-grid PNG templates", async () => {
    const simple = await loadRaster("simple-ruled.png");
    expectVisualMatch(actualSourceRects(simple), [180, 260, 340, 420, 500, 580, 660, 740].map((y) => rect(158, y - 27.5, 563, 34)));

    const merged = await loadRaster("boxed-merged-form.png");
    expectVisualMatch(actualSourceRects(merged), [rect(99.5, 149.5, 400, 150), rect(499.5, 149.5, 400, 150), rect(99.5, 299.5, 400, 150), rect(499.5, 299.5, 400, 150), rect(99.5, 449.5, 800, 200)]);

    const colored = await loadRaster("colored-antialiased-form.png");
    expectVisualMatch(actualSourceRects(colored), [rect(109.5, 149.5, 470, 220), rect(619.5, 149.5, 470, 220), rect(109.5, 409.5, 980, 300)]);

    const grid = await loadRaster("dense-sixteen-column-grid.png");
    const gridFields = [179.5, 329.5].flatMap((y) => Array.from({ length: 16 }, (_, index) => rect(99.5 + index * 50, y, 50, 150)));
    expectVisualMatch(actualSourceRects(grid), gridFields);
  });

  it("keeps the complex manifest invariant across real resampling", async () => {
    const canonical = analyzeRasterPixels(await loadRaster("complex-monthly-planner.png")).suggestions.map((suggestion) => suggestion.field.rect);
    for (const size of [{ width: 1_440, height: 1_620 }, { width: 1_244, height: 1_400 }, { width: 960, height: 1_080 }]) {
      const resized = analyzeRasterPixels(await loadRaster("complex-monthly-planner.png", size)).suggestions.map((suggestion) => suggestion.field.rect);
      expect(resized).toHaveLength(46);
      // Resampling is lossy; one canonical unit is less than one source pixel
      // at every tested size and remains visually coincident at notebook scale.
      expectVisualMatch(resized, canonical, 1, .95);
    }
  });

  it("passes the real planner through the browser image-analysis path", async () => {
    const pixels = await loadRaster("complex-monthly-planner.png");
    class LoadedFixtureImage {
      decoding = ""; onload: (() => void) | null = null; onerror: (() => void) | null = null;
      get naturalWidth() { return pixels.width; } get naturalHeight() { return pixels.height; }
      set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    }
    vi.stubGlobal("Image", LoadedFixtureImage);
    vi.stubGlobal("Worker", undefined);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: () => ({ data: pixels.data }),
    } as unknown as CanvasRenderingContext2D);
    const result = await analyzeImageTemplate({ assetIdentity: "real-complex-planner", sourceUrl: "blob:real-complex-planner" });
    expect(result.suggestions).toHaveLength(46);
    expectVisualMatch(result.suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels)), plannerFields);
  });

  it("saves, applies, and reapplies the real 46-field layout without geometry drift or duplicates", async () => {
    const pixels = await loadRaster("complex-monthly-planner.png");
    const analysis = analyzeRasterPixels(pixels);
    const workspace = structuredClone(starterWorkspace);
    const page = workspace.notes[0].pages[0];
    workspace.notebookTemplates.push({ id: "real-planner-template", assetId: "real-planner-asset", fileId: "real-planner-file", name: "complex-monthly-planner.png", mime: "image/png", pageCount: 1, createdAt: "2026-08-10T00:00:00.000Z" });
    Object.assign(page, { template: "plain" as const, notebookTemplateId: "real-planner-template", backgroundAssetId: "real-planner-asset", backgroundMime: "image/png", backgroundPageNumber: 1, blocks: [] });
    const saved = saveTemplateLayout(workspace, {
      name: "Exact complex planner fields",
      target: { kind: "notebook-template", templateId: "real-planner-template" },
      pages: [{ sourcePage: 1, fields: analysis.suggestions.map((suggestion) => suggestion.field), guides: analysis.guides }],
      instantiateOnNewPage: false,
    });
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, [page.id]);
    const generated = applied.workspace.notes[0].pages[0].blocks.filter((block) => block.templateField?.layoutId === saved.layout.id);
    expect(applied.report.created).toBe(46);
    expect(generated.map((block) => ({ x: block.x, y: block.y, width: block.width, height: block.height }))).toEqual(saved.layout.pages[0].fields.map((field) => field.rect));
    const reapplied = applyTemplateLayout(structuredClone(applied.workspace), saved.layout.id, [page.id]);
    expect(reapplied.report.created).toBe(0);
    expect(reapplied.workspace.notes[0].pages[0].blocks.filter((block) => block.templateField?.layoutId === saved.layout.id)).toHaveLength(46);
  });

  it("saves, applies, and reapplies the real three-block format with its measured leading", async () => {
    const pixels = await loadRaster("complex-monthly-planner.png");
    const blocks = formatFieldSuggestions(analyzeRasterPixels(pixels).suggestions, "text-blocks");
    const workspace = structuredClone(starterWorkspace);
    const page = workspace.notes[0].pages[0];
    workspace.notebookTemplates.push({ id: "real-block-template", assetId: "real-block-asset", fileId: "real-block-file", name: "complex-monthly-planner.png", mime: "image/png", pageCount: 1, createdAt: "2026-08-10T00:00:00.000Z" });
    Object.assign(page, { template: "plain" as const, notebookTemplateId: "real-block-template", backgroundAssetId: "real-block-asset", backgroundMime: "image/png", backgroundPageNumber: 1, blocks: [] });
    const saved = saveTemplateLayout(workspace, {
      name: "Planner text blocks",
      target: { kind: "notebook-template", templateId: "real-block-template" },
      pages: [{ sourcePage: 1, fields: blocks.map((suggestion) => suggestion.field), guides: [] }],
      instantiateOnNewPage: false,
    });
    const applied = applyTemplateLayout(saved.workspace, saved.layout.id, [page.id]);
    const generated = applied.workspace.notes[0].pages[0].blocks.filter((block) => block.templateField?.layoutId === saved.layout.id);
    expect(applied.report.created).toBe(3);
    expect(generated.map((block) => ({ multiline: block.multiline, overflow: block.overflow, lineHeight: block.lineHeight }))).toEqual(
      saved.layout.pages[0].fields.map((field) => ({ multiline: true, overflow: "clip", lineHeight: field.lineHeight })),
    );
    const reapplied = applyTemplateLayout(structuredClone(applied.workspace), saved.layout.id, [page.id]);
    expect(reapplied.report.created).toBe(0);
    expect(reapplied.workspace.notes[0].pages[0].blocks.filter((block) => block.templateField?.layoutId === saved.layout.id)).toHaveLength(3);
  });

  it("preserves nonempty geometry across the worker structured-clone boundary", async () => {
    const pixels = await loadRaster("boxed-merged-form.png");
    const synchronous = analyzeRasterPixels(pixels);
    class GeometryWorker {
      onmessage: ((event: MessageEvent<{ type: "result"; suggestions: FieldSuggestion[]; guides: ReturnType<typeof analyzeRasterPixels>["guides"] }>) => void) | null = null;
      onerror: (() => void) | null = null;
      terminate = vi.fn();
      postMessage = vi.fn((message: { pixels: RasterPixels; source: { width: number; height: number } }) => {
        const cloned = structuredClone(message);
        const analyzed = analyzeRasterPixels(cloned.pixels, cloned.source);
        queueMicrotask(() => this.onmessage?.({ data: { type: "result", ...analyzed } } as MessageEvent<{ type: "result"; suggestions: FieldSuggestion[]; guides: typeof analyzed.guides }>));
      });
    }
    vi.stubGlobal("Worker", GeometryWorker);
    const result = await analyzeRasterInWorker({ assetIdentity: "real-worker-grid", page: 1, pixels });
    expect(result.suggestions.map((suggestion) => suggestion.field.rect)).toEqual(synchronous.suggestions.map((suggestion) => suggestion.field.rect));
  });

  it("reads real AcroForm widgets and removes their raster duplicates", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const bytes = new Uint8Array(await readFile(join(fixtures, "fillable-vector-form.pdf")));
    const loadingTask = pdfjs.getDocument({ data: bytes });
    const document = await loadingTask.promise;
    try {
      const page = await document.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const annotations = await page.getAnnotations();
      const forms = annotations.flatMap((annotation, index) => annotation.subtype === "Widget" && annotation.rect
        ? [pdfFormFieldSuggestion({ id: `real-form-${index}`, name: annotation.fieldName, rect: annotation.rect as [number, number, number, number], viewport, multiline: annotation.multiLine })] : []);
      expect(forms.map((suggestion) => suggestion.field.name).sort()).toEqual(["due_date", "notes", "owner", "project_name"]);
      expect(forms.every((suggestion) => suggestion.field.overflow === "shrink")).toBe(true);
      expectVisualMatch(forms.map((suggestion) => canonicalRectToSource(suggestion.field.rect, viewport)), [rect(138, 116, 420, 26), rect(104, 164, 190, 26), rect(388, 164, 170, 26), rect(54, 242, 504, 160)]);

      const rendered = await loadRaster("fillable-vector-form-rendered.png");
      const raster = analyzeRasterPixels(rendered).suggestions;
      const normalized = normalizeAnalysisResult({ suggestions: [...forms, ...raster], guides: [], cacheKey: "real-pdf", sourcePage: 1, warnings: [] });
      expect(normalized.suggestions.filter((suggestion) => suggestion.origin === "pdf-form")).toHaveLength(4);
      expect(normalized.suggestions.filter((suggestion) => suggestion.origin === "raster")).toHaveLength(6);
    } finally { await loadingTask.destroy(); }
  });
});
