import { NOTEBOOK_PAGE_BOUNDS, rotatedAxisAlignedBounds } from "./geometry";
import type { Page, Transform } from "./workspace-model";

export const NOTEBOOK_ZOOM_RANGE = { min: 40, max: 200 } as const;

export type Box = { x: number; y: number; width: number; height: number };
export type Insets = { top: number; right: number; bottom: number; left: number };

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));
const finite = (value: number, fallback = 0) => Number.isFinite(value) ? value : fallback;

const zeroInsets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Returns the largest whole-percent zoom that keeps the complete notebook
 * notebook page inside the usable viewport. The floor is intentional: a
 * fractional percentage rounded up could clip the page by a pixel.
 */
export function notebookFitZoomPercent({
  width,
  height,
  padding = zeroInsets,
  occlusion = zeroInsets,
  breathingRoom = 24,
  minimum = NOTEBOOK_ZOOM_RANGE.min,
  maximum = NOTEBOOK_ZOOM_RANGE.max,
}: {
  width: number;
  height: number;
  padding?: Partial<Insets>;
  occlusion?: Partial<Insets>;
  breathingRoom?: number;
  minimum?: number;
  maximum?: number;
}) {
  const usableWidth = Math.max(1, finite(width) - finite(padding.left ?? 0) - finite(padding.right ?? 0) - finite(occlusion.left ?? 0) - finite(occlusion.right ?? 0) - Math.max(0, breathingRoom) * 2);
  const usableHeight = Math.max(1, finite(height) - finite(padding.top ?? 0) - finite(padding.bottom ?? 0) - finite(occlusion.top ?? 0) - finite(occlusion.bottom ?? 0) - Math.max(0, breathingRoom) * 2);
  const scale = Math.min(usableWidth / NOTEBOOK_PAGE_BOUNDS.width, usableHeight / NOTEBOOK_PAGE_BOUNDS.height);
  return clamp(Math.floor(scale * 100), minimum, maximum);
}

function boxForTransform(transform: Transform): Box {
  const box = rotatedAxisAlignedBounds(transform);
  return { x: finite(box.x), y: finite(box.y), width: Math.max(0, finite(box.width)), height: Math.max(0, finite(box.height)) };
}

function boxForPoints(points: readonly { x: number; y: number }[], padding = 0): Box | null {
  if (!points.length) return null;
  const xs = points.map((point) => finite(point.x));
  const ys = points.map((point) => finite(point.y));
  const left = Math.min(...xs) - padding;
  const top = Math.min(...ys) - padding;
  const right = Math.max(...xs) + padding;
  const bottom = Math.max(...ys) + padding;
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

function unionBoxes(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Includes rotated objects, lasso polygons, and freehand strokes in Canvas fit. */
export function canvasContentBounds(page: Pick<Page, "blocks" | "attachments" | "regions" | "strokes">): Box | null {
  const boxes: Box[] = [
    ...page.blocks.map(boxForTransform),
    ...page.attachments.map(boxForTransform),
    ...page.regions.map((region) => boxForPoints(region.points ?? [], 0) ?? boxForTransform(region)),
    ...page.strokes.flatMap((stroke) => {
      const box = boxForPoints(stroke.points, Math.max(0, finite(stroke.size)) / 2);
      return box ? [box] : [];
    }),
  ];
  return unionBoxes(boxes);
}

export type CanvasFitViewport = { zoom: number; panX: number; panY: number };

/** Fit Canvas content with the established 60px total breathing margin. */
export function fitCanvasViewport(bounds: Box, viewport: { width: number; height: number }, {
  minimum = .2,
  maximum = 1.2,
  breathingRoom = 60,
}: { minimum?: number; maximum?: number; breathingRoom?: number } = {}): CanvasFitViewport {
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const usableWidth = Math.max(1, finite(viewport.width) - Math.max(0, breathingRoom) * 2);
  const usableHeight = Math.max(1, finite(viewport.height) - Math.max(0, breathingRoom) * 2);
  const zoom = clamp(Math.min(usableWidth / width, usableHeight / height), minimum, maximum);
  return {
    zoom,
    panX: (finite(viewport.width) - width * zoom) / 2 - finite(bounds.x) * zoom,
    panY: (finite(viewport.height) - height * zoom) / 2 - finite(bounds.y) * zoom,
  };
}
