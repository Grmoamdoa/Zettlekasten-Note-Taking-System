import type { CanvasViewport } from "./workspace-model";

export const CANVAS_ZOOM_RANGE = { min: .2, max: 2.5 } as const;

export type CanvasPoint = { x: number; y: number };
export type CanvasWheelInput = {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function clampCanvasZoom(zoom: number) {
  return clamp(zoom, CANVAS_ZOOM_RANGE.min, CANVAS_ZOOM_RANGE.max);
}

/** Keep the world coordinate beneath a viewport-local point visually fixed. */
export function zoomCanvasAtPoint(viewport: CanvasViewport, nextZoom: number, point?: CanvasPoint): CanvasViewport {
  const zoom = clampCanvasZoom(nextZoom);
  if (!point || zoom === viewport.zoom) return { ...viewport, zoom };
  const worldX = (point.x - viewport.panX) / viewport.zoom;
  const worldY = (point.y - viewport.panY) / viewport.zoom;
  return { zoom, panX: point.x - worldX * zoom, panY: point.y - worldY * zoom };
}

export function normalizedWheelPixels(delta: number, deltaMode: number, viewportExtent = 800) {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * Math.max(1, viewportExtent);
  return delta;
}

/** A continuous curve keeps pinch deltas smooth and mouse-wheel notches useful. */
export function canvasWheelZoomFactor(deltaY: number, deltaMode = 0, viewportExtent = 800) {
  const pixels = clamp(normalizedWheelPixels(deltaY, deltaMode, viewportExtent), -500, 500);
  return Math.exp(-pixels * .002);
}

/**
 * Browsers expose wheels and two-finger scrolling through the same event. A
 * modifier is a reliable browser-pinch signal; line/page deltas and large,
 * vertical pixel deltas cover ordinary coarse mouse wheels while preserving
 * fine two-finger scrolling as canvas pan.
 */
export function canvasWheelIntent({ deltaX, deltaY, deltaMode, ctrlKey, metaKey }: CanvasWheelInput): "zoom" | "pan" {
  if (ctrlKey || metaKey || deltaMode !== 0) return "zoom";
  return Math.abs(deltaY) >= 50 && Math.abs(deltaY) > Math.abs(deltaX) ? "zoom" : "pan";
}

export function zoomCanvasWithWheel(viewport: CanvasViewport, deltaY: number, point: CanvasPoint, deltaMode = 0, viewportExtent = 800) {
  return zoomCanvasAtPoint(viewport, viewport.zoom * canvasWheelZoomFactor(deltaY, deltaMode, viewportExtent), point);
}
