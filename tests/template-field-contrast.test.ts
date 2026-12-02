import { describe, expect, it } from "vitest";
import {
  chooseTemplateFieldTextColor,
  contrastRatio,
  evaluateTemplateFieldTextColor,
  relativeLuminance,
  sampleTemplateFieldBackground,
  type RasterPixels,
} from "../app/template-field-contrast";

type Rgb = readonly [number, number, number];

const raster = (width: number, height: number, color: Rgb): RasterPixels => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    data[offset] = color[0]; data[offset + 1] = color[1]; data[offset + 2] = color[2]; data[offset + 3] = 255;
  }
  return { width, height, data };
};

const paint = (pixels: RasterPixels, x: number, y: number, color: Rgb) => {
  if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return;
  const offset = (y * pixels.width + x) * 4;
  pixels.data[offset] = color[0]; pixels.data[offset + 1] = color[1]; pixels.data[offset + 2] = color[2]; pixels.data[offset + 3] = 255;
};

const rectangle = (pixels: RasterPixels, x: number, y: number, width: number, height: number, color: Rgb) => {
  for (let column = x; column < x + width; column += 1) {
    paint(pixels, column, y, color); paint(pixels, column, y + height - 1, color);
  }
  for (let row = y; row < y + height; row += 1) {
    paint(pixels, x, row, color); paint(pixels, x + width - 1, row, color);
  }
};

describe("automatic template field contrast", () => {
  it("uses dark ink for a light panel despite a printed border and heading", () => {
    const pixels = raster(160, 100, [239, 235, 225]);
    rectangle(pixels, 10, 10, 140, 80, [33, 38, 42]);
    // A dense printed heading and rule should be rejected by the local mode.
    for (let y = 22; y < 34; y += 1) for (let x = 22; x < 124; x += 1) paint(pixels, x, y, [44, 47, 51]);
    for (let x = 24; x < 138; x += 1) paint(pixels, x, 72, [44, 47, 51]);

    const decision = evaluateTemplateFieldTextColor(pixels, { x: 10, y: 10, width: 140, height: 80 });
    expect(decision.color).toBe("#242424");
    expect(decision.background.luminance).toBeGreaterThan(.75);
    expect(decision.darkContrast).toBeGreaterThan(decision.lightContrast);
    expect(decision.contrast).toBeGreaterThan(8);
  });

  it("uses light ink for a dark panel despite a bright printed border and text", () => {
    const pixels = raster(160, 100, [29, 35, 43]);
    rectangle(pixels, 10, 10, 140, 80, [231, 235, 240]);
    for (let y = 22; y < 34; y += 1) for (let x = 22; x < 124; x += 1) paint(pixels, x, y, [218, 222, 229]);
    for (let x = 24; x < 138; x += 1) paint(pixels, x, 72, [218, 222, 229]);

    const decision = evaluateTemplateFieldTextColor(pixels, { x: 10, y: 10, width: 140, height: 80 });
    expect(decision.color).toBe("#f1f2f4");
    expect(decision.background.luminance).toBeLessThan(.06);
    expect(decision.lightContrast).toBeGreaterThan(decision.darkContrast);
    expect(decision.contrast).toBeGreaterThan(9);
  });

  it("samples each local panel independently on a split raster page", () => {
    const pixels = raster(240, 120, [244, 240, 232]);
    for (let y = 0; y < pixels.height; y += 1) for (let x = 120; x < pixels.width; x += 1) paint(pixels, x, y, [34, 40, 49]);
    rectangle(pixels, 8, 12, 96, 88, [24, 28, 32]);
    rectangle(pixels, 136, 12, 96, 88, [231, 235, 239]);

    expect(chooseTemplateFieldTextColor(pixels, { x: 8, y: 12, width: 96, height: 88 })).toBe("#242424");
    expect(chooseTemplateFieldTextColor(pixels, { x: 136, y: 12, width: 96, height: 88 })).toBe("#f1f2f4");
  });

  it("uses real WCAG relative-luminance contrast math", () => {
    expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1, 8);
    expect(relativeLuminance([0, 0, 0])).toBeCloseTo(0, 8);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 8);
    const sample = sampleTemplateFieldBackground(raster(12, 12, [240, 240, 240]), { x: 0, y: 0, width: 12, height: 12 });
    expect(sample.rgb[0]).toBe(240);
    expect(sample.sampleCount).toBeGreaterThan(0);
  });
});

