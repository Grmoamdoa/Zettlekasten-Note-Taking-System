import { suggestShadedRegions } from "./template-shaded-regions";
import { chooseTemplateFieldTextColor } from "./template-field-contrast";
import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, TemplateFieldDefinition, TemplateGuide, createTemplateField } from "./template-layout-model";
import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "./baseline-metrics";
import { readPdfTextContent, type PdfTextContentPage } from "./pdf-text-content";

export const TEMPLATE_ANALYSIS_VERSION = "8";

export type SourceRect = { x: number; y: number; width: number; height: number };
export type SourceSize = { width: number; height: number };
export type AnalysisOrigin = "pdf-form" | "pdf-vector" | "raster" | "ocr";
export type SuggestionFormat = "individual" | "text-blocks";
export type FieldSuggestion = {
  id: string;
  field: TemplateFieldDefinition;
  confidence: number;
  origin: AnalysisOrigin;
  selected: boolean;
  reasons: string[];
  /** Detector-space baseline converted to canonical page coordinates for row grouping. */
  detectedBaseline?: number;
  /** Detector-space row position used only for the pitch fit. This keeps a measured guide independent of glyph/baseline offsets. */
  detectedRowPosition?: number;
};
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
    const detectedRowPosition = rule.y * CANONICAL_PAGE_HEIGHT / input.source.height;
    return [{ id: field.id, field, confidence, origin: "pdf-vector" as const, selected: confidence >= .75, detectedBaseline: detectedRowPosition, detectedRowPosition, reasons: nearby ? ["Label adjacent to vector rule"] : ["Unlabeled horizontal vector rule"] }];
  });
}

type RasterRun = { axis: "horizontal" | "vertical"; position: number; start: number; end: number; density: number; boundaryGap?: number; periodic?: boolean };
type RasterAnalysis = { suggestions: FieldSuggestion[]; guides: TemplateGuide[] };
type DetectedLine = RasterRun & { id: string; firstPosition: number; lastPosition: number; periodic: boolean };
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

/**
 * PDF rasterizers can turn one logical dash into a compound pattern of long
 * and very short dark runs. The short gaps remain regular even when their
 * apparent dash lengths change, so retain that periodic evidence separately
 * from the simple run density used for solid rules.
 */
const hasPeriodicGaps = (mask: Uint8Array, width: number, height: number, axis: RasterRun["axis"], start: number, end: number, position: number) => {
  const limit = axis === "horizontal" ? width : height;
  const gapLimit = Math.max(2, Math.min(8, Math.round(limit * .012)));
  const gaps: Array<{ center: number; length: number }> = [];
  let gapStart = -1;
  for (let offset = start; offset <= end; offset += 1) {
    const index = axis === "horizontal" ? position * width + offset : offset * width + position;
    const ink = offset < limit && mask[index];
    if (!ink && gapStart < 0) gapStart = offset;
    if ((ink || offset === end) && gapStart >= 0) {
      const gapEnd = ink ? offset : offset + 1;
      const length = gapEnd - gapStart;
      if (length <= gapLimit) gaps.push({ center: (gapStart + gapEnd - 1) / 2, length });
      gapStart = -1;
    }
  }
  if (gaps.length < 4) return false;
  const spacings = gaps.slice(1).map((gap, index) => gap.center - gaps[index].center).filter((spacing) => spacing > 0);
  if (spacings.length < 3) return false;
  const typical = median(spacings);
  const stable = spacings.filter((spacing) => Math.abs(spacing - typical) <= Math.max(2, typical * .45)).length / spacings.length;
  return stable >= .55 && gaps.filter((gap) => gap.length <= gapLimit).length >= Math.max(4, Math.floor((end - start) / 36));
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
      if (length >= minimumLength && density >= .68) runs.push({ axis, position, start, end, density, periodic: density < .92 && hasPeriodicGaps(mask, width, height, axis, start, end, position) });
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

/** Dashed rules require regular ink and gap lengths, not merely text-like density. */
const dashedRuns = (mask: Uint8Array, width: number, height: number, axis: RasterRun["axis"]) => {
  const lineCount = axis === "horizontal" ? height : width;
  const limit = axis === "horizontal" ? width : height;
  const runs: RasterRun[] = [];
  const maximumGap = Math.max(8, limit * .018);
  for (let position = 0; position < lineCount; position += 1) {
    const segments: Array<{ start: number; end: number }> = [];
    let start = -1;
    for (let offset = 0; offset <= limit; offset += 1) {
      const ink = offset < limit && mask[axis === "horizontal" ? position * width + offset : offset * width + position];
      if (ink && start < 0) start = offset;
      if (!ink && start >= 0) { segments.push({ start, end: offset }); start = -1; }
    }
    for (let first = 0; first + 4 < segments.length;) {
      const length = segments[first].end - segments[first].start;
      const gap = segments[first + 1].start - segments[first].end;
      if (gap > maximumGap || length > limit * .04 || length / (length + gap) < .35) { first += 1; continue; }
      let end = first + 1;
      while (end < segments.length) {
        const current = segments[end];
        if (Math.abs(current.end - current.start - length) > Math.max(1, length * .25)
          || Math.abs(current.start - segments[end - 1].end - gap) > Math.max(1, gap * .25)) break;
        end += 1;
      }
      const span = segments[end - 1].end - segments[first].start;
      if (end - first >= 5 && span >= limit * .12) {
        runs.push({ axis, position, start: segments[first].start, end: segments[end - 1].end, density: .9, boundaryGap: length + gap, periodic: true });
      }
      first = Math.max(first + 1, end - 1);
    }
  }
  return runs;
};

/** Merge adjacent scanline runs into one stroke while retaining disjoint segments. */
const detectedLines = (runs: RasterRun[], axisLength: number, crossLength: number) => {
  type Cluster = { axis: RasterRun["axis"]; starts: number[]; ends: number[]; positions: number[]; densities: number[]; boundaryGap: number; periodic: boolean; lastPosition: number };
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
      const comparableLengths = run.axis === "horizontal" || Math.min(end - start, run.end - run.start) / Math.max(end - start, run.end - run.start) >= .15;
      if ((score >= .65 && comparableLengths || endpointsMatch) && score + Number(endpointsMatch) > bestScore) { best = cluster; bestScore = score + Number(endpointsMatch); }
    });
    if (!best) {
      best = { axis: run.axis, starts: [], ends: [], positions: [], densities: [], boundaryGap: 0, periodic: false, lastPosition: run.position };
      clusters.push(best); active.push(best);
    }
    best.boundaryGap = Math.max(best.boundaryGap, run.boundaryGap ?? 0);
    best.periodic ||= run.periodic === true;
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
      boundaryGap: cluster.boundaryGap,
      periodic: cluster.periodic,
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

const levelSideLine = (level: LineLevel, top: number, bottom: number, cornerLimit: number, minimumLength: number) => level.lines.find((line) =>
  line.start <= top + cornerLimit
  && line.end >= bottom - cornerLimit
  && line.end - line.start >= minimumLength
);

/**
 * Recover closed writing panels whose rounded corners leave the horizontal
 * and vertical strokes disjoint at their endpoints. A meaningful side run is
 * required, which keeps short pill/capsule headings out of this signal.
 */
const roundedOutlineCells = (width: number, height: number, horizontalLevels: LineLevel[], verticalLevels: LineLevel[], existing: SourceRect[]) => {
  const cells: SourceRect[] = [];
  const horizontalIds = new Set<string>();
  for (let topIndex = 0; topIndex + 1 < horizontalLevels.length; topIndex += 1) {
    const top = horizontalLevels[topIndex];
    for (let bottomIndex = topIndex + 1; bottomIndex < horizontalLevels.length; bottomIndex += 1) {
      const bottom = horizontalLevels[bottomIndex];
      for (const topLine of top.lines) for (const bottomLine of bottom.lines) {
        const outlineHeight = bottom.position - top.position;
        const minimumOutlineWidth = Math.max(32, width * .12);
        const outlineWidth = Math.min(topLine.end, bottomLine.end) - Math.max(topLine.start, bottomLine.start);
        if (outlineHeight < Math.max(24, height * .03) || outlineHeight > height * .92 || outlineWidth < minimumOutlineWidth) continue;
        const cornerLimit = Math.max(8, Math.min(outlineHeight * .18, outlineWidth * .12));
        if (Math.abs(topLine.start - bottomLine.start) > cornerLimit * 1.5 || Math.abs(topLine.end - bottomLine.end) > cornerLimit * 1.5) continue;
        const leftEdge = Math.min(topLine.start, bottomLine.start);
        const rightEdge = Math.max(topLine.end, bottomLine.end);
        const minimumSideLength = Math.max(12, outlineHeight * .25);
        const left = verticalLevels
          .filter((level) => level.position <= leftEdge && leftEdge - level.position <= cornerLimit * 1.5)
          .map((level) => ({ level, line: levelSideLine(level, top.position, bottom.position, cornerLimit, minimumSideLength) }))
          .filter((candidate): candidate is { level: LineLevel; line: DetectedLine } => Boolean(candidate.line))
          .sort((first, second) => second.level.position - first.level.position)[0];
        const right = verticalLevels
          .filter((level) => level.position >= rightEdge && level.position - rightEdge <= cornerLimit * 1.5)
          .map((level) => ({ level, line: levelSideLine(level, top.position, bottom.position, cornerLimit, minimumSideLength) }))
          .filter((candidate): candidate is { level: LineLevel; line: DetectedLine } => Boolean(candidate.line))
          .sort((first, second) => first.level.position - second.level.position)[0];
        if (!left || !right || right.level.position - left.level.position < minimumOutlineWidth) continue;
        const edgeTolerance = Math.max(2, Math.round(Math.min(width, height) * .003));
        const topLeftGap = Math.max(0, left.level.position - topLine.start);
        const topRightGap = Math.max(0, right.level.position - topLine.end);
        const bottomLeftGap = Math.max(0, left.level.position - bottomLine.start);
        const bottomRightGap = Math.max(0, right.level.position - bottomLine.end);
        const topLeftRelief = Math.max(0, left.line.start - top.position);
        const topRightRelief = Math.max(0, right.line.start - top.position);
        const bottomLeftRelief = Math.max(0, bottom.position - left.line.end);
        const bottomRightRelief = Math.max(0, bottom.position - right.line.end);
        // Do not reinterpret an inset writing rule as the edge of another
        // rounded panel. A true rounded edge leaves the same endpoint relief
        // in its horizontal and vertical strokes.
        if (topLeftGap > topLeftRelief + edgeTolerance * 2
          || topRightGap > topRightRelief + edgeTolerance * 2
          || bottomLeftGap > bottomLeftRelief + edgeTolerance * 2
          || bottomRightGap > bottomRightRelief + edgeTolerance * 2) continue;
        const innerVertical = verticalLevels.some((level) => level.position > left.level.position + cornerLimit && level.position < right.level.position - cornerLimit && levelSideLine(level, top.position, bottom.position, cornerLimit, minimumSideLength));
        const innerHorizontal = horizontalLevels.some((level, index) => index > topIndex && index < bottomIndex && level.lines.some((line) => line.start <= left.level.position + cornerLimit && line.end >= right.level.position - cornerLimit));
        if (innerVertical || innerHorizontal) continue;
        const cell = { x: left.level.position, y: top.position, width: right.level.position - left.level.position, height: outlineHeight };
        if (existing.some((candidate) => overlaps(candidate, cell) > .9) || cells.some((candidate) => overlaps(candidate, cell) > .9)) continue;
        cells.push(cell);
        horizontalIds.add(topLine.id);
        horizontalIds.add(bottomLine.id);
      }
    }
  }
  return { cells, horizontalIds };
};

/**
 * A labeled capsule has paired horizontal edges and curved ends but no long
 * vertical sides. Suppress those edges only when their interior contains a
 * printed mark, leaving blank rounded writing boxes eligible for detection.
 */
const labeledCapsuleLines = (mask: Uint8Array, width: number, height: number, horizontalLevels: LineLevel[], roundedIds: Set<string>) => {
  const ids = new Set<string>();
  for (let topIndex = 0; topIndex + 1 < horizontalLevels.length; topIndex += 1) {
    const top = horizontalLevels[topIndex];
    for (let bottomIndex = topIndex + 1; bottomIndex < horizontalLevels.length; bottomIndex += 1) {
      const bottom = horizontalLevels[bottomIndex];
      for (const topLine of top.lines) for (const bottomLine of bottom.lines) {
        const capsuleHeight = bottom.position - top.position;
        if (capsuleHeight < 18 || capsuleHeight > Math.max(54, height * .065)) continue;
        if (roundedIds.has(topLine.id) || roundedIds.has(bottomLine.id)) continue;
        const spanStart = Math.max(topLine.start, bottomLine.start);
        const spanEnd = Math.min(topLine.end, bottomLine.end);
        if (spanEnd - spanStart < width * .18 || Math.abs(topLine.start - bottomLine.start) > capsuleHeight * .45 || Math.abs(topLine.end - bottomLine.end) > capsuleHeight * .45) continue;
        if (topLine.periodic || bottomLine.periodic) continue;
        const insetX = Math.max(3, Math.round((spanEnd - spanStart) * .04));
        const insetY = Math.max(3, Math.round(capsuleHeight * .2));
        const left = Math.ceil(spanStart + insetX); const right = Math.floor(spanEnd - insetX);
        const topY = Math.ceil(top.position + insetY); const bottomY = Math.floor(bottom.position - insetY);
        const cornerSpan = Math.max(4, Math.min(capsuleHeight * .75, (spanEnd - spanStart) * .08));
        let leftCurvedEndInk = 0; let rightCurvedEndInk = 0;
        const curvedLeft = Math.max(0, Math.floor(spanStart - cornerSpan));
        const curvedRight = Math.min(width, Math.ceil(spanEnd + cornerSpan));
        for (let y = Math.ceil(top.position + 2); y < Math.floor(bottom.position - 1); y += 1) {
          for (let x = curvedLeft; x < Math.ceil(spanStart - 1); x += 1) leftCurvedEndInk += mask[y * width + x];
          for (let x = Math.floor(spanEnd + 1); x < curvedRight; x += 1) rightCurvedEndInk += mask[y * width + x];
        }
        const minimumCurvedEndInk = Math.max(4, capsuleHeight * .22);
        if (leftCurvedEndInk < minimumCurvedEndInk || rightCurvedEndInk < minimumCurvedEndInk) continue;
        let interiorInk = 0;
        for (let y = topY; y < bottomY; y += 1) for (let x = left; x < right; x += 1) interiorInk += mask[y * width + x];
        const interiorArea = Math.max(1, (right - left) * (bottomY - topY));
        if (interiorInk < Math.max(8, interiorArea * .008)) continue;
        ids.add(topLine.id);
        ids.add(bottomLine.id);
      }
    }
  }
  return ids;
};

/** Reserve the printed heading band inside a newly recovered rounded panel. */
const roundedPanelHeadingPadding = (mask: Uint8Array, width: number, height: number, cell: SourceRect) => {
  const insetX = Math.max(8, Math.round(Math.min(cell.width * .08, cell.height * .12)));
  const scanStart = Math.ceil(cell.y + Math.max(4, cell.height * .025));
  const scanEnd = Math.floor(cell.y + cell.height * .28);
  const rowThreshold = Math.max(8, Math.round(cell.width * .015));
  const rowGapTolerance = Math.max(1, Math.round(cell.height * .008));
  let firstInkRow = -1;
  let lastInkRow = -1;
  for (let y = scanStart; y <= scanEnd; y += 1) {
    let rowInk = 0;
    for (let x = Math.ceil(cell.x + insetX); x < Math.floor(cell.x + cell.width - insetX); x += 1) rowInk += mask[y * width + x];
    if (rowInk >= rowThreshold) {
      if (firstInkRow < 0) firstInkRow = y;
      lastInkRow = y;
    } else if (firstInkRow >= 0 && y - lastInkRow > rowGapTolerance) {
      break;
    }
  }
  if (firstInkRow < 0 || lastInkRow < firstInkRow) return 0;
  return Math.max(0, lastInkRow - cell.y + Math.max(6, Math.round(cell.height * .03)));
};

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
  // Keep the panel-edge allowance invariant when the same image is resized.
  const panelInsetCap = 32 * Math.min(pixels.width, pixels.height) / CANONICAL_PAGE_WIDTH;
  if (!pixels.width || !pixels.height || pixels.data.length < pixels.width * pixels.height * 4) return { suggestions: [], guides: [] };
  const mask = rasterInkMask(pixels);
  const horizontal = detectedLines([...directionalRuns(mask, pixels.width, pixels.height, "horizontal"), ...dashedRuns(mask, pixels.width, pixels.height, "horizontal")], pixels.width, pixels.height);
  const vertical = detectedLines([...directionalRuns(mask, pixels.width, pixels.height, "vertical"), ...dashedRuns(mask, pixels.width, pixels.height, "vertical")], pixels.height, pixels.width);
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
    const intervals = level.lines.map((line) => ({ start: line.start - (line.boundaryGap ?? 0), end: line.end + (line.boundaryGap ?? 0) })).sort((left, right) => left.start - right.start);
    const merged = intervals.reduce<Array<{ start: number; end: number }>>((groups, interval) => {
      const previous = groups.at(-1);
      if (previous && interval.start <= previous.end + coverageTolerance * 2) previous.end = Math.max(previous.end, interval.end);
      else groups.push({ ...interval });
      return groups;
    }, []);
    return merged.some((interval) => interval.start <= start + coverageTolerance && interval.end >= end - coverageTolerance);
  };

  const expandedRun = (line: DetectedLine) => ({
    start: line.start - (line.boundaryGap ?? 0),
    end: line.end + (line.boundaryGap ?? 0),
  });
  const endpointGap = (level: LineLevel, position: number) => Math.min(...level.lines.map((line) => {
    const run = expandedRun(line);
    return position < run.start ? run.start - position : position > run.end ? position - run.end : 0;
  }));
  const matchingVerticalLine = (position: number, top: number, bottom: number) => {
    const level = verticalLevels
      .filter((candidate) => Math.abs(candidate.position - position) <= Math.max(positionTolerance, coverageTolerance))
      .sort((left, right) => Math.abs(left.position - position) - Math.abs(right.position - position))[0];
    if (!level) return [] as DetectedLine[];
    const allowance = Math.max(coverageTolerance * 3, (bottom - top) * .25);
    return level.lines.filter((line) => {
      const run = expandedRun(line);
      return run.end >= top - allowance && run.start <= bottom + allowance;
    });
  };
  const locallySpanningVerticalLevel = (level: LineLevel, top: number, bottom: number, topBoundary: LineLevel, bottomBoundary: LineLevel) => {
    if (levelSpans(level, top, bottom)) return true;
    return level.lines.some((line) => {
      const run = expandedRun(line);
      if (run.end - run.start < Math.max(8, (bottom - top) * .3)) return false;
      const topGap = Math.max(0, run.start - top);
      const bottomGap = Math.max(0, run.end < bottom ? bottom - run.end : 0);
      // Rounded side strokes stop at the same corner relief as the matching
      // horizontal edge. An inset writing rule has a larger horizontal gap
      // while the side stroke continues through the level, so it is rejected.
      const topEdgeGap = endpointGap(topBoundary, level.position);
      const bottomEdgeGap = endpointGap(bottomBoundary, level.position);
      return topGap <= topEdgeGap + coverageTolerance * 2
        && bottomGap <= bottomEdgeGap + coverageTolerance * 2;
    });
  };
  const locallySpanningHorizontalLines = (level: LineLevel, start: number, end: number, top: number, bottom: number, edge: "top" | "bottom") => {
    const full = level.lines.filter((line) => {
      const run = expandedRun(line);
      return run.start <= start + coverageTolerance && run.end >= end - coverageTolerance;
    });
    if (full.length) return full;
    const leftSide = matchingVerticalLine(start, top, bottom);
    const rightSide = matchingVerticalLine(end, top, bottom);
    if (!leftSide.length || !rightSide.length) return [] as DetectedLine[];
    const leftCorner = Math.min(...leftSide.map((line) => {
      const run = expandedRun(line);
      return edge === "top" ? Math.max(0, run.start - top) : Math.max(0, bottom - run.end);
    }));
    const rightCorner = Math.min(...rightSide.map((line) => {
      const run = expandedRun(line);
      return edge === "top" ? Math.max(0, run.start - top) : Math.max(0, bottom - run.end);
    }));
    const rounded = level.lines.filter((line) => {
      const run = expandedRun(line);
      return run.start <= start + leftCorner + coverageTolerance * 2
        && run.end >= end - rightCorner - coverageTolerance * 2;
    });
    if (rounded.length) return rounded;
    // Solid writing rules may be inset from a panel's continuous sides.
    // The intervening-divider check keeps these cells on adjacent rules,
    // including the first and last spaces beside the outer border.
    const insetLimit = Math.max(coverageTolerance * 2, Math.min(panelInsetCap, (end - start) * .12));
    return level.lines.filter((line) => {
      const run = expandedRun(line);
      return run.start <= start + insetLimit && run.end >= end - insetLimit && !line.periodic;
    });
  };
  const locallyDividingHorizontalLevel = (level: LineLevel, start: number, end: number) => {
    const intervals = level.lines.map(expandedRun).sort((left, right) => left.start - right.start);
    const solidIntervals = level.lines.filter((line) => !line.periodic).map(expandedRun).sort((left, right) => left.start - right.start);
    // A dashed rule can sit inside a closed writing box (for example, a
    // signature box with a dashed guide). Directional run detection may emit
    // short non-periodic fragments for the same dashed level, so only a solid
    // interval that covers the local span can divide a panel.
    const solidCoverage = solidIntervals.reduce<Array<{ start: number; end: number }>>((groups, interval) => {
      const previous = groups.at(-1);
      if (previous && interval.start <= previous.end + coverageTolerance * 2) previous.end = Math.max(previous.end, interval.end);
      else groups.push({ ...interval });
      return groups;
    }, []);
    if (level.lines.some((line) => line.periodic) && !solidCoverage.some((interval) => interval.start <= start + coverageTolerance && interval.end >= end - coverageTolerance)) return false;
    const span = Math.max(1, end - start);
    const gaps = intervals.slice(1).map((interval, index) => Math.max(0, interval.start - intervals[index].end));
    const typicalGap = gaps.length ? median(gaps) : 0;
    const regularGaps = gaps.length >= 3 && gaps.filter((gap) => Math.abs(gap - typicalGap) <= Math.max(2, typicalGap * .45)).length / gaps.length >= .6;
    const shortFragments = intervals.length >= 4 && intervals.every((interval) => interval.end - interval.start <= span * .25);
    // Directional scanning can leave a resampled dashed rule as a regular
    // sequence of short solid fragments. Preserve the enclosing panel in that
    // case; the rule is handled later as a writable horizontal rule.
    if (regularGaps && shortFragments && typicalGap <= Math.max(8, span * .08)) return false;
    const merged = intervals.reduce<Array<{ start: number; end: number }>>((groups, interval) => {
      const previous = groups.at(-1);
      if (previous && interval.start <= previous.end + coverageTolerance * 2) previous.end = Math.max(previous.end, interval.end);
      else groups.push({ ...interval });
      return groups;
    }, []);
    return merged.some((interval) => {
      const overlap = Math.max(0, Math.min(interval.end, end) - Math.max(interval.start, start));
      const leftInset = Math.max(0, Math.max(start, interval.start) - start);
      const rightInset = Math.max(0, end - Math.min(end, interval.end));
      const span = Math.max(1, end - start);
      const insetLimit = Math.max(coverageTolerance * 2, Math.min(panelInsetCap, span * .12));
      return overlap / span >= .72 && leftInset <= insetLimit && rightInset <= insetLimit;
    });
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
      const boundaries = verticalLevels.filter((level) => locallySpanningVerticalLevel(level, top.position, bottom.position, top, bottom));
      for (let boundaryIndex = 0; boundaryIndex + 1 < boundaries.length; boundaryIndex += 1) {
        const left = boundaries[boundaryIndex]; const right = boundaries[boundaryIndex + 1]; const width = right.position - left.position;
        if (width < minimumCellWidth) continue;
        const topLines = locallySpanningHorizontalLines(top, left.position, right.position, top.position, bottom.position, "top");
        const bottomLines = locallySpanningHorizontalLines(bottom, left.position, right.position, top.position, bottom.position, "bottom");
        if (!topLines.length || !bottomLines.length) continue;
        const divided = horizontalLevels.slice(topIndex + 1, bottomIndex).some((level) => locallyDividingHorizontalLevel(level, left.position, right.position));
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

  const rounded = roundedOutlineCells(pixels.width, pixels.height, horizontalLevels, verticalLevels, cells);
  rounded.horizontalIds.forEach((id) => usedHorizontalLines.add(id));
  const allCells = [...cells, ...rounded.cells];
  const capsuleLineIds = labeledCapsuleLines(mask, pixels.width, pixels.height, horizontalLevels, rounded.horizontalIds);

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
    const uniformlyNarrow = Math.min(...row.map((cell) => cell.width)) >= widest * .4;
    const rowTop = Math.min(...row.map((cell) => cell.y));
    const labeledRatio = labeled.length / row.length;
    if (row.length >= 4 && labeledRatio >= .6 && (
      // A dense text strip immediately on the page edge is a printed header
      // even when the edge columns have rounded relief and differ in width.
      rowTop <= Math.max(8, pixels.height * .02)
      // A repeated, uniformly narrow run of labels is a section header. The
      // wider leading cell in a habit grid is deliberately left writable.
      || uniformlyNarrow && rowTop < pixels.height * .35
    )) row.filter((cell) => rowTop <= Math.max(8, pixels.height * .02) || uniformlyNarrow || labeled.includes(cell)).forEach((cell) => nonWritingCells.add(cell));
  });
  const writingCells = allCells.filter((cell) => !nonWritingCells.has(cell)).sort((left, right) => left.y - right.y || left.x - right.x);

  const suggestions: FieldSuggestion[] = [];
  writingCells.forEach((cell, index) => {
    const canonical = sourceRectToCanonical(cell, source);
    const multiline = canonical.height > 56;
    const confidence = .94;
    const field = createTemplateField({ id: `raster-cell-${index + 1}`, name: `Writing field ${index + 1}`, rect: canonical, multiline, verticalAlign: multiline ? "top" : "middle", overflow: "shrink", tabOrder: index, origin: "raster", confidence });
    if (multiline) {
      const headingPadding = roundedPanelHeadingPadding(mask, pixels.width, pixels.height, cell) * CANONICAL_PAGE_HEIGHT / source.height;
      field.padding.top = Math.max(field.padding.top, headingPadding);
    }
    const laneFollowers = writingCells
      .filter((other) => other.y > cell.y && Math.abs(other.x - cell.x) < coverageTolerance && Math.abs(other.width - cell.width) < coverageTolerance)
      .sort((left, right) => left.y - right.y);
    const immediateLaneFollower = laneFollowers.find((other) =>
      Math.abs(other.y - (cell.y + cell.height)) <= Math.max(coverageTolerance * 2, cell.height * .08));
    const printedHeader = interiorInk(cell) && laneFollowers.length >= 2 && cell.height <= Math.min(...laneFollowers.map((other) => other.height)) * 1.7;
    // A split-column row can cross its lane boundaries: the shared internal
    // rule begins inside the first lane and ends inside the last one. Treat a
    // covered lower edge as measured only when another same-lane cell follows
    // immediately, which leaves the terminal outer border for fit inference.
    const coveredLowerWritingLine = !printedHeader && Boolean(immediateLaneFollower) && cell.width >= cell.height * 3 && horizontal.some((line) => {
      if (Math.abs(line.position - cell.y - cell.height) > coverageTolerance) return false;
      const overlap = Math.max(0, Math.min(line.end, cell.x + cell.width) - Math.max(line.start, cell.x));
      return overlap >= cell.width * .75;
    });
    // Rounded bottom borders also have inset endpoints. They are not writing
    // rules unless a following cell establishes that this is an internal edge.
    const detectedBaseline = coveredLowerWritingLine ? (cell.y + cell.height) * CANONICAL_PAGE_HEIGHT / source.height : undefined;
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected: !printedHeader, detectedBaseline, detectedRowPosition: detectedBaseline ?? cell.y * CANONICAL_PAGE_HEIGHT / source.height, reasons: ["Detected rectangular writing cell", printedHeader ? "Printed heading requires review" : multiline ? "Tall cell supports multiple lines" : "Paired horizontal and vertical boundaries"] });
  });
  const maximumRuleThickness = Math.max(5, pixels.height * .006);
  const uncoveredRules = horizontal.flatMap((line) => {
    let spans = [{ start: line.start, end: line.end }];
    for (const cell of allCells) {
      if (Math.abs(line.position - cell.y) > coverageTolerance && Math.abs(line.position - cell.y - cell.height) > coverageTolerance) continue;
      spans = spans.flatMap((span) => {
        const left = Math.max(span.start, cell.x); const right = Math.min(span.end, cell.x + cell.width);
        if (right <= left) return [span];
        return [{ start: span.start, end: left }, { start: right, end: span.end }].filter((part) => part.end - part.start > coverageTolerance);
      });
    }
    return spans.map((span, index) => ({ ...line, ...span, id: `${line.id}-part-${index}` }));
  });
  const rules = uncoveredRules.filter((line) => {
    const baseId = line.id.replace(/-part-\d+$/, "");
    const longPeriodicRule = line.periodic && line.density >= .74 && line.end - line.start >= pixels.width * .18;
    return !capsuleLineIds.has(baseId)
      && (line.density >= .88 || longPeriodicRule)
      && line.lastPosition - line.firstPosition + 1 <= maximumRuleThickness
      && line.end - line.start >= Math.max(12, pixels.width * .12)
      && !((line.position <= coverageTolerance || line.position >= pixels.height - 1 - coverageTolerance) && line.end - line.start >= pixels.width * .9);
  });
  const writingRuleIds = new Set<string>();
  rules.forEach((row) => {
    const repeated = rules.filter((other) => Math.abs(other.end - other.start - (row.end - row.start)) < Math.max(8, pixels.width * .015) && Math.abs(other.start - row.start) < Math.max(8, pixels.width * .015)).length;
    // Two disjoint solid rules on one horizontal level are a common form
    // layout: metadata pairs, approval/sign-off pairs, and similar fields.
    // Repetition along one lane is not the only reliable acceptance signal;
    // preserve genuinely isolated rules for review while accepting a paired
    // row even when the two spans have different widths or starts.
    const sameLevel = rules.filter((other) => Math.abs(other.position - row.position) <= Math.max(positionTolerance, 2)).length;
    const pairedLevel = sameLevel > 1;
    const baseConfidence = .5 + Math.min(.22, repeated * .05) + Math.min(.18, row.density * .2);
    const lane = rules.filter((other) => other.id !== row.id && Math.abs(other.start - row.start) < Math.max(8, pixels.width * .015) && Math.abs(other.end - row.end) < Math.max(8, pixels.width * .015));
    const rasterScale = Math.max(1, Math.min(pixels.width / CANONICAL_PAGE_WIDTH, pixels.height / CANONICAL_PAGE_HEIGHT));
    const pitch = Math.min(34 * rasterScale, ...lane.map((other) => Math.abs(other.position - row.position)).filter((distance) => distance > maximumRuleThickness));
    const above = Math.min(27 * rasterScale, pitch * .8);
    // Inspect the actual writing band. Dense printed headings are not blanks;
    // short labels at the left of an otherwise blank row reserve their space.
    const bandTop = Math.max(0, Math.ceil(row.position - above));
    const bandBottom = Math.max(bandTop, Math.floor(row.firstPosition - 2));
    let inkCount = 0; let lastInk = row.start; let firstInk = row.end; let lastInkY = bandTop;
    for (let y = bandTop; y < bandBottom; y += 1) for (let x = Math.ceil(row.start + coverageTolerance); x < row.end - coverageTolerance; x += 1) {
      if (mask[y * pixels.width + x]) { inkCount += 1; lastInk = Math.max(lastInk, x); firstInk = Math.min(firstInk, x); lastInkY = Math.max(lastInkY, y); }
    }
    const bandArea = (bandBottom - bandTop) * (row.end - row.start);
    if (inkCount > bandArea * .22) return;
    const hasLeftLabel = inkCount >= 6 && lastInkY >= row.position - above * .6 && firstInk < row.start + (row.end - row.start) * .2 && lastInk < row.start + (row.end - row.start) * .35;
    // A single labeled rule is also a strong writable-field signal. Labels
    // often sit just before the rule span, so inspect a compact window on
    // both sides of the start point rather than requiring the label to overlap
    // the measured rule. The recent-row check excludes unrelated page titles.
    const labelBandHeight = Math.max(24, Math.round(Math.max(above * 1.8, 44 * rasterScale)));
    const labelTop = Math.max(0, Math.floor(row.position - labelBandHeight));
    const labelBottom = Math.max(labelTop, Math.floor(row.position - 2));
    const labelWindow = Math.max(48, Math.round(Math.min(pixels.width * .25, Math.max(96 * rasterScale, (row.end - row.start) * .35))));
    const labelLeft = Math.max(0, Math.floor(row.start - labelWindow));
    const labelRight = Math.min(pixels.width, Math.ceil(row.start + Math.min(labelWindow, (row.end - row.start) * .35)));
    let nearbyLabelInk = 0; let nearbyLabelFirstX = labelRight; let nearbyLabelLastX = labelLeft; let nearbyLabelFirstY = labelBottom; let nearbyLabelLastY = labelTop;
    for (let y = labelTop; y < labelBottom; y += 1) for (let x = labelLeft; x < labelRight; x += 1) {
      if (!mask[y * pixels.width + x]) continue;
      nearbyLabelInk += 1;
      nearbyLabelFirstX = Math.min(nearbyLabelFirstX, x);
      nearbyLabelLastX = Math.max(nearbyLabelLastX, x);
      nearbyLabelFirstY = Math.min(nearbyLabelFirstY, y);
      nearbyLabelLastY = Math.max(nearbyLabelLastY, y);
    }
    const nearbyLabelWidth = nearbyLabelLastX >= nearbyLabelFirstX ? nearbyLabelLastX - nearbyLabelFirstX + 1 : 0;
    const nearbyLabelHeight = nearbyLabelLastY >= nearbyLabelFirstY ? nearbyLabelLastY - nearbyLabelFirstY + 1 : 0;
    const compactNearbyLabel = nearbyLabelInk >= 6
      && nearbyLabelLastY >= row.position - Math.max(above * .65, 42 * rasterScale)
      && nearbyLabelWidth <= Math.max(180, (row.end - row.start) * .45)
      && nearbyLabelHeight >= Math.max(3, Math.round(rasterScale * 3))
      && nearbyLabelHeight <= Math.max(24, Math.round(rasterScale * 26))
      && nearbyLabelWidth < row.end - row.start;
    const labelBeforeRule = compactNearbyLabel && nearbyLabelLastX < row.start - Math.max(3, Math.round(pixels.width * .006));
    const confidence = clamp(baseConfidence, 0, .9);
    const start = hasLeftLabel ? lastInk + Math.max(4, pixels.width * .006) : row.start;
    const sourceRect = { x: start, y: Math.max(0, row.position - above), width: Math.max(1, row.end - start - 1), height: pitch };
    if (writingCells.some((cell) => overlaps(cell, sourceRect) > .58)) return;
    writingRuleIds.add(row.id.replace(/-part-\d+$/, ""));
    const rect = sourceRectToCanonical(sourceRect, source);
    const field = createTemplateField({ id: `raster-rule-${suggestions.length + 1}`, name: `Writing field ${suggestions.length + 1}`, rect, multiline: false, verticalAlign: "baseline", overflow: "shrink", tabOrder: suggestions.length, origin: "raster", confidence });
    const detectedRowPosition = row.position * CANONICAL_PAGE_HEIGHT / source.height;
    const selected = confidence >= .75 || pairedLevel || labelBeforeRule;
    const reasons = repeated > 1 ? ["Repeated horizontal writing rule"] : ["Horizontal writing rule"];
    if (pairedLevel) reasons.push("Paired horizontal writing rules");
    if (labelBeforeRule) reasons.push("Compact label before rule");
    suggestions.push({ id: field.id, field, confidence, origin: "raster", selected, detectedBaseline: detectedRowPosition, detectedRowPosition, reasons });
  });
  for (const region of suggestShadedRegions(pixels)) {
    const rect = sourceRectToCanonical(region.rect, source);
    // Strong borders/rules take precedence over a fill signal for the same
    // space. Shading alone is intentionally offered for explicit review.
    if (suggestions.some((suggestion) => overlaps(suggestion.field.rect, rect) > .5)) continue;
    const field = createTemplateField({ id: `raster-shade-${suggestions.length + 1}`, name: `Writing area ${suggestions.length + 1}`, rect, multiline: rect.height > 56, overflow: "shrink", origin: "raster", confidence: region.confidence, tabOrder: suggestions.length });
    suggestions.push({ id: field.id, field, confidence: region.confidence, origin: "raster", selected: false, reasons: region.reasons });
  }
  const guides = [
    ...verticalLevels.filter((level) => writingCells.some((cell) => Math.abs(cell.x - level.position) <= positionTolerance || Math.abs(cell.x + cell.width - level.position) <= positionTolerance)).map((level, index) => sourceGuide(`raster-v-${index + 1}`, "x", level.position, "edge", source)),
    ...horizontalLevels.filter((level) => level.lines.some((line) => writingRuleIds.has(line.id) || usedHorizontalLines.has(line.id))).map((level, index) => sourceGuide(`raster-h-${index + 1}`, "y", level.position, "line", source)),
  ];
  for (const suggestion of suggestions) {
    suggestion.field.color = chooseTemplateFieldTextColor(pixels, canonicalRectToSource(suggestion.field.rect, pixels));
  }
  return { suggestions: suggestions.sort((left, right) => right.confidence - left.confidence || left.field.tabOrder - right.field.tabOrder), guides };
}

export function suggestRasterFields(pixels: RasterPixels, source: SourceSize = { width: pixels.width, height: pixels.height }): FieldSuggestion[] {
  return analyzeRasterPixels(pixels, source).suggestions;
}

/**
 * Fit a repeated-row pitch across the complete detected run. Neighbor
 * medians amplify one-pixel raster quantization at every row; a least-squares
 * slope averages that noise once while the first baseline remains exact.
 */
export function bestFitLinePitch(positions: readonly number[]): number | undefined {
  if (positions.length < 2) return undefined;
  const meanIndex = (positions.length - 1) / 2;
  const meanPosition = positions.reduce((sum, position) => sum + position, 0) / positions.length;
  const denominator = positions.reduce((sum, _position, index) => sum + (index - meanIndex) ** 2, 0);
  if (denominator <= 0) return undefined;
  const slope = positions.reduce((sum, position, index) => sum + (index - meanIndex) * (position - meanPosition), 0) / denominator;
  return Number.isFinite(slope) && slope > 0 ? slope : undefined;
}

const suggestionLaneTolerance = (left: FieldSuggestion, right: FieldSuggestion) => Math.max(1.5, Math.min(left.field.rect.width, right.field.rect.width) * .006);
const sameSuggestionLane = (left: FieldSuggestion, right: FieldSuggestion) => {
  const tolerance = suggestionLaneTolerance(left, right);
  return Math.abs(left.field.rect.x - right.field.rect.x) <= tolerance
    && Math.abs(left.field.rect.width - right.field.rect.width) <= tolerance
    && Math.abs(left.field.rotation - right.field.rotation) <= .1;
};
const isBlankPanelSuggestion = (suggestion: FieldSuggestion) => suggestion.reasons.some((reason) => /shaded region/i.test(reason));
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
      if (run.length >= 3 && !run.some((member) => isBlankPanelSuggestion(member.suggestion))) {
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
    const baselines = ordered.map((member) => member.suggestion.detectedBaseline ?? (() => {
      const field = member.suggestion.field;
      return field.rect.y + renderedFirstLineBaselineOffset({
        fontFamily: field.fontFamily ?? "Inter",
        fontSize: field.fontSize ?? 17,
        lineHeight: field.lineHeight ?? 1.6,
        paddingTop: field.padding.top,
      });
    })());
    const rowPositions = ordered.map((member, index) => member.suggestion.detectedRowPosition ?? member.suggestion.detectedBaseline ?? baselines[index]);
    const pitches = rowPositions.slice(1).map((position, index) => position - rowPositions[index]);
    const pitch = bestFitLinePitch(rowPositions) ?? median(pitches);
    const fontSize = first.field.fontSize ?? 17;
    const lineHeight = pitch / Math.max(1, fontSize);
    const groupedBaselineOffset = renderedFirstLineBaselineOffset({
      fontFamily: first.field.fontFamily ?? "Inter",
      fontSize,
      lineHeight,
      paddingTop: first.field.padding.top,
    });
    // Keep the first detected rule as the local anchor. The fitted pitch may
    // differ slightly from the first neighbor delta, so anchoring the entire
    // run to a regression intercept would make the first line visibly move.
    const firstBaseline = baselines[0];
    const y = Math.max(0, firstBaseline - groupedBaselineOffset);
    // Size from the fitted final baseline rather than the last raw field
    // rectangle. Raw rule fields can use a local neighbor pitch for their
    // height, which clips the final descender when the full-run slope differs.
    const finalBaseline = firstBaseline + pitch * (ordered.length - 1);
    const finalDescenderAllowance = Math.max(fontSize * .45, 4);
    const fittedBottom = finalBaseline + finalDescenderAllowance + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom;
    const rawBottom = last.field.rect.y + last.field.rect.height + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom;
    const bottom = Math.min(CANONICAL_PAGE_HEIGHT, Math.max(rawBottom, fittedBottom));
    const id = `text-block-${first.id}-${ordered.length}`;
    const confidence = Math.min(...ordered.map((member) => member.suggestion.confidence));
    const field = createTemplateField({
      ...first.field,
      id,
      name: `Text block ${groupIndex + 1}`,
      rect: { x: first.field.rect.x, y, width: first.field.rect.width, height: Math.max(20, bottom - y) },
      fontSize,
      lineHeight,
      lineSpacingMode: "fit-lines",
      fitLines: { firstBaseline: Math.max(0, firstBaseline - y), pitch, lineCount: ordered.length },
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
        reasons: [`Merged ${ordered.length} repeating rows`, `Fit Lines follows the ${Math.round(pitch * 100) / 100}-unit row pitch`],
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

type PdfLikePage = PdfTextContentPage & {
  getViewport: (options: { scale: number }) => PdfViewport;
  getAnnotations: () => Promise<Array<{ subtype?: string; fieldType?: string; fieldName?: string; rect?: [number, number, number, number]; multiLine?: boolean; textAlignment?: number }>>;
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
    const formSuggestions = annotations.flatMap((annotation, index) => annotation.subtype === "Widget" && (!annotation.fieldType || annotation.fieldType === "Tx") && annotation.rect
      ? [pdfFormFieldSuggestion({ id: `pdf-form-${index + 1}`, name: annotation.fieldName, rect: annotation.rect, viewport, multiline: annotation.multiLine, alignment: textAlignment(annotation.textAlignment) })] : []);
    input.onProgress?.(.42);
    const textContent = await readPdfTextContent(page, input.signal);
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
