import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  analyzeRasterPixels,
  canonicalRectToSource,
  normalizeAnalysisResult,
  type RasterPixels,
  type SourceRect,
} from "../app/template-analysis";
import { formatUnifiedFieldSuggestions } from "../app/template-suggestion-layout";

const fixtureDirectory = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis", "future-random");

const area = (rect: SourceRect) => Math.max(1, rect.width * rect.height);
const intersection = (left: SourceRect, right: SourceRect) => {
  const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  return width * height;
};
const targetCoverage = (candidate: SourceRect, target: SourceRect) => intersection(candidate, target) / area(target);

const formattedSuggestions = (pixels: RasterPixels) => {
  const analysis = analyzeRasterPixels(pixels);
  const normalized = normalizeAnalysisResult({ ...analysis, cacheKey: "paired-rule-test", sourcePage: 1, warnings: [] });
  return formatUnifiedFieldSuggestions(normalized.suggestions);
};

const acceptedSourceRects = (pixels: RasterPixels) => formattedSuggestions(pixels)
    .filter((suggestion) => suggestion.selected)
    .map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels));

async function loadScaledFixture(name: string, scale: number) {
  const image = sharp(join(fixtureDirectory, `${name}.png`));
  const metadata = await image.metadata();
  const width = Math.max(1, Math.round((metadata.width ?? 1) * scale));
  const height = Math.max(1, Math.round((metadata.height ?? 1) * scale));
  const decoded = await image.resize(width, height).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    pixels: { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels,
    scaleX: decoded.info.width / (metadata.width ?? 1),
    scaleY: decoded.info.height / (metadata.height ?? 1),
  };
}

const futureTargets: Array<{ name: string; targets: SourceRect[] }> = [
  {
    name: "portrait-journal",
    targets: [
      { x: 128, y: 141, width: 222, height: 34 },
      { x: 505, y: 141, width: 265, height: 34 },
    ],
  },
  {
    name: "legal-project-intake",
    targets: [
      { x: 58, y: 931, width: 292, height: 34 },
      { x: 448, y: 931, width: 309, height: 34 },
    ],
  },
];

describe("paired horizontal raster rules", () => {
  it.each(futureTargets)("auto-selects both writable spans in $name across raster scales", async ({ name, targets }) => {
    for (const scale of [.65, 1, 1.35]) {
      const { pixels, scaleX, scaleY } = await loadScaledFixture(name, scale);
      const accepted = acceptedSourceRects(pixels);
      const scaledTargets = targets.map((target) => ({
        x: target.x * scaleX,
        y: target.y * scaleY,
        width: target.width * scaleX,
        height: target.height * scaleY,
      }));
      scaledTargets.forEach((target) => {
        expect(Math.max(0, ...accepted.map((candidate) => targetCoverage(candidate, target)))).toBeGreaterThan(.9);
      });
    }
  });

  it.each([
    {
      width: 960,
      height: 720,
      rowY: 176,
      left: { x: 96, end: 384 },
      right: { x: 570, end: 890 },
      labels: ["DATE", "LOCATION"],
    },
    {
      width: 1180,
      height: 900,
      rowY: 438,
      left: { x: 82, end: 472 },
      right: { x: 706, end: 1098 },
      labels: ["APPROVED BY", "SIGNED ON"],
    },
    {
      width: 760,
      height: 1040,
      rowY: 814,
      left: { x: 64, end: 294 },
      right: { x: 438, end: 704 },
      labels: ["REVIEWER", "REFERENCE"],
    },
  ])("accepts paired rules at varied positions and label lengths", async ({ width, height, rowY, left, right, labels }) => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#fffdf8"/>
      <g fill="#25313b" font-family="Arial, sans-serif" font-size="14">
        <text x="${left.x}" y="${rowY - 13}">${labels[0]}</text>
        <text x="${right.x}" y="${rowY - 13}">${labels[1]}</text>
      </g>
      <g fill="none" stroke="#557187" stroke-width="2">
        <path d="M ${left.x} ${rowY} H ${left.end}"/>
        <path d="M ${right.x} ${rowY} H ${right.end}"/>
      </g>
    </svg>`);
    const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
    const accepted = acceptedSourceRects(pixels);
    expect(accepted).toHaveLength(2);
    expect(accepted.every((candidate) => candidate.y < rowY && candidate.y + candidate.height > rowY - 2)).toBe(true);
    expect(accepted.every((candidate) => candidate.width > width * .15)).toBe(true);
  });

  it("auto-selects one clearly labeled rule while leaving an unpaired decorative rule review-only", async () => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="980" height="1200" viewBox="0 0 980 1200">
      <rect width="100%" height="100%" fill="#fffdf8"/>
      <text x="86" y="32" fill="#25313b" font-family="Arial, sans-serif" font-size="14">DATE</text>
      <path d="M 228 52 H 870" fill="none" stroke="#557187" stroke-width="2"/>
      <path d="M 120 612 H 858" fill="none" stroke="#b8bec2" stroke-width="2"/>
    </svg>`);
    const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
    const formatted = formattedSuggestions(pixels);
    const accepted = formatted.filter((suggestion) => suggestion.selected).map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels));
    const reviewOnly = formatted.filter((suggestion) => !suggestion.selected).map((suggestion) => canonicalRectToSource(suggestion.field.rect, pixels));
    expect(accepted).toHaveLength(1);
    expect(accepted[0].x).toBeGreaterThan(210);
    expect(accepted[0].width).toBeGreaterThan(600);
    expect(reviewOnly).toHaveLength(1);
    expect(reviewOnly[0].y).toBeGreaterThan(580);
  });

  it("does not accept a page separator or a short underline as a writing field", async () => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700">
      <rect width="100%" height="100%" fill="#fffdf8"/>
      <path d="M 0 1 H 900" fill="none" stroke="#557187" stroke-width="2"/>
      <path d="M 310 420 H 360" fill="none" stroke="#557187" stroke-width="2"/>
    </svg>`);
    const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
    const formatted = formattedSuggestions(pixels);
    expect(formatted.filter((suggestion) => suggestion.selected)).toEqual([]);
    expect(formatted).toEqual([]);
  });

  it("keeps a top heading underline review-only even when printed text is nearby", async () => {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700">
      <rect width="100%" height="100%" fill="#fffdf8"/>
      <text x="120" y="32" fill="#25313b" font-family="Arial, sans-serif" font-size="14">SECTION</text>
      <path d="M 120 52 H 820" fill="none" stroke="#557187" stroke-width="2"/>
    </svg>`);
    const decoded = await sharp(svg).png().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
    const formatted = formattedSuggestions(pixels);
    expect(formatted).toHaveLength(1);
    expect(formatted[0].selected).toBe(false);
  });
});
