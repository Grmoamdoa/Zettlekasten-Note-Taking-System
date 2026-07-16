import { Transform } from "./workspace-model";

export type SnapAxis = "x" | "y" | "baseline";
export type SnapGuide = {
  id: string;
  axis: SnapAxis;
  position: number;
  kind: "page-edge" | "page-center" | "safe-margin" | "template" | "field" | "object-edge" | "object-center" | "object-baseline";
  priority?: number;
  label?: string;
};

export type SnapOptions = {
  zoom: number;
  thresholdPx?: number;
  enabled?: boolean;
  baselineOffset?: number;
  axes?: readonly ("x" | "y")[];
};

export type SnapResult = {
  rect: Transform;
  guides: SnapGuide[];
  distance: { x?: number; y?: number; baseline?: number };
};

const guidePriority = (guide: SnapGuide) => guide.priority ?? (
  guide.kind === "template" || guide.kind === "field" ? 0
    : guide.kind === "object-baseline" ? 1
      : guide.kind === "object-edge" ? 2
        : guide.kind === "object-center" ? 3
          : guide.kind === "safe-margin" ? 4 : 5
);

/** Converts a stable screen-pixel affordance into canonical page units. */
export const screenPixelsToPageUnits = (pixels: number, zoom: number) => pixels / Math.max(.01, zoom);

export function snapThreshold(zoom: number, pixels = 8) {
  return screenPixelsToPageUnits(pixels, zoom);
}

/** Canonical layout geometry is persisted at millipixel precision. */
export const normalizeTransform = (rect: Transform): Transform => {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return { ...rect, x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height), rotation: round(rect.rotation) };
};

type Candidate = { guide: SnapGuide; delta: number; distance: number; anchor: "start" | "center" | "end" | "baseline" };

function nearestCandidate(anchors: Array<{ value: number; anchor: Candidate["anchor"] }>, guides: SnapGuide[], threshold: number) {
  const candidates = guides.flatMap((guide) => anchors.map(({ value, anchor }) => ({ guide, delta: guide.position - value, distance: Math.abs(guide.position - value), anchor })))
    .filter((candidate) => candidate.distance <= threshold);
  candidates.sort((left, right) => left.distance - right.distance || guidePriority(left.guide) - guidePriority(right.guide) || left.guide.id.localeCompare(right.guide.id) || left.anchor.localeCompare(right.anchor));
  return candidates[0];
}

/**
 * Resolves each axis independently. Baselines adjust `y` by solving backwards
 * from the real first-line baseline offset rather than snapping the outer box.
 */
export function resolveSnap(rect: Transform, guides: readonly SnapGuide[], options: SnapOptions): SnapResult {
  if (options.enabled === false) return { rect: normalizeTransform(rect), guides: [], distance: {} };
  const threshold = snapThreshold(options.zoom, options.thresholdPx ?? 8);
  const axes = new Set(options.axes ?? ["x", "y"]);
  const result: Transform = { ...rect };
  const used: SnapGuide[] = [];
  const distance: SnapResult["distance"] = {};

  if (axes.has("x")) {
    const candidate = nearestCandidate([
      { value: rect.x, anchor: "start" }, { value: rect.x + rect.width / 2, anchor: "center" }, { value: rect.x + rect.width, anchor: "end" },
    ], guides.filter((guide) => guide.axis === "x"), threshold);
    if (candidate) { result.x += candidate.delta; used.push(candidate.guide); distance.x = candidate.distance; }
  }

  if (axes.has("y")) {
    const candidate = nearestCandidate([
      { value: rect.y, anchor: "start" }, { value: rect.y + rect.height / 2, anchor: "center" }, { value: rect.y + rect.height, anchor: "end" },
    ], guides.filter((guide) => guide.axis === "y"), threshold);
    const baseline = nearestCandidate([{ value: rect.y + (options.baselineOffset ?? 0), anchor: "baseline" }], guides.filter((guide) => guide.axis === "baseline"), threshold);
    const best = [candidate, baseline].filter((item): item is Candidate => !!item).sort((left, right) => left.distance - right.distance || guidePriority(left.guide) - guidePriority(right.guide) || left.guide.id.localeCompare(right.guide.id))[0];
    if (best) {
      result.y += best.delta;
      used.push(best.guide);
      if (best.anchor === "baseline") distance.baseline = best.distance;
      else distance.y = best.distance;
    }
  }
  return { rect: normalizeTransform(result), guides: used, distance };
}

/**
 * Right/bottom resize semantics: keep the opposite (top-left) anchor fixed and
 * solve width/height from the dragged edge. Moving the whole box here is a
 * subtle but very visible precision error.
 */
export function resolveResizeSnap(rect: Transform, guides: readonly SnapGuide[], options: SnapOptions): SnapResult {
  if (options.enabled === false) return { rect: normalizeTransform(rect), guides: [], distance: {} };
  const threshold = snapThreshold(options.zoom, options.thresholdPx ?? 8);
  const axes = new Set(options.axes ?? ["x", "y"]);
  const result: Transform = { ...rect };
  const used: SnapGuide[] = [];
  const distance: SnapResult["distance"] = {};
  if (axes.has("x")) {
    const candidate = nearestCandidate([{ value: rect.x + rect.width, anchor: "end" }], guides.filter((guide) => guide.axis === "x"), threshold);
    if (candidate) { result.width = Math.max(1, rect.width + candidate.delta); used.push(candidate.guide); distance.x = candidate.distance; }
  }
  if (axes.has("y")) {
    const candidate = nearestCandidate([{ value: rect.y + rect.height, anchor: "end" }], guides.filter((guide) => guide.axis === "y"), threshold);
    if (candidate) { result.height = Math.max(1, rect.height + candidate.delta); used.push(candidate.guide); distance.y = candidate.distance; }
  }
  return { rect: normalizeTransform(result), guides: used, distance };
}

export function objectSnapGuides(blocks: readonly (Transform & { id: string; baseline?: number })[]): SnapGuide[] {
  return blocks.flatMap((block) => [
    { id: `${block.id}-left`, axis: "x" as const, position: block.x, kind: "object-edge" as const },
    { id: `${block.id}-center-x`, axis: "x" as const, position: block.x + block.width / 2, kind: "object-center" as const },
    { id: `${block.id}-right`, axis: "x" as const, position: block.x + block.width, kind: "object-edge" as const },
    { id: `${block.id}-top`, axis: "y" as const, position: block.y, kind: "object-edge" as const },
    { id: `${block.id}-center-y`, axis: "y" as const, position: block.y + block.height / 2, kind: "object-center" as const },
    { id: `${block.id}-bottom`, axis: "y" as const, position: block.y + block.height, kind: "object-edge" as const },
    ...(block.baseline === undefined ? [] : [{ id: `${block.id}-baseline`, axis: "baseline" as const, position: block.baseline, kind: "object-baseline" as const }]),
  ]);
}

export function pageSnapGuides(width = 820, height = 1060, margin = 48): SnapGuide[] {
  return [
    { id: "page-left", axis: "x", position: 0, kind: "page-edge" }, { id: "page-right", axis: "x", position: width, kind: "page-edge" },
    { id: "page-center-x", axis: "x", position: width / 2, kind: "page-center" }, { id: "margin-left", axis: "x", position: margin, kind: "safe-margin" }, { id: "margin-right", axis: "x", position: width - margin, kind: "safe-margin" },
    { id: "page-top", axis: "y", position: 0, kind: "page-edge" }, { id: "page-bottom", axis: "y", position: height, kind: "page-edge" },
    { id: "page-center-y", axis: "y", position: height / 2, kind: "page-center" }, { id: "margin-top", axis: "y", position: margin, kind: "safe-margin" }, { id: "margin-bottom", axis: "y", position: height - margin, kind: "safe-margin" },
  ];
}
