import { renderedFirstLineBaselineOffset, TEXT_BLOCK_CHROME } from "./baseline-metrics";
import { FieldSuggestion, bestFitLinePitch } from "./template-analysis";
import { CANONICAL_PAGE_HEIGHT, createTemplateField } from "./template-layout-model";

/**
 * A suggestion review should work for mixed templates without making the
 * caller choose one representation for the whole page. Row-like detector
 * output can become multiline regions; explicit widgets and larger regions
 * remain independent fields.
 *
 * The detector emits a measured row position for every raster cell, including
 * cells that are tall enough for multiline text. That measurement is useful
 * for a repeated writing section, but it does not by itself mean that a dense
 * calendar/grid should become one text block. Unified formatting therefore
 * uses local row topology and cell proportions as a second signal: many
 * connected compact cells remain a grid, while wide writing lanes can group
 * regardless of the number of columns.
 */
const MAX_ROW_HEIGHT = 64;
const MIN_ROW_RUN = 3;
const DENSE_ROW_PEERS = 4;
const LANE_TOLERANCE_RATIO = .006;
const HORIZONTAL_PEER_GAP_RATIO = .35;
const MAX_ROW_HEIGHT_RATIO = 1.4;
const MIN_ROW_HEIGHT_RATIO = .65;
const MAX_ROW_GAP_RATIO = .75;
const MAX_PITCH_VARIATION_RATIO = .18;
const MAX_FIT_RESIDUAL = 3;
const CELL_POSITION_TOLERANCE = 2;

type IndexedSuggestion = { suggestion: FieldSuggestion; index: number };
type Rect = FieldSuggestion["field"]["rect"];

const clone = <T,>(value: T): T => structuredClone(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const heightOf = (suggestion: FieldSuggestion) => suggestion.field.rect.height;

const median = (values: readonly number[]) => {
  const ordered = [...values].sort((left, right) => left - right);
  if (!ordered.length) return 0;
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};

const laneTolerance = (left: FieldSuggestion, right: FieldSuggestion) => Math.max(
  1.5,
  Math.min(left.field.rect.width, right.field.rect.width) * LANE_TOLERANCE_RATIO,
);

const sameSuggestionLane = (left: FieldSuggestion, right: FieldSuggestion) => {
  const tolerance = laneTolerance(left, right);
  return Math.abs(left.field.rect.x - right.field.rect.x) <= tolerance
    && Math.abs(left.field.rect.width - right.field.rect.width) <= tolerance
    && Math.abs(left.field.rotation - right.field.rotation) <= .1;
};

const verticalOverlapRatio = (left: Rect, right: Rect) => {
  const overlap = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  return overlap / Math.max(1, Math.min(left.height, right.height));
};

const horizontalOverlap = (left: Rect, right: Rect) => Math.max(
  0,
  Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x),
);

/** Cells in one printed row are neighbors when their borders touch or have a small raster seam. */
const horizontallyConnected = (left: Rect, right: Rect) => {
  if (horizontalOverlap(left, right) > 0) return true;
  const gap = Math.max(left.x, right.x) - Math.min(left.x + left.width, right.x + right.width);
  return gap <= Math.max(2, Math.min(left.width, right.width) * HORIZONTAL_PEER_GAP_RATIO);
};

const overlapsSuggestionLane = (left: FieldSuggestion, right: FieldSuggestion) => {
  if (Math.abs(left.field.rotation - right.field.rotation) > .1) return false;
  const overlap = horizontalOverlap(left.field.rect, right.field.rect);
  return overlap >= Math.max(2, Math.min(left.field.rect.width, right.field.rect.width) * .5);
};

const isPrintedBoundary = (suggestion: FieldSuggestion) => suggestion.reasons.some((reason) => /printed heading|printed header|section heading/i.test(reason));
const isBlankPanelSuggestion = (suggestion: FieldSuggestion) => suggestion.reasons.some((reason) => /shaded region/i.test(reason));

/**
 * A detector cell with a measured baseline is a row even when its height
 * makes the field multiline. A plain multiline suggestion without a detector
 * row measurement is a larger region and stays independent.
 */
const isRowLike = (suggestion: FieldSuggestion) => {
  if (suggestion.origin === "pdf-form") return false;
  const height = heightOf(suggestion);
  if (finite(suggestion.detectedBaseline)) return true;
  // Detector row positions are already in canonical page coordinates. Keep
  // them eligible regardless of source resolution; run topology and the
  // relative height/pitch checks below decide whether a measured cell is a
  // repeated row or a standalone multiline region.
  if (finite(suggestion.detectedRowPosition)) return true;
  return !suggestion.field.multiline && height <= MAX_ROW_HEIGHT;
};

const rowCandidates = (suggestions: readonly FieldSuggestion[]) => suggestions
  .map((suggestion, index) => ({ suggestion, index }))
  .filter(({ suggestion }) => isRowLike(suggestion));

/**
 * Count the complete local horizontal row topology. Direct left/right peers
 * are insufficient for a seven-column calendar because each cell only sees
 * two neighbors; walk the connected row component so the whole dense strip is
 * classified together.
 */
const rowPeers = (candidate: IndexedSuggestion, topology: readonly IndexedSuggestion[]) => {
  const sameRow = topology.filter((other) => verticalOverlapRatio(candidate.suggestion.field.rect, other.suggestion.field.rect) >= .55);
  const component = new Set<number>([candidate.index]);
  let changed = true;
  while (changed) {
    changed = false;
    sameRow.forEach((other) => {
      if (component.has(other.index)) return;
      const connected = sameRow.some((member) => component.has(member.index)
        && horizontallyConnected(member.suggestion.field.rect, other.suggestion.field.rect));
      if (connected) { component.add(other.index); changed = true; }
    });
  }
  return sameRow.filter(({ index }) => component.has(index));
};

const isDenseGridCandidate = (candidate: IndexedSuggestion, topology: readonly IndexedSuggestion[]) => {
  // A measured writing rule is stronger evidence than neighboring grid cells.
  // Canonical aspect transforms must not demote an otherwise clear rule lane.
  if (finite(candidate.suggestion.detectedBaseline)) return false;
  const peers = rowPeers(candidate, topology);
  return peers.length >= DENSE_ROW_PEERS
    && median(peers.map(({ suggestion }) => suggestion.field.rect.width / suggestion.field.rect.height)) < 3;
};

const rowGap = (previous: FieldSuggestion, current: FieldSuggestion) => current.field.rect.y
  - (previous.field.rect.y + previous.field.rect.height);

const hasInterveningBlocker = (previous: FieldSuggestion, current: FieldSuggestion, blockers: readonly FieldSuggestion[]) => blockers.some((blocker) => {
  if (!overlapsSuggestionLane(previous, blocker) && !overlapsSuggestionLane(current, blocker)) return false;
  const blockerRect = blocker.field.rect;
  return blockerRect.y < current.field.rect.y - 1 && blockerRect.y + blockerRect.height > previous.field.rect.y + 1;
});

const rowsAreAdjacent = (previous: FieldSuggestion, current: FieldSuggestion, blockers: readonly FieldSuggestion[]) => {
  const gap = rowGap(previous, current);
  if (gap < -2) return false;
  const maximumGap = Math.max(8, Math.min(heightOf(previous), heightOf(current)) * MAX_ROW_GAP_RATIO);
  if (gap > maximumGap || hasInterveningBlocker(previous, current, blockers)) return false;
  return true;
};

const rowHeightIsCompatible = (run: readonly IndexedSuggestion[], candidate: IndexedSuggestion) => {
  if (!run.length) return true;
  const typicalHeight = median(run.map(({ suggestion }) => heightOf(suggestion)));
  if (!(typicalHeight > 0)) return true;
  const height = heightOf(candidate.suggestion);
  return height >= typicalHeight * MIN_ROW_HEIGHT_RATIO && height <= typicalHeight * MAX_ROW_HEIGHT_RATIO;
};

const geometryPositions = (run: readonly IndexedSuggestion[]) => run.map(({ suggestion }) => suggestion.field.rect.y);
const measuredPositions = (run: readonly IndexedSuggestion[]) => run.map(({ suggestion }) => suggestion.detectedBaseline ?? suggestion.detectedRowPosition);

type PositionPoint = { index: number; value: number };

/** Fit a pitch against the actual row indexes represented by measured points. */
const bestFitIndexedPitch = (points: readonly PositionPoint[]) => {
  if (points.length < 2) return undefined;
  const meanIndex = points.reduce((sum, point) => sum + point.index, 0) / points.length;
  const meanPosition = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  const denominator = points.reduce((sum, point) => sum + (point.index - meanIndex) ** 2, 0);
  if (denominator <= 0) return undefined;
  const slope = points.reduce((sum, point) => sum + (point.index - meanIndex) * (point.value - meanPosition), 0) / denominator;
  return Number.isFinite(slope) && slope > 0 ? slope : undefined;
};

const inferredPositionFitsCell = (position: number, suggestion: FieldSuggestion) => {
  const rect = suggestion.field.rect;
  // A baseline/row position belongs to its cell. Keep the allowance to a
  // couple of canonical pixels for raster edge aliases; a pitch-sized margin
  // would incorrectly treat a short terminal cell as another line.
  return position >= rect.y - CELL_POSITION_TOLERANCE
    && position <= rect.y + rect.height + CELL_POSITION_TOLERANCE;
};

/**
 * A few raster cells at a page boundary can reuse the preceding detector row
 * position. Use detector measurements while they are monotone and fall back
 * to cell geometry when they are not, preserving a usable final line pitch.
 */
const fitPositions = (run: readonly IndexedSuggestion[]) => {
  const measured = measuredPositions(run);
  const geometry = geometryPositions(run);
  const explicitBaselines = run
    .map(({ suggestion }, index) => finite(suggestion.detectedBaseline)
      ? { index, value: suggestion.detectedBaseline }
      : undefined)
    .filter((value): value is PositionPoint => !!value);
  if (explicitBaselines.length >= 2) {
    const measuredPitch = bestFitIndexedPitch(explicitBaselines);
    if (!(measuredPitch && measuredPitch > 0)) return geometry;
    const inferred = geometry.slice();
    const known = new Map(explicitBaselines.map(({ index, value }) => [index, value]));
    for (let index = 0; index < inferred.length; index += 1) {
      const previous = [...known.keys()].filter((knownIndex) => knownIndex < index).at(-1);
      const next = [...known.keys()].find((knownIndex) => knownIndex > index);
      inferred[index] = known.has(index)
        ? known.get(index)!
        : previous !== undefined
          ? known.get(previous)! + measuredPitch * (index - previous)
          : known.get(next!)! - measuredPitch * (next! - index);
    }
    // Keep measured evidence even when extrapolation leaves a terminal cell.
    // The run validator must split it, not refit panel borders as writing lines.
    return inferred;
  }

  const validMeasured = measured
    .map((value, index) => finite(value) ? { index, value } : undefined)
    .filter((value): value is PositionPoint => !!value);
  if (validMeasured.length < 2) return geometry;

  // A detector can reuse the previous row position for a terminal cell whose
  // bottom border is not an inset writing rule. Keep the reliable measured
  // sequence and extrapolate that final baseline from its measured pitch.
  const increasing: Array<{ index: number; value: number }> = [];
  validMeasured.forEach((entry) => {
    if (!increasing.length || entry.value > increasing.at(-1)!.value) increasing.push(entry);
  });
  if (increasing.length < 2) return geometry;
  const measuredPitch = bestFitIndexedPitch(increasing)
    ?? median(increasing.slice(1).map((entry, index) => entry.value - increasing[index].value));
  if (!(measuredPitch > 0)) return geometry;
  const inferred = geometry.slice();
  const known = new Map(increasing.map(({ index, value }) => [index, value]));
  for (let index = 0; index < inferred.length; index += 1) {
    if (known.has(index)) inferred[index] = known.get(index)!;
    else {
      const previous = [...known.keys()].filter((knownIndex) => knownIndex < index).at(-1);
      const next = [...known.keys()].find((knownIndex) => knownIndex > index);
      inferred[index] = previous !== undefined
        ? known.get(previous)! + measuredPitch * (index - previous)
        : known.get(next!)! - measuredPitch * (next! - index);
    }
  }
  if (!inferred.every((value, index) => index === 0 || value > inferred[index - 1])) return geometry;

  // Row positions without an explicit baseline are cell tops. Trust them
  // only when the detector's local offset from cell geometry is stable.
  if (!measured.every(finite)) return geometry;
  const values = measured as number[];
  const geometryDeltas = geometry.slice(1).map((value, index) => value - geometry[index]);
  const offsets = values.map((value, index) => value - geometry[index]);
  const typicalOffset = median(offsets);
  const offsetTolerance = Math.max(3, median(geometryDeltas) * .18);
  const measuredDeltas = values.slice(1).map((value, index) => value - values[index]);
  const stableOffset = offsets.every((offset) => Math.abs(offset - typicalOffset) <= offsetTolerance);
  const compatible = measuredDeltas.every((delta) => delta > 0) && stableOffset && measuredDeltas.every((delta, index) => {
    const geometryDelta = geometryDeltas[index];
    return geometryDelta > 0 && Math.abs(delta - geometryDelta) <= Math.max(3, geometryDelta * .3);
  });
  return compatible ? values : geometry;
};

/**
 * Keep one text block on a measured row grid instead of fitting across a
 * section break. The residual guard catches a first cell with a larger
 * heading allowance followed by a tighter repeated row pitch; a local step
 * guard catches a single irregular gap before the regression is fitted.
 */
const fitRunMetrics = (run: readonly IndexedSuggestion[]) => {
  const positions = fitPositions(run);
  if (positions.length < 2) return { compatible: true, residual: 0 };
  if (!positions.every((value, index) => Number.isFinite(value)
    && (index === 0 || value > positions[index - 1])
    && inferredPositionFitsCell(value, run[index].suggestion))) return { compatible: false, residual: Infinity };
  const pitch = bestFitLinePitch(positions) ?? median(positions.slice(1).map((position, index) => position - positions[index]));
  const meanIndex = (positions.length - 1) / 2;
  const meanPosition = positions.reduce((sum, position) => sum + position, 0) / positions.length;
  const intercept = meanPosition - pitch * meanIndex;
  const residual = Math.max(...positions.map((position, index) => Math.abs(position - (intercept + pitch * index))));
  const deltas = positions.slice(1).map((position, index) => position - positions[index]).filter((step) => step > 0);
  const typicalStep = median(deltas);
  const stableSteps = deltas.every((step) => Math.abs(step - typicalStep) <= Math.max(3, typicalStep * MAX_PITCH_VARIATION_RATIO));
  return { compatible: residual <= MAX_FIT_RESIDUAL && stableSteps, residual };
};

const compatibleGroups = (segment: readonly IndexedSuggestion[]) => {
  const options: Array<{ start: number; end: number; residual: number }> = [];
  for (let start = 0; start + MIN_ROW_RUN <= segment.length; start += 1) {
    for (let end = segment.length; end - start >= MIN_ROW_RUN; end -= 1) {
      const metrics = fitRunMetrics(segment.slice(start, end));
      if (metrics.compatible) options.push({ start, end, residual: metrics.residual });
    }
  }
  const groups: IndexedSuggestion[][] = [];
  let cursor = 0;
  while (cursor + MIN_ROW_RUN <= segment.length) {
    const available = options
      .filter((option) => option.start >= cursor)
      .sort((left, right) => right.end - right.start - (left.end - left.start)
        || left.residual - right.residual
        || left.start - right.start);
    const chosen = available[0];
    if (!chosen) break;
    groups.push(segment.slice(chosen.start, chosen.end));
    cursor = chosen.end;
  }
  return groups;
};

const fallbackBaseline = (suggestion: FieldSuggestion) => {
  const field = suggestion.field;
  return field.rect.y + renderedFirstLineBaselineOffset({
    fontFamily: field.fontFamily ?? "Inter",
    fontSize: field.fontSize ?? 17,
    lineHeight: field.lineHeight ?? 1.6,
    paddingTop: field.padding.top,
  });
};

const baselineFor = (suggestion: FieldSuggestion) => suggestion.detectedBaseline ?? fallbackBaseline(suggestion);

const mergeRun = (
  run: readonly IndexedSuggestion[],
  textBlockNumber: number,
  extentRun: readonly IndexedSuggestion[] = run,
): IndexedSuggestion => {
  const ordered = [...run].sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y || left.index - right.index);
  const extentOrdered = [...extentRun].sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y || left.index - right.index);
  const first = ordered[0].suggestion;
  const extentFirst = extentOrdered[0].suggestion;
  const last = extentOrdered.at(-1)!.suggestion;
  const positions = fitPositions(ordered);
  const pitches = positions.slice(1).map((position, index) => position - positions[index]).filter((pitch) => pitch > 0);
  const pitch = bestFitLinePitch(positions) ?? median(pitches);
  const fontSize = first.field.fontSize ?? 17;
  const lineHeight = pitch / Math.max(1, fontSize);
  const groupedBaselineOffset = renderedFirstLineBaselineOffset({
    fontFamily: first.field.fontFamily ?? "Inter",
    fontSize,
    lineHeight,
    paddingTop: first.field.padding.top,
  });
  // Keep the first detected rule/cell as the local anchor. The fitted pitch
  // may differ slightly from the first neighbor delta, so do not regress the
  // first line into a new intercept.
  const firstBaseline = baselineFor(first);
  // Detector baselines can sit on the lower edge of a short first cell. Keep
  // that cell's original top in the merged bounds so the unified field does
  // not create a hole at a rounded panel boundary.
  const derivedY = firstBaseline - groupedBaselineOffset;
  const y = Math.max(0, Math.min(extentFirst.field.rect.y, derivedY));
  const finalBaseline = firstBaseline + pitch * (ordered.length - 1);
  const finalDescenderAllowance = Math.max(fontSize * .45, 4);
  const fittedBottom = finalBaseline + finalDescenderAllowance + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom;
  const rawBottom = last.field.rect.y + last.field.rect.height + TEXT_BLOCK_CHROME.paddingBottom + TEXT_BLOCK_CHROME.borderBottom;
  const bottom = Math.min(CANONICAL_PAGE_HEIGHT, Math.max(rawBottom, fittedBottom));
  const id = `text-block-${first.id}-${ordered.length}`;
  const confidence = Math.min(...ordered.map(({ suggestion }) => suggestion.confidence));
  const field = createTemplateField({
    ...first.field,
    id,
    name: `Text block ${textBlockNumber}`,
    rect: { x: first.field.rect.x, y, width: first.field.rect.width, height: Math.max(20, bottom - y) },
    fontSize,
    lineHeight,
    lineSpacingMode: "fit-lines",
    fitLines: { firstBaseline: Math.max(0, firstBaseline - y), pitch, lineCount: ordered.length },
    multiline: true,
    verticalAlign: "top",
    overflow: "clip",
    tabOrder: Math.min(...ordered.map(({ suggestion }) => suggestion.field.tabOrder)),
    confidence,
  });
  return {
    index: Math.min(...ordered.map(({ index }) => index)),
    suggestion: {
      id,
      field,
      confidence,
      origin: first.origin,
      selected: ordered.every(({ suggestion }) => suggestion.selected),
      reasons: [`Merged ${ordered.length} repeating rows`, `Fit Lines follows the ${Math.round(pitch * 100) / 100}-unit row pitch`],
    },
  };
};

/**
 * Applies the stable-row formatter to compatible local runs while preserving
 * isolated fields, PDF widgets, dense grids, explicit headers, and larger
 * multiline regions. Returned fields are ordered by geometry and receive a
 * contiguous tab order.
 */
export function formatUnifiedFieldSuggestions(suggestions: readonly FieldSuggestion[]): FieldSuggestion[] {
  if (suggestions.length < MIN_ROW_RUN) return suggestions.map((suggestion) => clone(suggestion));

  const candidates = suggestions.map((suggestion, index) => ({ suggestion, index }));
  const topology = rowCandidates(suggestions);
  const dense = new Set(topology.filter((candidate) => isDenseGridCandidate(candidate, topology)).map(({ index }) => index));
  const active = topology.filter(({ suggestion, index }) => !isPrintedBoundary(suggestion)
    && !isBlankPanelSuggestion(suggestion)
    && !dense.has(index));
  const activeIndices = new Set(active.map(({ index }) => index));
  const blockers = candidates
    .filter(({ index }) => !activeIndices.has(index))
    .map(({ suggestion }) => suggestion);
  const grouped = new Map<number, IndexedSuggestion>();
  let textBlockCount = 0;

  const lanes = new Set<number>();
  for (const seed of active) {
    if (lanes.has(seed.index)) continue;
    const lane = active
      .filter((candidate) => sameSuggestionLane(seed.suggestion, candidate.suggestion))
      .sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y || left.index - right.index);
    lane.forEach(({ index }) => lanes.add(index));
    let segment: IndexedSuggestion[] = [];
    const flush = () => {
      compatibleGroups(segment).forEach((run) => {
        const end = segment.indexOf(run.at(-1)!);
        const trailing = end >= 0 && end === segment.length - 2 ? segment.at(-1) : undefined;
        const runPositions = fitPositions(run);
        const runPitch = bestFitLinePitch(runPositions)
          ?? median(runPositions.slice(1).map((position, positionIndex) => position - runPositions[positionIndex]));
        const expectedTerminalPosition = runPositions.at(-1)! + runPitch;
        const trailingRect = trailing?.suggestion.field.rect;
        const expectedTerminalFits = trailingRect !== undefined
          && expectedTerminalPosition >= trailingRect.y - CELL_POSITION_TOLERANCE
          && expectedTerminalPosition <= trailingRect.y + trailingRect.height + CELL_POSITION_TOLERANCE;
        const geometryOnlyShort = trailing !== undefined
          && !finite(trailing.suggestion.detectedBaseline)
          && !finite(trailing.suggestion.detectedRowPosition)
          && heightOf(trailing.suggestion) < median(run.map(({ suggestion }) => heightOf(suggestion))) * MIN_ROW_HEIGHT_RATIO;
        // A short terminal cell can be the continuation area below a stable
        // measured run. Keep it inside the field bounds even when its own
        // height is too small to justify another fitted line.
        const extentRun = trailing && rowsAreAdjacent(run.at(-1)!.suggestion, trailing.suggestion, blockers)
          && !finite(trailing.suggestion.detectedBaseline)
          && (!expectedTerminalFits || geometryOnlyShort)
          ? [...run, trailing]
          : run;
        const merged = mergeRun(run, ++textBlockCount, extentRun);
        extentRun.forEach(({ index }) => grouped.set(index, merged));
      });
      segment = [];
    };
    lane.forEach((candidate, candidateIndex) => {
      const previous = segment.at(-1);
      const adjacent = previous && rowsAreAdjacent(previous.suggestion, candidate.suggestion, blockers);
      const terminalContinuation = adjacent
        && candidateIndex === lane.length - 1
        && segment.length >= MIN_ROW_RUN;
      if (!previous || (adjacent && rowHeightIsCompatible(segment, candidate)) || terminalContinuation) segment.push(candidate);
      else { flush(); segment = [candidate]; }
    });
    flush();
  }

  const output: Array<{ suggestion: FieldSuggestion; sourceOrder: number }> = [];
  candidates.forEach(({ suggestion, index }) => {
    if (!grouped.has(index)) output.push({ suggestion: clone(suggestion), sourceOrder: index });
  });
  const emitted = new Set<number>();
  grouped.forEach((merged, index) => {
    if (emitted.has(index)) return;
    const members = [...grouped.entries()].filter(([, value]) => value === merged).map(([memberIndex]) => memberIndex);
    members.forEach((memberIndex) => emitted.add(memberIndex));
    output.push({ suggestion: clone(merged.suggestion), sourceOrder: Math.min(...members) });
  });

  return output
    .sort((left, right) => left.suggestion.field.rect.y - right.suggestion.field.rect.y
      || left.suggestion.field.rect.x - right.suggestion.field.rect.x
      || left.sourceOrder - right.sourceOrder)
    .map(({ suggestion }, tabOrder) => ({ ...suggestion, field: { ...suggestion.field, tabOrder } }));
}
