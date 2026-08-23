import type { Transform } from "./workspace-model";

export type Point = { x: number; y: number };

export const NOTEBOOK_PAGE_BOUNDS = { width: 820, height: 1060 } as const;
export const DEFAULT_TRANSFORM_MINIMUM = { width: 80, height: 60 } as const;
export const TEXT_BOX_MINIMUM = { width: 40, height: 32 } as const;

export type RectBounds = { width: number; height: number };

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

/** The honest page-space footprint of a rotated object. */
export function rotatedAxisAlignedBounds(transform: Transform): Transform {
  const radians = (transform.rotation * Math.PI) / 180;
  const width = Math.abs(transform.width * Math.cos(radians)) + Math.abs(transform.height * Math.sin(radians));
  const height = Math.abs(transform.width * Math.sin(radians)) + Math.abs(transform.height * Math.cos(radians));
  return {
    x: transform.x + (transform.width - width) / 2,
    y: transform.y + (transform.height - height) / 2,
    width,
    height,
    rotation: 0,
  };
}

/**
 * Recovery used only for an active manipulation. It preserves stored geometry
 * during reading, but makes a selected object's visible footprint and handles
 * reachable once the user begins moving, resizing, or rotating it.
 */
export function clampTransformToBounds(transform: Transform, bounds: RectBounds = NOTEBOOK_PAGE_BOUNDS, minimum: Pick<Transform, "width" | "height"> = DEFAULT_TRANSFORM_MINIMUM): Transform {
  let width = clamp(transform.width, Math.min(minimum.width, bounds.width), bounds.width);
  let height = clamp(transform.height, Math.min(minimum.height, bounds.height), bounds.height);
  const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
  let candidate: Transform = {
    x: finite(transform.x, 0), y: finite(transform.y, 0), width, height,
    rotation: finite(transform.rotation, 0),
  };

  // A rotated full-page rectangle can still have a larger AABB than the page.
  // Scale only during recovery so its complete transformed footprint fits.
  const initialBounds = rotatedAxisAlignedBounds(candidate);
  const scale = Math.min(1, bounds.width / initialBounds.width, bounds.height / initialBounds.height);
  if (scale < 1) {
    width = Math.max(Math.min(minimum.width, bounds.width), width * scale);
    height = Math.max(Math.min(minimum.height, bounds.height), height * scale);
    candidate = { ...candidate, width, height };
  }

  const visual = rotatedAxisAlignedBounds(candidate);
  const horizontalInset = (candidate.width - visual.width) / 2;
  const verticalInset = (candidate.height - visual.height) / 2;
  return {
    ...candidate,
    x: clamp(candidate.x, -horizontalInset, bounds.width - visual.width - horizontalInset),
    y: clamp(candidate.y, -verticalInset, bounds.height - visual.height - verticalInset),
  };
}

/** Convert a page-space pointer delta into the selected object's local axes. */
export function resizeDimensionsFromWorldDelta(
  transform: Transform,
  delta: Point,
  minimum: Pick<Transform, "width" | "height"> = DEFAULT_TRANSFORM_MINIMUM,
) {
  const radians = (transform.rotation * Math.PI) / 180;
  const localX = delta.x * Math.cos(radians) + delta.y * Math.sin(radians);
  const localY = -delta.x * Math.sin(radians) + delta.y * Math.cos(radians);
  return {
    width: Math.max(minimum.width, transform.width + localX),
    height: Math.max(minimum.height, transform.height + localY),
  };
}

/**
 * Keeps a moved object reachable without changing its authored dimensions.
 *
 * Grow-to-fit text can legitimately become taller than a notebook page. The
 * general recovery clamp above is appropriate for resize/rotate operations,
 * but using it for a move would silently shorten that text box as soon as its
 * grab handle is pressed. Oversized objects instead retain their complete size
 * and may travel while at least a small, grabbable portion remains on-page.
 */
export function clampTransformPositionToBounds(transform: Transform, bounds: RectBounds = NOTEBOOK_PAGE_BOUNDS, minimumVisible = 60): Transform {
  const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
  const candidate = {
    ...transform,
    x: finite(transform.x, 0),
    y: finite(transform.y, 0),
    width: Math.max(0, finite(transform.width, 0)),
    height: Math.max(0, finite(transform.height, 0)),
    rotation: finite(transform.rotation, 0),
  };
  const visual = rotatedAxisAlignedBounds(candidate);
  const horizontalInset = candidate.x - visual.x;
  const verticalInset = candidate.y - visual.y;
  const axis = (position: number, size: number, limit: number, inset: number) => {
    const visible = Math.min(Math.max(1, minimumVisible), limit, size || limit);
    const minimum = size <= limit ? 0 : visible - size;
    const maximum = size <= limit ? limit - size : limit - visible;
    return clamp(position - inset, minimum, maximum) + inset;
  };
  return {
    ...candidate,
    x: axis(candidate.x, visual.width, bounds.width, horizontalInset),
    y: axis(candidate.y, visual.height, bounds.height, verticalInset),
  };
}

/** Keep a multi-selection together while its union remains inside page bounds. */
export function clampGroupTranslation(transforms: readonly Transform[], delta: Point, bounds: RectBounds = NOTEBOOK_PAGE_BOUNDS): Point {
  if (!transforms.length) return delta;
  const visual = transforms.map(rotatedAxisAlignedBounds);
  const left = Math.min(...visual.map((item) => item.x));
  const top = Math.min(...visual.map((item) => item.y));
  const right = Math.max(...visual.map((item) => item.x + item.width));
  const bottom = Math.max(...visual.map((item) => item.y + item.height));
  const nextX = right - left <= bounds.width
    ? clamp(delta.x, -left, bounds.width - right)
    : bounds.width / 2 - (left + right) / 2;
  const nextY = bottom - top <= bounds.height
    ? clamp(delta.y, -top, bounds.height - bottom)
    : bounds.height / 2 - (top + bottom) / 2;
  return { x: nextX, y: nextY };
}

const orientation = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const pointOnSegment = (point: Point, start: Point, end: Point) => {
  const epsilon = 0.0001;
  return Math.abs(orientation(start, end, point)) <= epsilon
    && point.x >= Math.min(start.x, end.x) - epsilon
    && point.x <= Math.max(start.x, end.x) + epsilon
    && point.y >= Math.min(start.y, end.y) - epsilon
    && point.y <= Math.max(start.y, end.y) + epsilon;
};

export function pointInPolygon(point: Point, polygon: Point[]) {
  if (polygon.some((vertex, index) => pointOnSegment(point, vertex, polygon[(index + 1) % polygon.length]))) return true;
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    const crosses = (currentPoint.y > point.y) !== (previousPoint.y > point.y)
      && point.x < ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) / ((previousPoint.y - currentPoint.y) || Number.EPSILON) + currentPoint.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point) {
  const abC = orientation(a, b, c);
  const abD = orientation(a, b, d);
  const cdA = orientation(c, d, a);
  const cdB = orientation(c, d, b);
  if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
  return pointOnSegment(c, a, b) || pointOnSegment(d, a, b) || pointOnSegment(a, c, d) || pointOnSegment(b, c, d);
}

export function polylineIntersectsPolygon(points: Point[], polygon: Point[]) {
  if (!points.length || polygon.length < 3) return false;
  if (points.some((point) => pointInPolygon(point, polygon))) return true;
  for (let pointIndex = 1; pointIndex < points.length; pointIndex += 1) {
    for (let edgeIndex = 0; edgeIndex < polygon.length; edgeIndex += 1) {
      if (segmentsIntersect(points[pointIndex - 1], points[pointIndex], polygon[edgeIndex], polygon[(edgeIndex + 1) % polygon.length])) return true;
    }
  }
  return false;
}
