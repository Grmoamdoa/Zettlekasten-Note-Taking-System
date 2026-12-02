import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { analyzeRasterPixels, canonicalRectToSource, type RasterPixels, type SourceRect } from "../app/template-analysis";

/**
 * Small authored raster fixtures for layouts that are difficult to capture in
 * a stable external image. Each SVG is rendered through the same PNG path a
 * browser background image takes before it reaches the detector.
 */
async function fixture(width: number, height: number, body: string, background = "#fffdf8"): Promise<RasterPixels> {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${background}"/>${body}</svg>`);
  const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

const rect = (x: number, y: number, width: number, height: number): SourceRect => ({ x, y, width, height });
const sourceRects = (pixels: RasterPixels) => analyzeRasterPixels(pixels).suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels));
const sameRect = (left: SourceRect, right: SourceRect) => Math.abs(left.x - right.x) <= 1 && Math.abs(left.y - right.y) <= 1 && Math.abs(left.width - right.width) <= 1 && Math.abs(left.height - right.height) <= 1;

const roundedPlannerBody = `
  <g fill="none" stroke="#3c454a" stroke-width="2">
    <rect x="92" y="210" width="308" height="42" rx="21"/>
    <rect x="450" y="300" width="306" height="280" rx="24"/>
    <rect x="450" y="620" width="306" height="300" rx="24"/>
    <path stroke-dasharray="15 1 3 1 3 1" d="M195 160H380"/>
    <path stroke-dasharray="15 1 3 1 3 1" d="M543 160H733"/>
    ${[300, 335, 370].map((y) => `<path stroke-dasharray="15 1 3 1 3 1" d="M160 ${y}H380"/>`).join("")}
  </g>
  <g fill="#303840" font-family="Arial" font-size="16">
    <text x="118" y="237">TO DO</text>
    <text x="475" y="330">NOTES</text>
    <text x="475" y="650">REMINDER</text>
    <text x="120" y="152">MONTH</text>
  </g>`;

async function roundedPlannerFixture(scale: number): Promise<RasterPixels> {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${850 * scale}" height="${1100 * scale}" viewBox="0 0 850 1100"><rect width="100%" height="100%" fill="white"/>${roundedPlannerBody}</svg>`);
  const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

async function independentRoundedPanelsFixture(): Promise<RasterPixels> {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900"><rect width="100%" height="100%" fill="white"/><g fill="none" stroke="#5b6870" stroke-width="3"><rect x="80" y="180" width="300" height="250" rx="14"/><rect x="450" y="250" width="360" height="180" rx="36"/></g><g fill="#303840" font-family="Arial" font-size="18"><text x="105" y="210">LEFT PANEL</text><text x="485" y="280">RIGHT PANEL</text></g></svg>`);
  const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

function expectRects(actual: SourceRect[], expected: SourceRect[]) {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((wanted) => expect(actual.some((candidate) => sameRect(candidate, wanted))).toBe(true));
}

describe("template analysis variance fixtures", () => {
  it("maps low contrast colored cards and a full width writing area", async () => {
    const pixels = await fixture(1200, 900, `
      <g fill="none" stroke="#a9b2b0" stroke-width="4">
        <rect x="100" y="140" width="430" height="220" rx="8"/>
        <rect x="650" y="140" width="430" height="220" rx="8"/>
        <rect x="100" y="430" width="980" height="320" rx="8"/>
      </g>
      <g fill="#9a625e" font-family="Arial" font-size="20"><text x="125" y="180">Observation</text><text x="675" y="180">Follow-up</text></g>
    `, "#f1eee8");
    expectRects(sourceRects(pixels), [rect(100, 140, 430, 220), rect(650, 140, 430, 220), rect(100, 430, 980, 320)]);
  });

  it("keeps uneven mixed sections separate when a shared edge is reused", async () => {
    const pixels = await fixture(1400, 1000, `
      <g fill="none" stroke="#536c78" stroke-width="3">
        <path d="M120 120H1280 M120 320H1280 M120 560H1280 M120 860H1280"/>
        <path d="M120 120V860 M620 120V560 M900 120V320 M1280 120V860"/>
      </g>
      <g fill="#26343c" font-family="Arial" font-size="18"><text x="145" y="175">Title</text><text x="645" y="175">Status</text><text x="925" y="175">Owner</text><text x="145" y="380">Details</text><text x="145" y="620">Notes</text></g>
    `);
    expectRects(sourceRects(pixels), [
      rect(120, 120, 500, 200), rect(620, 120, 280, 200), rect(900, 120, 380, 200),
      rect(120, 320, 500, 240), rect(620, 320, 660, 240), rect(120, 560, 1160, 300),
    ]);
  });

  it("recognizes writing cells whose borders contain short scan gaps", async () => {
    const pixels = await fixture(1000, 800, `
      <g fill="none" stroke="#637d88" stroke-width="5" stroke-linecap="butt" stroke-dasharray="70 3">
        <rect x="100" y="100" width="350" height="220"/>
        <rect x="550" y="100" width="350" height="220"/>
        <rect x="100" y="420" width="800" height="260"/>
      </g>
    `);
    expectRects(sourceRects(pixels), [rect(100, 100, 350, 220), rect(550, 100, 350, 220), rect(100, 420, 800, 260)]);
  });

  it("recognizes deliberately dotted form borders as writing cells", async () => {
    const pixels = await fixture(1000, 800, `
      <g fill="none" stroke="#687f87" stroke-width="4" stroke-linecap="butt" stroke-dasharray="18 14">
        <rect x="100" y="100" width="350" height="220"/>
        <rect x="550" y="100" width="350" height="220"/>
        <rect x="100" y="420" width="800" height="260"/>
      </g>
    `);
    expectRects(sourceRects(pixels), [rect(100, 100, 350, 220), rect(550, 100, 350, 220), rect(100, 420, 800, 260)]);
  });

  it("maps rounded writing panels and compound dashed rows across raster scales", async () => {
    for (const scale of [1, 2]) {
      const pixels = await roundedPlannerFixture(scale);
      const suggestions = analyzeRasterPixels(pixels).suggestions;
      const actual = suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels)).map((candidate) => ({
        x: candidate.x / scale,
        y: candidate.y / scale,
        width: candidate.width / scale,
        height: candidate.height / scale,
      }));
      expect(actual).toHaveLength(7);
      expect(actual.filter((candidate) => candidate.width > 250 && candidate.height > 200)).toHaveLength(2);
      expect(actual.filter((candidate) => candidate.width > 200 && candidate.height < 60)).toHaveLength(3);
      expect(actual.some((candidate) => sameRect(candidate, rect(92, 210, 308, 42)))).toBe(false);
      expect(actual.some((candidate) => sameRect(candidate, rect(450, 300, 306, 280)))).toBe(true);
      expect(actual.some((candidate) => sameRect(candidate, rect(450, 620, 306, 300)))).toBe(true);
      expect(suggestions.filter((suggestion) => suggestion.id.startsWith("raster-cell-")).every((suggestion) => suggestion.field.padding.top > 20)).toBe(true);
    }
  });

  it("clears printed headings in independent side-by-side rounded panels", async () => {
    const pixels = await independentRoundedPanelsFixture();
    const suggestions = analyzeRasterPixels(pixels).suggestions;
    expect(suggestions).toHaveLength(2);
    const actual = suggestions.map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels));
    expect(actual.some((candidate) => sameRect(candidate, rect(80, 180, 300, 250)))).toBe(true);
    expect(actual.some((candidate) => sameRect(candidate, rect(450, 250, 360, 180)))).toBe(true);
    expect(suggestions.every((suggestion) => suggestion.field.padding.top > 20)).toBe(true);
  });

  it("maps a narrow index lane beside a wide writing lane without creating an index field", async () => {
    const pixels = await fixture(1100, 900, `
      <g fill="none" stroke="#7e858c" stroke-width="4">
        <path d="M100 120H1000 M100 300H1000 M100 480H1000 M100 660H1000 M100 820H1000"/>
        <path d="M100 120V820 M185 120V820 M1000 120V820"/>
      </g>
      <g fill="#303840" font-family="Arial" font-size="16"><text x="125" y="170">1</text><text x="125" y="350">2</text><text x="125" y="530">3</text><text x="125" y="710">4</text></g>
    `);
    expectRects(sourceRects(pixels), [
      rect(185, 120, 815, 180), rect(185, 300, 815, 180), rect(185, 480, 815, 180), rect(185, 660, 815, 160),
    ]);
  });
});
