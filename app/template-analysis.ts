import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, TemplateFieldDefinition, TemplateGuide, createTemplateField } from "./template-layout-model";
import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "./baseline-metrics";

export const TEMPLATE_ANALYSIS_VERSION = "3";

export type SourceRect = { x: number; y: number; width: number; height: number };
export type SourceSize = { width: number; height: number };
export type AnalysisOrigin = "pdf-form" | "pdf-vector" | "raster" | "ocr";
export type SuggestionFormat = "individual" | "text-blocks";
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
    overflow: "shrink",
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
  const first = !converted && viewport.convertToViewportPoint?.(rect[0], rect[1]);
  const second = !converted && viewport.convertToViewportPoint?.(rect[2], rect[3]);
  // PDF.js 6 exposes point conversion without rectangle conversion in some
  // builds. Converting both corners retains crop-box/rotation behavior; the raw
  // fallback remains only for deliberately minimal test doubles.
  const [x1, y1, x2, y2] = converted && converted.length >= 4
    ? converted
    : first && second && first.length >= 2 && second.length >= 2
      ? [first[0], first[1], second[0], second[1]]
      : rect;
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
    overflow: "shrink",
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
    const field = createTemplateField({ id: `pdf-vector-${index + 1}`, name: nearby?.text?.replace(/[:\s]+$/, "") || `Writing field ${index + 1}`, rect: canonical, multiline: false, verticalAlign: "baseline", overflow: "shrink", origin: "pdf-vector", confidence });
    return [{ id: field.id, field, confidence, origin: "pdf-vector" as const, selected: confidence >= .75, reasons: nearby ? ["Label adjacent to vector rule"] : ["Unlabeled horizontal vector rule"] }];
  });
}

type RasterRun = { axis: "horizontal" | "vertical"; position: number; start: number; end: number; density: number };
type RasterAnalysis = { suggestions: FieldSuggestion[]; guides: TemplateGuide[] };
type DetectedLine = RasterRun & { id: string; firstPosition: number; lastPosition: number };
type LineLevel = { position: number; lines: DetectedLine[] };

const median = (values: number[]) => {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Build one adaptive foreground mask up front. Transparent pixels are composed
 * over white, matching the notebook paper instead of being mistaken for black
 * ink. The median chooses the page's dominant polarity; long-run filtering
 * below removes ordinary text and isolated scan noise.
 */
const rasterInkMask = (pixels: RasterPixels) => {
  const count = pixels.width * pixels.height;
  const luminances = new Uint8Array(count);
  const histogram = new Uint32Array(256);
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const alpha = (pixels.data[offset + 3] ?? 255) / 255;
    const foreground = pixels.data[offset] * .2126 + pixels.data[offset + 1] * .7152 + pixels.data[offset + 2] * .0722;
    const value = Math.round(255 - (255 - foreground) * alpha);
    luminances[index] = value; histogram[value] += 1;
  }
  const percentile = (fraction: number) => {
    const target = Math.max(0, Math.min(count - 1, Math.round((count - 1) * fraction)));
    let seen = 0;
    for (let value = 0; value < histogram.length; value += 1) {
      seen += histogram[value];
      if (seen > target) return value;
    }
    return 255;
  };
  const background = percentile(.5);
  const darkContrast = background - percentile(.01);
  const lightContrast = percentile(.99) - background;
  const darkOnLight = background >= 128 || darkContrast >= lightContrast;
  const contrast = Math.max(darkContrast, lightContrast);
  const separation = clamp(contrast * .2, 12, 48);
  const threshold = darkOnLight ? background - separation : background + separation;
  const mask = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) mask[index] = darkOnLight ? Number(luminances[index] <= threshold) : Number(luminances[index] >= threshold);
  return mask;
};

/** Preserve every meaningful run on every scanline, bridging tiny raster seams. */
const directionalRuns = (mask: Uint8Array, width: number, height: number, axis: RasterRun["axis"]) => {
  const lineCount = axis === "horizontal" ? height : width;
  const limit = axis === "horizontal" ? width : height;
  const minimumLength = Math.max(12, Math.round(limit * (axis === "horizontal" ? .055 : .025)));
  const gapTolerance = Math.max(3, Math.round(limit * .004));
  const runs: RasterRun[] = [];
  for (let position = 0; position < lineCount; position += 1) {
    let start = -1; let lastInk = -1; let ink = 0;
    const finish = () => {
      if (start < 0 || lastInk < start) return;
      const end = lastInk + 1; const length = end - start; const density = ink / Math.max(1, length);
      if (length >= minimumLength && density >= .68) runs.push({ axis, position, start, end, density });
      start = -1; lastInk = -1; ink = 0;
    };
    for (let offset = 0; offset < limit; offset += 1) {
      const index = axis === "horizontal" ? position * width + offset : offset * width + position;
      if (mask[index]) {
        if (start < 0) start = offset;
        lastInk = offset; ink += 1;
      } else if (start >= 0 && offset - lastInk > gapTolerance) finish();
    }
    finish();
  }
  return runs;
};

/** Merge adjacent scanline runs into one stroke while retaining disjoint segments. */
const detectedLines = (runs: RasterRun[], axisLength: number, crossLength: number) => {
  type Cluster = { axis: RasterRun["axis"]; starts: number[]; ends: number[]; positions: number[]; densities: number[]; lastPosition: number };
  const joinTolerance = Math.max(1, Math.round(crossLength * .0015));
  const endpointTolerance = Math.max(3, Math.round(axisLength * .004));
  const clusters: Cluster[] = [];
  let active: Cluster[] = [];
  runs.sort((left, right) => left.position - right.position || left.start - right.start).forEach((run) => {
    active = active.filter((cluster) => run.position - cluster.lastPosition <= joinTolerance);
    let best: Cluster | undefined; let bestScore = 0;
    active.forEach((cluster) => {
      const start = median(cluster.starts); const end = median(cluster.ends);
      const overlap = Math.max(0, Math.min(end, run.end) - Math.max(start, run.start));
      const score = overlap / Math.max(1, Math.min(end - start, run.end - run.start));
      const endpointsMatch = Math.abs(start - run.start) <= endpointTolerance && Math.abs(end - run.end) <= endpointTolerance;
      if ((score >= .65 || endpointsMatch) && score + Number(endpointsMatch) > bestScore) { best = cluster; bestScore = score + Number(endpointsMatch); }
    });
    if (!best) {
      best = { axis: run.axis, starts: [], ends: [], positions: [], densities: [], lastPosition: run.position };
      clusters.push(best); active.push(best);
    }
    best.starts.push(run.start); best.ends.push(run.end); best.positions.push(run.position); best.densities.push(run.density); best.lastPosition = run.position;
  });
  return clusters.map((cluster, index): DetectedLine => {
    const longest = cluster.starts.reduce((best, _start, member) => cluster.ends[member] - cluster.starts[member] > cluster.ends[best] - cluster.starts[best] ? member : best, 0);
    return {
      id: `${cluster.axis === "horizontal" ? "h" : "v"}-${index + 1}`,
      axis: cluster.axis,
      position: median(cluster.positions),
      firstPosition: Math.min(...cluster.positions),
      lastPosition: Math.max(...cluster.positions),
      // The longest member represents the stroke core. Median endpoints can
      // truncate a page-edge line when one antialiased fringe pixel exists for
      // only part of its length after resampling.
      start: cluster.starts[longest],
      end: cluster.ends[longest],
      density: Math.max(...cluster.densities),
    };
  });
};

const lineLevels = (lines: DetectedLine[], tolerance: number) => lines
  .sort((left, right) => left.position - right.position || left.start - right.start)
  .reduce<LineLevel[]>((levels, line) => {
    const previous = levels.at(-1);
    if (previous && Math.abs(previous.position - line.position) <= tolerance) {
      previous.lines.push(line); previous.position = median(previous.lines.map((entry) => entry.position));
    } else levels.push({ position: line.position, lines: [line] });
    return levels;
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
  const mask = rasterInkMask(pixels);
  const horizontal = detectedLines(directionalRuns(mask, pixels.width, pixels.height, "horizontal"), pixels.width, pixels.height);
  const vertical = detectedLines(directionalRuns(mask, pixels.width, pixels.height, "vertical"), pixels.height, pixels.width);
  const positionTolerance = Math.max(1, Math.round(Math.min(pixels.width, pixels.height) * .0015));
  const coverageTolerance = Math.max(2, Math.round(Math.min(pixels.width, pixels.height) * .003));
  const horizontalLevels = lineLevels(horizontal, positionTolerance);
  const verticalLevels = lineLevels(vertical, positionTolerance);
  const minimumCellWidth = Math.max(8, pixels.width * .012);
  const minimumCellHeight = Math.max(8, pixels.height * .015);
  const usedHorizontalLines = new Set<string>();
  const cells: SourceRect[] = [];
  const cellRows = new Map<string, SourceRect[]>();
  const levelSpans = (level: LineLevel, start: number, end: number) => {
    const intervals = level.lines.map((line) => ({ start: line.start, end: line.end })).sort((left, right) => left.start - right.start);
    const merged = intervals.reduce<Array<{ start: number; end: number }>>((groups, interval) => {
      const previous = groups.at(-1);
      if (previous && interval.start <= previous.end + coverageTolerance * 2) previous.end = Math.max(previous.end, interval.end);
      else groups.push({ ...interval });
      return groups;
    }, []);
    return merged.some((interval) => interval.start <= start + coverageTolerance && interval.end >= end - coverageTolerance);
  };

  // Consider all boundary pairs, but reject a pair if a nearer horizontal rule
  // spans that same local x interval. This handles T-junctions and merged rows
  // without letting an unrelated short rule split every column on the page.
  for (let topIndex = 0; topIndex + 1 < horizontalLevels.length; topIndex += 1) {
    const top = horizontalLevels[topIndex];
    for (let bottomIndex = topIndex + 1; bottomIndex < horizontalLevels.length; bottomIndex += 1) {
      const bottom = horizontalLevels[bottomIndex]; const height = bottom.position - top.position;
      if (height < minimumCellHeight) continue;
      if (height > pixels.height * .92) break;
      const boundaries = verticalLevels.filter((level) => levelSpans(level, top.position, bottom.position));
      for (let boundaryIndex = 0; boundaryIndex + 1 < boundaries.length; boundaryIndex += 1) {
        const left = boundaries[boundaryIndex]; const right = boundaries[boundaryIndex + 1]; const width = right.position - left.position;
        if (width < minimumCellWidth) continue;
        const topLines = levelSpans(top, left.position, right.position) ? top.lines : [];
        const bottomLines = levelSpans(bottom, left.position, right.position) ? bottom.lines : [];
        if (!topLines.length || !bottomLines.length) continue;
        const divided = horizontalLevels.slice(topIndex + 1, bottomIndex).some((level) => levelSpans(level, left.position, right.position));
        if (divided) continue;
        // Field bounds use the detected rule centerlines. This makes the review
        // overlay sit directly on the imported template borders and keeps the
        // canonical geometry invariant when the same source is resampled.
        const cell = { x: left.position, y: top.position, width, height };
        if (cell.width < 8 || cell.height < 6) continue;
        if (cell.width > pixels.width * .94 && cell.height > pixels.height * .94) continue;
        const key = `${Math.round(cell.x * 2)}:${Math.round(cell.y * 2)}:${Math.round(cell.width * 2)}:${Math.round(cell.height * 2)}`;
        if (cells.some((existing) => `${Math.round(existing.x * 2)}:${Math.round(existing.y * 2)}:${Math.round(existing.width * 2)}:${Math.round(existing.height * 2)}` === key)) continue;
        cells.push(cell);
        const rowKey = `${Math.round(top.position * 2)}:${Math.round(bottom.position * 2)}`;
        cellRows.set(rowKey, [...(cellRows.get(rowKey) ?? []), cell]);
        topLines.forEach((line) => usedHorizontalLines.add(line.id)); bottomLines.forEach((line) => usedHorizontalLines.add(line.id));
      }
    }
  }

  const interiorInk = (cell: SourceRect) => {
    const inset = Math.max(2, Math.round(Math.min(cell.width, cell.height) * .1));
    const left = Math.max(0, Math.ceil(cell.x + inset)); const right = Math.min(pixels.width, Math.floor(cell.x + cell.width - inset));
    const top = Math.max(0, Math.ceil(cell.y + inset)); const bottom = Math.min(pixels.height, Math.floor(cell.y + cell.height - inset));
    let count = 0;
    for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) count += mask[y * pixels.width + x];
    return count >= Math.max(8, (right - left) * (bottom - top) * .001);
  };
  const nonWritingCells = new Set<SourceRect>();
  cellRows.forEach((row) => {
    const widest = Math.max(...row.map((cell) => cell.width));
    // Reject local index/spacer lanes only when this row also establishes a
    // much wider writing region. Equal-width 12/16-column grids stay intact.
    row.filter((cell) => cell.width < widest * .2).forEach((cell) => nonWritingCells.add(cell));
    // A dense, labeled strip at the page top (Jan-Dec in the supplied planner)
    // is a header. Blank top-of-page writing grids and two-column section-title
    // rows remain fields.
    const labeled = row.filter(interiorInk);
    const uniformlyNarrow = Math.min(...row.map((cell) => cell.width)) >= widest * .55;
    if (row.length >= 4 && uniformlyNarrow && Math.min(...row.map((cell) => cell.y)) < pixels.height * .12 && labeled.length / row.length >= .6) row.forEach((cell) => nonWritingCells.add(cell));
  });
  const writingCells = cells.filter((cell) => !nonWritingCells.has(cell)).sort((left, right) => left.y - right.y || left.x - right.x);

  const suggestions: FieldSuggestion[] = [];
  writingCells.forEach((cell, index) => {
    const canonical = sourceRectToCanonical(cell, source);
    const multiline = canonical.height > 56;
    const confidence = .94;
    const field = createTemplateField({ id: `raster-cell-${index + 1}`, name: `Writing field ${index + 1}`, rect: canonical, multiline, verticalAlign: multiline ? "top" : "middle", overflow: "shrink", tabOrder: index, origin: "raster", confidence });
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected: true, reasons: ["Detected rectangular writing cell", multiline ? "Tall cell supports multiple lines" : "Paired horizontal and vertical boundaries"] });
  });
  const maximumRuleThickness = Math.max(5, pixels.height * .006);
  const rules = horizontal.filter((line) => line.density >= .88 && line.lastPosition - line.firstPosition + 1 <= maximumRuleThickness && line.end - line.start >= Math.max(12, pixels.width * .12) && !usedHorizontalLines.has(line.id) && !((line.position <= coverageTolerance || line.position >= pixels.height - 1 - coverageTolerance) && line.end - line.start >= pixels.width * .9));
  rules.forEach((row) => {
    const repeated = rules.filter((other) => Math.abs(other.end - other.start - (row.end - row.start)) < Math.max(8, pixels.width * .015) && Math.abs(other.start - row.start) < Math.max(8, pixels.width * .015)).length;
    const confidence = clamp(.5 + Math.min(.22, repeated * .05) + Math.min(.18, row.density * .2), 0, .9);
    const sourceRect = { x: row.start, y: Math.max(0, row.position - 27), width: Math.max(1, row.end - row.start - 1), height: 34 };
    if (writingCells.some((cell) => overlaps(cell, sourceRect) > .58)) return;
    const rect = sourceRectToCanonical(sourceRect, source);
    const field = createTemplateField({ id: `raster-rule-${suggestions.length + 1}`, name: `Writing field ${suggestions.length + 1}`, rect, multiline: false, verticalAlign: "baseline", overflow: "shrink", tabOrder: suggestions.length, origin: "raster", confidence });
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected: confidence >= .75, reasons: repeated > 1 ? ["Repeated horizontal writing rule"] : ["Horizontal writing rule"] });
  });
  const guides = [
    ...verticalLevels.map((level, index) => sourceGuide(`raster-v-${index + 1}`, "x", level.position, "edge", source)),
    ...horizontalLevels.map((level, index) => sourceGuide(`raster-h-${index + 1}`, "y", level.position, "line", source)),
  ];
  return { suggestions: suggestions.sort((left, right) => right.confidence - left.confidence || left.field.tabOrder - right.field.tabOrder), guides };
}

export function suggestRasterFields(pixels: RasterPixels, source: SourceSize = { width: pixels.width, height: pixels.height }): FieldSuggestion[] {
  return analyzeRasterPixels(pixels, source).suggestions;
}

const suggestionLaneTolerance = (left: FieldSuggestion, right: FieldSuggestion) => Math.max(1.5, Math.min(left.field.rect.width, right.field.rect.width) * .006);
const sameSuggestionLane = (left: FieldSuggestion, right: FieldSuggestion) => {
  const tolerance = suggestionLaneTolerance(left, right);
  return Math.abs(left.field.rect.x - right.field.rect.x) <= tolerance
    && Math.abs(left.field.rect.width - right.field.rect.width) <= tolerance
    && Math.abs(left.field.rotation - right.field.rotation) <= .1;
};
/**
 * Reinterprets stable vertical runs as multiline writing regions. This is a
 * deterministic presentation choice over the same reviewed detector output;
 * it never changes individual mode or joins neighboring columns.
 */
export function formatFieldSuggestions(suggestions: readonly FieldSuggestion[], format: SuggestionFormat): FieldSuggestion[] {
  if (format === "individual" || suggestions.length < 3) return suggestions.map((suggestion) => structuredClone(suggestion));
  const candidates = suggestions.map((suggestion, index) => ({ suggestion, index }));
  const assigned = new Set<number>();
  const groups: Array<Array<{ suggestion: FieldSuggestion; index: number }>> = [];

  for (const candidate of candidates) {
    if (assigned.has(candidate.index)) continue;
    const lane = candidates
      .filter((other) => !assigned.has(other.index) && sameSuggestionLane(candidate.suggestion, other.suggestion))
      .sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y || left.index - right.index);
    if (lane.length < 3) continue;
    let start = 0;
    while (start < lane.length) {
      let end = start + 1;
      let expectedPitch: number | undefined;
      while (end < lane.length) {
        const previous = lane[end - 1].suggestion.field.rect;
        const current = lane[end].suggestion.field.rect;
        const pitch = current.y - previous.y;
        const heightTolerance = Math.max(2, Math.min(previous.height, current.height) * .15);
        const stableHeight = Math.abs(previous.height - current.height) <= heightTolerance;
        if (!(pitch > 0) || !stableHeight) break;
        if (expectedPitch === undefined) expectedPitch = pitch;
        else {
          const pitchTolerance = Math.max(2, expectedPitch * .12);
          if (Math.abs(pitch - expectedPitch) > pitchTolerance) break;
          expectedPitch = (expectedPitch * (end - start - 1) + pitch) / (end - start);
        }
        end += 1;
      }
      const run = lane.slice(start, end);
      if (run.length >= 3) {
        groups.push(run);
        run.forEach((member) => assigned.add(member.index));
      }
      start = Math.max(end, start + 1);
    }
  }

  const groupedMembers = new Set(groups.flatMap((group) => group.map((member) => member.index)));
  const output: Array<{ suggestion: FieldSuggestion; sourceOrder: number }> = candidates
    .filter((candidate) => !groupedMembers.has(candidate.index))
    .map((candidate) => ({ suggestion: structuredClone(candidate.suggestion), sourceOrder: candidate.index }));

  groups.forEach((group, groupIndex) => {
    const ordered = [...group].sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y);
    const first = ordered[0].suggestion;
    const last = ordered.at(-1)!.suggestion;
    const pitches = ordered.slice(1).map((member, index) => member.suggestion.field.rect.y - ordered[index].suggestion.field.rect.y);
    const pitch = median(pitches);
    const fontSize = first.field.fontSize ?? 17;
    const lineHeight = pitch / Math.max(1, fontSize);
    const originalBaseline = first.field.rect.y + renderedFirstLineBaselineOffset({
      fontFamily: first.field.fontFamily ?? "Inter",
      fontSize,
      lineHeight: first.field.lineHeight ?? 1.6,
      paddingTop: first.field.padding.top,
    });
    const groupedBaselineOffset = renderedFirstLineBaselineOffset({
      fontFamily: first.field.fontFamily ?? "Inter",
      fontSize,
      lineHeight,
      paddingTop: first.field.padding.top,
    });
    const y = Math.max(0, originalBaseline - groupedBaselineOffset);
    // Extend through the nested editor's bottom chrome so the final row's
    // descenders remain visible above the printed rule. The passive field is
    // transparent, so this does not alter the visual writing-region edges.
    const bottom = Math.min(CANONICAL_PAGE_HEIGHT, last.field.rect.y + last.field.rect.height + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom);
    const id = `text-block-${first.id}-${ordered.length}`;
    const confidence = Math.min(...ordered.map((member) => member.suggestion.confidence));
    const field = createTemplateField({
      ...first.field,
      id,
      name: `Text block ${groupIndex + 1}`,
      rect: { x: first.field.rect.x, y, width: first.field.rect.width, height: Math.max(20, bottom - y) },
      fontSize,
      lineHeight,
      multiline: true,
      verticalAlign: "top",
      // The line box intentionally follows printed pitch. The visible glyphs
      // fit above the last rule even though the final CSS line box is clipped.
      overflow: "clip",
      tabOrder: Math.min(...ordered.map((member) => member.suggestion.field.tabOrder)),
      confidence,
    });
    output.push({
      sourceOrder: Math.min(...ordered.map((member) => member.index)),
      suggestion: {
        id,
        field,
        confidence,
        origin: first.origin,
        selected: ordered.every((member) => member.suggestion.selected),
        reasons: [`Merged ${ordered.length} repeating rows`, `Line spacing follows the ${Math.round(pitch * 100) / 100}-unit row pitch`],
      },
    });
  });

  return output
    .sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y || left.suggestion.field.rect.x - right.suggestion.field.rect.x || left.sourceOrder - right.sourceOrder)
    .map(({ suggestion }, tabOrder) => ({ ...suggestion, field: { ...suggestion.field, tabOrder } }));
}

export function normalizeAnalysisResult(input: Omit<AnalysisResult, "suggestions"> & { suggestions: FieldSuggestion[] }): AnalysisResult {
  const authority: Record<AnalysisOrigin, number> = { "pdf-form": 4, "pdf-vector": 3, raster: 2, ocr: 1 };
  const candidates = input.suggestions.filter((suggestion) => {
    const rect = suggestion.field.rect;
    return rect.width > 12 && rect.height > 12;
  }).sort((left, right) => authority[right.origin] - authority[left.origin] || right.confidence - left.confidence || left.field.tabOrder - right.field.tabOrder || left.id.localeCompare(right.id));
  const intersectionCoverage = (left: SourceRect, right: SourceRect) => {
    const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
    const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
    return width * height / Math.max(1, Math.min(left.width * left.height, right.width * right.height));
  };
  const suggestions: FieldSuggestion[] = [];
  candidates.forEach((candidate) => {
    const duplicate = suggestions.some((accepted) => overlaps(candidate.field.rect, accepted.field.rect) >= .82 || intersectionCoverage(candidate.field.rect, accepted.field.rect) >= .9);
    if (!duplicate) suggestions.push(candidate);
  });
  suggestions.sort((left, right) => right.confidence - left.confidence || authority[right.origin] - authority[left.origin] || left.field.tabOrder - right.field.tabOrder || left.id.localeCompare(right.id));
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
