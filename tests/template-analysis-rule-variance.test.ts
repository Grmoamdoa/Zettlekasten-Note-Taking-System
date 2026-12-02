import { describe, expect, it } from "vitest";
import { analyzeRasterPixels, type RasterPixels } from "../app/template-analysis";

const paper = (width: number, height: number): RasterPixels => {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let index = 3; index < data.length; index += 4) data[index] = 255;
  return { width, height, data };
};

const ink = (pixels: RasterPixels, x: number, y: number) => {
  if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return;
  const offset = (y * pixels.width + x) * 4;
  pixels.data[offset] = 32; pixels.data[offset + 1] = 52; pixels.data[offset + 2] = 72;
};

const dashedHorizontal = (pixels: RasterPixels, y: number, start: number, end: number) => {
  for (let x = start; x <= end; x += 1) if (x % 12 < 10) ink(pixels, x, y);
};

const upscaleNearest = (pixels: RasterPixels, scale: number): RasterPixels => {
  const result = paper(pixels.width * scale, pixels.height * scale);
  for (let y = 0; y < result.height; y += 1) for (let x = 0; x < result.width; x += 1) {
    const sourceOffset = (Math.floor(y / scale) * pixels.width + Math.floor(x / scale)) * 4;
    if (pixels.data[sourceOffset] < 200) ink(result, x, y);
  }
  return result;
};

describe("raster rule variance", () => {
  it("preserves writing rule remainders and unrelated columns beside partial cells", () => {
    const pixels = paper(1000, 900);
    for (const y of [200, 250, 300, 350, 400]) {
      for (let x = 80; x <= 440; x++) ink(pixels,x,y);
      for (let x = 580; x <= 940; x++) ink(pixels,x,y);
    }
    for (let y = 200; y <= 400; y++) { ink(pixels,110,y); ink(pixels,170,y); }
    const result = analyzeRasterPixels(pixels).suggestions;
    const right = result.filter(s => s.field.rect.x > 570 * .82);
    const remainders = result.filter(s => Math.abs(s.field.rect.x - 170 * .82) < 1);
    expect(right).toHaveLength(5);
    expect(remainders).toHaveLength(5);
    expect(remainders.every(s => s.field.rect.width > 265 * .82)).toBe(true);
  });
  it("keeps a dashed writing box detectable after raster resampling", () => {
    const base = paper(180, 120);
    for (let x = 20; x <= 160; x += 1) { ink(base, x, 20); ink(base, x, 100); }
    for (let y = 20; y <= 100; y += 1) { ink(base, 20, y); ink(base, 160, y); }
    dashedHorizontal(base, 60, 20, 160);
    const resampled = upscaleNearest(base, 2);
    const result = analyzeRasterPixels(resampled);
    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.guides.filter((guide) => guide.axis === "x").length).toBeGreaterThanOrEqual(2);
    expect(result.guides.filter((guide) => guide.axis === "y").length).toBeGreaterThanOrEqual(2);
  });

  it("recovers compound dashed rules whose PDF antialiasing alternates dash lengths", () => {
    const pixels = paper(800, 420);
    // Each period contains a long dark run followed by two short dark runs.
    // The one-pixel gaps are easy to merge during rasterization, but the
    // resulting density is below the solid-rule cutoff.
    for (const y of [100, 200, 300]) for (let x = 100; x <= 700; x += 1) {
      const phase = (x - 100) % 22;
      if (phase < 15 || (phase >= 16 && phase < 18) || (phase >= 19 && phase < 21)) ink(pixels, x, y);
    }
    const result = analyzeRasterPixels(pixels);
    expect(result.suggestions).toHaveLength(3);
    expect(result.suggestions.every((suggestion) => suggestion.reasons.includes("Repeated horizontal writing rule"))).toBe(true);
  });

  it("keeps labeled ruled rows with a one-sided checkbox as writing rules", () => {
    const pixels = paper(520, 180);
    for (const y of [50, 110]) for (let x = 120; x <= 470; x += 1) ink(pixels, x, y);
    for (let x = 80; x <= 100; x += 1) { ink(pixels, x, 68); ink(pixels, x, 88); }
    for (let y = 68; y <= 88; y += 1) { ink(pixels, 80, y); ink(pixels, 100, y); }
    // A small printed mark sits inside the first writing band while the
    // checkbox remains outside its rule span.
    for (let y = 72; y <= 77; y += 1) for (let x = 130; x <= 142; x += 1) if ((x + y) % 3 === 0) ink(pixels, x, y);
    const result = analyzeRasterPixels(pixels);
    const rules = result.suggestions.filter((suggestion) => suggestion.reasons.includes("Repeated horizontal writing rule") || suggestion.reasons.includes("Horizontal writing rule"));
    expect(rules.length).toBeGreaterThanOrEqual(2);
    expect(rules.every((suggestion) => suggestion.field.rect.x > 120 * 820 / 520 - 2)).toBe(true);
  });

  it("does not turn ordinary text-like marks into writing fields", () => {
    const pixels = paper(420, 220);
    for (let row = 0; row < 7; row += 1) {
      const y = 24 + row * 27;
      for (let word = 0; word < 5; word += 1) {
        const x = 28 + word * 72;
        for (let column = 0; column < 26; column += 1) {
          if ((column + word) % 5 < 3) ink(pixels, x + column, y + ((column + row) % 3));
        }
      }
    }
    expect(analyzeRasterPixels(pixels).suggestions).toEqual([]);
  });

  it("keeps dense solid ruled pages horizontal and clears left numeric labels", () => {
    const pixels = paper(640, 900);
    for (let y = 100; y <= 800; y += 25) {
      for (let x = 80; x <= 600; x += 1) ink(pixels, x, y);
      // A compact printed row number sits before each writing lane.
      for (let digit = 0; digit < 3; digit += 1) for (let mark = 0; mark < 5; mark += 1) ink(pixels, 92 + digit * 5, y - 9 + mark);
    }
    const result = analyzeRasterPixels(pixels);
    expect(result.guides.filter((guide) => guide.axis === "x")).toHaveLength(0);
    expect(result.suggestions).toHaveLength(29);
    const ordered = result.suggestions.map(s => s.field.rect).sort((a,b) => a.y-b.y);
    expect(ordered.slice(1).every((r,i) => r.y >= ordered[i].y + ordered[i].height - .01)).toBe(true);
    expect(result.suggestions.every((suggestion) => suggestion.field.rect.x > 102 * 820 / 640)).toBe(true);
    expect(result.suggestions.every((suggestion) => suggestion.field.rect.width > 450)).toBe(true);
  });

  it("keeps two tall columns distinct below shallow shaded headers", () => {
    const pixels = paper(620, 820);
    const shade = (x1: number, x2: number, y1: number, y2: number) => {
      for (let y = y1; y <= y2; y += 1) for (let x = x1; x <= x2; x += 1) {
        const offset = (y * pixels.width + x) * 4;
        pixels.data[offset] = 150; pixels.data[offset + 1] = 195; pixels.data[offset + 2] = 210;
      }
    };
    shade(80, 300, 50, 100); shade(300, 540, 50, 100);
    for (let x = 80; x <= 540; x += 1) { ink(pixels, x, 100); ink(pixels, x, 700); }
    for (let y = 50; y <= 700; y += 1) { ink(pixels, 80, y); ink(pixels, 300, y); ink(pixels, 540, y); }
    const result = analyzeRasterPixels(pixels);
    const cells = result.suggestions.filter((suggestion) => suggestion.field.rect.height > 500).map((suggestion) => suggestion.field.rect);
    expect(cells).toHaveLength(2);
    expect(cells.map((cell) => Math.round(cell.width)).sort((left, right) => left - right)).toEqual([220, 240].map((value) => Math.round(value * 820 / 620)).sort((left, right) => left - right));
    expect(Math.abs(cells[0].x - cells[1].x)).toBeGreaterThan(200);
  });
});
