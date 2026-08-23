import type { ArrowGeometry, Transform } from "./workspace-model";

type Point = { x: number; y: number };
export type ArrowControlName = "tail" | "bend" | "tip";

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const unit = (a: Point, b: Point): Point => {
  const length = distance(a, b);
  return length > 1e-6 ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : { x: 1, y: 0 };
};
const add = (point: Point, direction: Point, amount: number): Point => ({ x: point.x + direction.x * amount, y: point.y + direction.y * amount });

/**
 * Builds a two-segment cubic curve through the three authored arrow points.
 * The tangent at the bend is derived from the adjacent secants, so the bend
 * remains a visible point while the rendered path stays smooth. The explicit
 * arrowhead renderer uses the same final segment for its physical tangent.
 */
export function primitiveArrowPath(arrow: ArrowGeometry): string {
  const { tail, bend, tip } = arrow;
  if (!bend) return `M ${tail.x * 100} ${tail.y * 100} L ${tip.x * 100} ${tip.y * 100}`;
  const incoming = unit(tail, bend);
  const outgoing = unit(bend, tip);
  const tangentSum = { x: incoming.x + outgoing.x, y: incoming.y + outgoing.y };
  const tangentLength = Math.hypot(tangentSum.x, tangentSum.y);
  const tangent = tangentLength > 1e-6 ? { x: tangentSum.x / tangentLength, y: tangentSum.y / tangentLength } : outgoing;
  const bendHandle = Math.min(distance(tail, bend), distance(bend, tip)) * .42;
  const firstHandle = distance(tail, bend) * .42;
  const lastHandle = distance(bend, tip) * .42;
  const firstControl = add(tail, incoming, firstHandle);
  const secondControl = add(bend, tangent, -bendHandle);
  const thirdControl = add(bend, tangent, bendHandle);
  const fourthControl = add(tip, outgoing, -lastHandle);
  const scale = (point: Point) => `${point.x * 100} ${point.y * 100}`;
  return `M ${scale(tail)} C ${scale(firstControl)} ${scale(secondControl)} ${scale(bend)} C ${scale(thirdControl)} ${scale(fourthControl)} ${scale(tip)}`;
}

/**
 * Visible shaft path with its endpoint tucked beneath the arrowhead. The
 * shaft keeps a rounded cap at the tail, while ending well inside the opaque
 * triangle prevents that cap from peeking through at any supported zoom.
 */
export function primitiveArrowVisiblePath(arrow: ArrowGeometry, width: number, height: number): string {
  const tangent = arrow.bend ? unit(arrow.bend, arrow.tip) : unit(arrow.tail, arrow.tip);
  const physicalTangent = { x: tangent.x * width, y: tangent.y * height };
  const length = Math.hypot(physicalTangent.x, physicalTangent.y);
  if (length <= 1e-6) return primitiveArrowPath(arrow);
  const trim = 12;
  const tip = {
    x: arrow.tip.x - physicalTangent.x / length * trim / width,
    y: arrow.tip.y - physicalTangent.y / length * trim / height,
  };
  return primitiveArrowPath({ ...arrow, tip });
}

/**
 * Returns an arrowhead in the same (non-uniformly scaled) coordinate system
 * as the primitive SVG.  SVG markers inherit the 100x100 viewBox transform;
 * on a wide, shallow block that transform turns a marker triangle into a
 * horizontal dash.  Building the head from physical block dimensions keeps
 * its two sides equal and makes it follow the final path tangent.
 */
export function primitiveArrowHeadPath(arrow: ArrowGeometry, width: number, height: number): string {
  const tangent = arrow.bend ? unit(arrow.bend, arrow.tip) : unit(arrow.tail, arrow.tip);
  const physicalTangent = { x: tangent.x * width, y: tangent.y * height };
  const physicalLength = Math.hypot(physicalTangent.x, physicalTangent.y);
  if (physicalLength <= 1e-6) return "";
  const direction = { x: physicalTangent.x / physicalLength, y: physicalTangent.y / physicalLength };
  const perpendicular = { x: -direction.y, y: direction.x };
  // Keep the head a consistent physical size regardless of the block's
  // aspect ratio.  The points below are converted back into the stretched
  // viewBox, so only the tangent is orientation-dependent.
  const headLength = 16;
  const headHalfWidth = 7.2;
  const tip = { x: arrow.tip.x * width, y: arrow.tip.y * height };
  const base = { x: tip.x - direction.x * headLength, y: tip.y - direction.y * headLength };
  const left = { x: base.x + perpendicular.x * headHalfWidth, y: base.y + perpendicular.y * headHalfWidth };
  const right = { x: base.x - perpendicular.x * headHalfWidth, y: base.y - perpendicular.y * headHalfWidth };
  const normalize = (point: Point) => `${point.x / width * 100} ${point.y / height * 100}`;
  return `M ${normalize(tip)} L ${normalize(left)} L ${normalize(right)} Z`;
}

/**
 * Expands and recenters an arrow block around a dragged control point while
 * preserving every other authored point in world space. Keeping the points
 * normalized inside the reframed block makes large curves persist and keeps
 * their full footprint available to selection and lasso linking.
 */
export function reframeArrowControl(
  transform: Transform,
  arrow: ArrowGeometry,
  handle: ArrowControlName,
  worldPoint: Point,
  padding = 12,
): { transform: Transform; arrow: ArrowGeometry } {
  const radians = transform.rotation * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const center = { x: transform.x + transform.width / 2, y: transform.y + transform.height / 2 };
  const toLocal = (point: Point): Point => {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    return {
      x: dx * cosine + dy * sine + transform.width / 2,
      y: -dx * sine + dy * cosine + transform.height / 2,
    };
  };
  const authored: Partial<Record<ArrowControlName, Point>> = {
    tail: { x: arrow.tail.x * transform.width, y: arrow.tail.y * transform.height },
    ...(arrow.bend ? { bend: { x: arrow.bend.x * transform.width, y: arrow.bend.y * transform.height } } : {}),
    tip: { x: arrow.tip.x * transform.width, y: arrow.tip.y * transform.height },
  };
  authored[handle] = toLocal(worldPoint);
  const points = Object.values(authored) as Point[];
  const minimumX = Math.min(...points.map((point) => point.x));
  const maximumX = Math.max(...points.map((point) => point.x));
  const minimumY = Math.min(...points.map((point) => point.y));
  const maximumY = Math.max(...points.map((point) => point.y));
  const width = Math.max(48, maximumX - minimumX + padding * 2);
  const height = Math.max(48, maximumY - minimumY + padding * 2);
  const left = (minimumX + maximumX - width) / 2;
  const top = (minimumY + maximumY - height) / 2;
  const localCenterShift = {
    x: left + width / 2 - transform.width / 2,
    y: top + height / 2 - transform.height / 2,
  };
  const nextCenter = {
    x: center.x + localCenterShift.x * cosine - localCenterShift.y * sine,
    y: center.y + localCenterShift.x * sine + localCenterShift.y * cosine,
  };
  const normalized = (point: Point): Point => ({ x: (point.x - left) / width, y: (point.y - top) / height });
  return {
    transform: { x: nextCenter.x - width / 2, y: nextCenter.y - height / 2, width, height, rotation: transform.rotation },
    arrow: {
      tail: normalized(authored.tail!),
      ...(authored.bend ? { bend: normalized(authored.bend) } : {}),
      tip: normalized(authored.tip!),
    },
  };
}
