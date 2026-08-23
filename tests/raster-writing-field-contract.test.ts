import { describe, expect, it } from "vitest";
import { analyzeRasterPixels, canonicalRectToSource, type RasterPixels, type SourceRect } from "../app/template-analysis";

type Ink = readonly [number, number, number];
type Fixture = { name: string; pixels: RasterPixels; expected: SourceRect[] };

const PAPER: Ink = [255, 255, 255];
const INK: Ink = [24, 24, 24];

function raster(width: number, height: number): RasterPixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < data.length; index += 4) {
    data[index] = PAPER[0]; data[index + 1] = PAPER[1]; data[index + 2] = PAPER[2]; data[index + 3] = 255;
  }
  return { width, height, data };
}

function pixel(pixels: RasterPixels, x: number, y: number, color: Ink = INK) {
  if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return;
  const offset = (y * pixels.width + x) * 4;
  pixels.data[offset] = color[0]; pixels.data[offset + 1] = color[1]; pixels.data[offset + 2] = color[2]; pixels.data[offset + 3] = 255;
}

function horizontal(pixels: RasterPixels, x1: number, x2: number, y: number, color: Ink = INK, thickness = 1, gaps: number[] = []) {
  for (let line = y; line < y + thickness; line += 1) for (let x = x1; x <= x2; x += 1) if (!gaps.includes(x)) pixel(pixels, x, line, color);
}

function vertical(pixels: RasterPixels, x: number, y1: number, y2: number, color: Ink = INK, thickness = 1, gaps: number[] = []) {
  for (let column = x; column < x + thickness; column += 1) for (let y = y1; y <= y2; y += 1) if (!gaps.includes(y)) pixel(pixels, column, y, color);
}

function box(pixels: RasterPixels, x: number, y: number, width: number, height: number, options: { color?: Ink; thickness?: number; horizontalGaps?: number[]; verticalGaps?: number[] } = {}) {
  const color = options.color ?? INK; const thickness = options.thickness ?? 1;
  horizontal(pixels, x, x + width, y, color, thickness, options.horizontalGaps);
  horizontal(pixels, x, x + width, y + height, color, thickness, options.horizontalGaps);
  vertical(pixels, x, y, y + height, color, thickness, options.verticalGaps);
  vertical(pixels, x + width, y, y + height, color, thickness, options.verticalGaps);
}

// A deliberately tiny, text-like mark. Real templates often place a heading
// inside the first writable cell; it must not suppress the surrounding field.
function headingInk(pixels: RasterPixels, x: number, y: number) {
  [0, 5, 10, 15].forEach((offset) => vertical(pixels, x + offset, y, y + 5));
  horizontal(pixels, x, x + 15, y + 2);
}

const rect = (x: number, y: number, width: number, height: number): SourceRect => ({ x, y, width, height });
const edges = (value: SourceRect) => [value.x, value.y, value.x + value.width, value.y + value.height] as const;
const iou = (left: SourceRect, right: SourceRect) => {
  const overlapWidth = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const overlapHeight = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  const overlap = overlapWidth * overlapHeight;
  return overlap / Math.max(1, left.width * left.height + right.width * right.height - overlap);
};

/**
 * The import contract is intentionally source-pixel exact: analysis returns
 * canonical fields, so convert them back before checking every field edge.
 */
function expectExactRasterFields(fixture: Fixture) {
  const source = { width: fixture.pixels.width, height: fixture.pixels.height };
  const actual = analyzeRasterPixels(fixture.pixels, source).suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, source));
  const unmatched = new Set(actual.keys());
  const missing: SourceRect[] = [];

  for (const expected of fixture.expected) {
    const match = [...unmatched].find((index) => {
      const candidate = actual[index];
      return edges(expected).every((edge, edgeIndex) => Math.abs(edge - edges(candidate)[edgeIndex]) <= .5) && iou(expected, candidate) >= .995;
    });
    if (match === undefined) missing.push(expected); else unmatched.delete(match);
  }

  expect({
    missing,
    extras: [...unmatched].map((index) => actual[index]),
  }, fixture.name).toEqual({ missing: [], extras: [] });
}

function simpleUnderline(): Fixture {
  const pixels = raster(240, 160);
  horizontal(pixels, 30, 210, 90);
  return { name: "single underline", pixels, expected: [rect(30, 63, 180, 34)] };
}

function singleRectangle(): Fixture {
  const pixels = raster(260, 180);
  box(pixels, 35, 35, 190, 90);
  return { name: "single rectangle", pixels, expected: [rect(35, 35, 190, 90)] };
}

function repeatedRows(): Fixture {
  const pixels = raster(280, 220);
  vertical(pixels, 35, 35, 185); vertical(pixels, 245, 35, 185);
  [35, 85, 135, 185].forEach((y) => horizontal(pixels, 35, 245, y));
  return { name: "repeated rows", pixels, expected: [rect(35, 35, 210, 50), rect(35, 85, 210, 50), rect(35, 135, 210, 50)] };
}

function adjacentColumns(): Fixture {
  const pixels = raster(300, 180);
  box(pixels, 30, 40, 110, 90); box(pixels, 155, 40, 115, 90);
  return { name: "adjacent writing columns", pixels, expected: [rect(30, 40, 110, 90), rect(155, 40, 115, 90)] };
}

function pageEdgeGrid(): Fixture {
  const pixels = raster(320, 200);
  [0, 100, 199].forEach((y) => horizontal(pixels, 0, 319, y));
  [0, 160, 319].forEach((x) => vertical(pixels, x, 0, 199));
  return {
    name: "full-span page-edge grid",
    pixels,
    expected: [rect(0, 0, 160, 100), rect(160, 0, 159, 100), rect(0, 100, 160, 99), rect(160, 100, 159, 99)],
  };
}

function resilientInk(): Fixture {
  const pixels = raster(300, 200);
  // Dark teal is intentionally non-neutral. The grey fringe models a one-pixel
  // antialiased edge, while the two-pixel gaps model common PDF raster seams.
  const teal: Ink = [0, 78, 92];
  box(pixels, 40, 45, 210, 100, { color: teal, thickness: 2, horizontalGaps: [122, 123], verticalGaps: [92, 93] });
  horizontal(pixels, 40, 250, 44, [135, 150, 154]);
  vertical(pixels, 39, 45, 145, [135, 150, 154]);
  return { name: "colored, thick, antialiased, small-gap box", pixels, expected: [rect(40, 45, 210.5, 100.5)] };
}

function denseSixteenColumnGrid(): Fixture {
  const pixels = raster(1_000, 400);
  [100, 200, 300].forEach((y) => horizontal(pixels, 100, 900, y));
  Array.from({ length: 17 }, (_, index) => 100 + index * 50).forEach((x) => vertical(pixels, x, 100, 300));
  return {
    name: "legitimate sixteen-column writing grid",
    pixels,
    expected: [100, 200].flatMap((y) => Array.from({ length: 16 }, (_, index) => rect(100 + index * 50, y, 50, 100))),
  };
}

function topWritingRow(): Fixture {
  const pixels = raster(800, 600);
  horizontal(pixels, 50, 750, 30); horizontal(pixels, 50, 750, 130);
  [50, 225, 400, 575, 750].forEach((x) => vertical(pixels, x, 30, 130));
  return { name: "blank four-column writing row at page top", pixels, expected: [50, 225, 400, 575].map((x) => rect(x, 30, 175, 100)) };
}

function compactPlannerTopology(): Fixture {
  const pixels = raster(640, 1_000);
  const hourly = { x: 28, width: 248 };
  const todo = { x: 292, width: 320 }; // 16 px spacer is deliberately non-writing.
  const top = 80; const topRowHeight = 30;
  const lowerTop = 580; const lowerRowHeight = 24;

  // The reference planner has 16 top rows, each split into Hourly and To Do,
  // then 14 lower Daily rows. Its bottom 30/31 date label is diagonally split
  // within one shared row, so it does not create a fifteenth Daily field.
  // Labels, headers, and the central spacer never become fields.
  for (let day = 0; day < 16; day += 1) {
    const y = top + day * topRowHeight;
    box(pixels, hourly.x, y, hourly.width, topRowHeight);
    box(pixels, todo.x, y, todo.width, topRowHeight);
  }
  for (let day = 0; day < 14; day += 1) box(pixels, 28, lowerTop + day * lowerRowHeight, 584, lowerRowHeight);
  headingInk(pixels, hourly.x + 12, top + 11);
  headingInk(pixels, todo.x + 12, top + 11);
  headingInk(pixels, 40, lowerTop + 8);

  const expected = [
    ...Array.from({ length: 16 }, (_, day) => [
      rect(hourly.x, top + day * topRowHeight, hourly.width, topRowHeight),
      rect(todo.x, top + day * topRowHeight, todo.width, topRowHeight),
    ]).flat(),
    ...Array.from({ length: 14 }, (_, day) => rect(28, lowerTop + day * lowerRowHeight, 584, lowerRowHeight)),
  ];
  return { name: "compact 31-day planner topology (46 writing fields)", pixels, expected };
}

/**
 * Source-pixel oracle measured from the supplied 1920 × 2160 planner. This
 * reconstruction keeps its exact mixed topology and line centers while making
 * the fixture portable; the original attachment is also checked manually with
 * the same manifest during acceptance.
 */
function suppliedPlannerTopology(): Fixture {
  const pixels = raster(1_920, 2_160);
  const rule: Ink = [61, 94, 125];
  const hourlyBoundaries = [72, 142, 212, 281, 351, 420, 490, 559, 629, 699, 768, 838, 907, 977, 1_047, 1_116, 1_185.5];
  const dailyBoundaries = [1_185.5, 1_255, 1_324, 1_394, 1_463, 1_533, 1_602, 1_671, 1_741, 1_810, 1_878, 1_949, 2_017, 2_088, 2_158.5];
  const allHorizontal = [0.5, ...hourlyBoundaries, ...dailyBoundaries.slice(1)];
  const centeredHorizontal = (center: number) => {
    const thickness = center % 1 ? 2 : 3;
    horizontal(pixels, 0, pixels.width - 1, Math.max(0, Math.round(center - (thickness - 1) / 2)), rule, thickness);
  };
  const centeredVertical = (center: number, y1: number, y2: number) => {
    const thickness = center % 1 ? 2 : 3;
    vertical(pixels, Math.max(0, Math.round(center - (thickness - 1) / 2)), Math.round(y1), Math.round(y2), rule, thickness);
  };
  allHorizontal.forEach(centeredHorizontal);
  centeredVertical(.5, 0, pixels.height - 1);
  centeredVertical(70, 72, 1_185.5);
  centeredVertical(142, 0, pixels.height - 1);
  centeredVertical(1_307, 72, 1_185.5);
  centeredVertical(1_394, 72, 1_185.5);
  centeredVertical(1_918.5, 0, pixels.height - 1);
  [302, 462, 622, 782, 942, 1_102, 1_262, 1_422, 1_582, 1_742].forEach((x) => centeredVertical(x, 0, 72));

  // Text-like marks exercise month/date labels and the three headings without
  // introducing structural-length runs. The final diagonal remains a label.
  [22, 182, 342, 502, 662, 822, 982, 1_142, 1_302, 1_462, 1_622, 1_782].forEach((x) => headingInk(pixels, x, 30));
  hourlyBoundaries.slice(0, -1).forEach((y) => headingInk(pixels, 16, Math.round(y + 22)));
  headingInk(pixels, 614, 82); headingInk(pixels, 1_615, 82); headingInk(pixels, 891, 1_198);
  for (let offset = 0; offset <= 140; offset += 1) pixel(pixels, offset, Math.min(2_159, 2_158 - Math.round(offset / 2)), rule);

  const bounded = (x1: number, y1: number, x2: number, y2: number) => rect(x1, y1, x2 - x1, y2 - y1);
  const expected = [
    ...hourlyBoundaries.slice(0, -1).flatMap((top, index) => [
      bounded(142, top, 1_307, hourlyBoundaries[index + 1]),
      bounded(1_394, top, 1_918.5, hourlyBoundaries[index + 1]),
    ]),
    ...dailyBoundaries.slice(0, -1).map((top, index) => bounded(142, top, 1_918.5, dailyBoundaries[index + 1])),
  ];
  return { name: "supplied 1920 × 2160 complex planner topology", pixels, expected };
}

describe("raster writing-field visual contract", () => {
  it.each([simpleUnderline(), singleRectangle(), repeatedRows(), adjacentColumns(), pageEdgeGrid(), resilientInk(), denseSixteenColumnGrid(), topWritingRow()])("matches $name pixel-for-pixel", (fixture) => {
    expectExactRasterFields(fixture);
  });

  it("matches all 46 writable cells in the compact planner topology", () => {
    const fixture = compactPlannerTopology();
    expect(fixture.expected).toHaveLength(46);
    expectExactRasterFields(fixture);
  });

  it("matches the supplied complex planner's measured source-pixel manifest", () => {
    const fixture = suppliedPlannerTopology();
    expect(fixture.expected).toHaveLength(46);
    expectExactRasterFields(fixture);
  });
});
