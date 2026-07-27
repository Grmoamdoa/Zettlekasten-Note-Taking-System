import { describe, expect, it } from "vitest";
import { CANVAS_ZOOM_RANGE, canvasWheelIntent, canvasWheelZoomFactor, normalizedWheelPixels, zoomCanvasAtPoint, zoomCanvasWithWheel } from "../app/canvas-viewport";

describe("canvas viewport zoom", () => {
  it("keeps the world point under an off-center focal point fixed from a zoomed-out viewport", () => {
    const viewport = { panX: 310, panY: -145, zoom: .2 };
    const focal = { x: 780, y: 465 };
    const before = { x: (focal.x - viewport.panX) / viewport.zoom, y: (focal.y - viewport.panY) / viewport.zoom };
    const next = zoomCanvasAtPoint(viewport, .78, focal);
    expect(next.zoom).toBe(.78);
    expect((focal.x - next.panX) / next.zoom).toBeCloseTo(before.x, 10);
    expect((focal.y - next.panY) / next.zoom).toBeCloseTo(before.y, 10);
  });

  it("clamps zoom while retaining focal-point invariance at both limits", () => {
    const focal = { x: 150, y: 260 };
    const min = zoomCanvasAtPoint({ panX: 20, panY: 40, zoom: .42 }, .01, focal);
    const max = zoomCanvasAtPoint({ panX: 20, panY: 40, zoom: 1.4 }, 99, focal);
    expect(min.zoom).toBe(CANVAS_ZOOM_RANGE.min);
    expect(max.zoom).toBe(CANVAS_ZOOM_RANGE.max);
    expect((focal.x - min.panX) / min.zoom).toBeCloseTo((focal.x - 20) / .42, 10);
    expect((focal.y - max.panY) / max.zoom).toBeCloseTo((focal.y - 40) / 1.4, 10);
  });

  it("normalizes wheel modes and uses smooth, directional zoom", () => {
    expect(normalizedWheelPixels(1, 1)).toBe(16);
    expect(normalizedWheelPixels(1, 2, 640)).toBe(640);
    expect(canvasWheelZoomFactor(-8)).toBeGreaterThan(1);
    expect(canvasWheelZoomFactor(8)).toBeLessThan(1);
    expect(zoomCanvasWithWheel({ panX: 0, panY: 0, zoom: 1 }, -4, { x: 100, y: 100 }).zoom).toBeGreaterThan(1);
  });

  it("zooms coarse wheels and pinch gestures while preserving fine trackpad pan", () => {
    expect(canvasWheelIntent({ deltaX: 0, deltaY: -120, deltaMode: 0 })).toBe("zoom");
    expect(canvasWheelIntent({ deltaX: 0, deltaY: -3, deltaMode: 1 })).toBe("zoom");
    expect(canvasWheelIntent({ deltaX: 0, deltaY: -4, deltaMode: 0, ctrlKey: true })).toBe("zoom");
    expect(canvasWheelIntent({ deltaX: 3, deltaY: 6, deltaMode: 0 })).toBe("pan");
    expect(canvasWheelIntent({ deltaX: 80, deltaY: 60, deltaMode: 0 })).toBe("pan");
  });
});
