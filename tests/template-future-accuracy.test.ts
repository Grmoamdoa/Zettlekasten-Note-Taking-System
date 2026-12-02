import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { fitLinesRenderMetrics } from "../app/fit-lines";
import {
  analyzeRasterPixels,
  canonicalRectToSource,
  normalizeAnalysisResult,
  type FieldSuggestion,
  type RasterPixels,
  type SourceRect,
} from "../app/template-analysis";
import { formatUnifiedFieldSuggestions } from "../app/template-suggestion-layout";
import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH } from "../app/template-layout-model";

/**
 * This suite is deliberately separate from the detector implementation. These
 * regions are the authored SVG geometry in the fixture generator, not regions
 * reconstructed from detector output or a saved report.
 */
type CorpusOracle = {
  headers: SourceRect[];
  boundaryWriting: SourceRect[];
  fitPitches: number[];
  minimumFitBlocks: number;
  forbiddenFitZones?: SourceRect[];
};

const fixtureDirectory = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis", "future-random");
const manifest = JSON.parse(await readFile(join(fixtureDirectory, "manifest.json"), "utf8")) as Array<{
  name: string;
  width: number;
  height: number;
}>;

const rect = (x: number, y: number, width: number, height: number): SourceRect => ({ x, y, width, height });

const landscapeDayColumns = Array.from({ length: 8 }, (_, index) => 20 + index * (1010 / 7));
const habitColumns = [70, 210, ...Array.from({ length: 7 }, (_, index) => 210 + (index + 1) * (440 / 7))];
const oracles: Record<string, CorpusOracle> = {
  "portrait-journal": {
    headers: [],
    // The rounded reflection panel must leave both its first and trailing
    // writable spaces reachable after the heading band is reserved.
    boundaryWriting: [rect(70, 958, 700, 48), rect(70, 1098, 700, 30)],
    fitPitches: [46],
    minimumFitBlocks: 2,
  },
  "landscape-week-board": {
    headers: [rect(20, 140, 1010, 100), rect(1080, 140, 280, 50)],
    // The two outermost cells on the final day-grid row are the corner cases
    // lost when a border is only a partial run at the page edge.
    boundaryWriting: [
      rect(landscapeDayColumns[0], 240 + 7 * 73, landscapeDayColumns[1] - landscapeDayColumns[0], 79),
      rect(landscapeDayColumns[6], 240 + 7 * 73, landscapeDayColumns[7] - landscapeDayColumns[6], 79),
    ],
    // The narrow day grid must remain individual cells. The two ruled task
    // panels to its right may still form measured text blocks at ~55 px.
    fitPitches: [55],
    minimumFitBlocks: 1,
    forbiddenFitZones: [rect(20, 240, 1010, 590)],
  },
  "square-habit-tracker": {
    headers: habitColumns.slice(0, -1).map((left, index) => rect(left, 185, habitColumns[index + 1] - left, 75)),
    // Include the bottom-left habit cell and the final freeform notes band.
    boundaryWriting: [rect(70, 602, 140, 58), rect(70, 844, 860, 56)],
    // Review/freeform strips may form measured blocks at 48 or 42 px. The
    // dense seven-column body remains individual writing cells.
    fitPitches: [48, 42],
    minimumFitBlocks: 1,
    forbiddenFitZones: [rect(70, 260, 580, 400)],
  },
  "legal-project-intake": {
    headers: [],
    // The left signature rule must preserve its authored start at x=58.
    boundaryWriting: [rect(58, 934, 292, 24)],
    fitPitches: [56, 46],
    minimumFitBlocks: 2,
  },
  "dark-meeting-grid": {
    headers: [rect(70, 145, 700, 75), rect(830, 145, 700, 75)],
    // The rightmost, bottom decision cell is the asymmetric table corner.
    boundaryWriting: [rect(1170, 776, 360, 54)],
    fitPitches: [48, 54],
    minimumFitBlocks: 4,
  },
};

const area = (value: SourceRect) => Math.max(1, value.width * value.height);
const intersection = (left: SourceRect, right: SourceRect) => {
  const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  return width * height;
};
const overlapOfSmaller = (left: SourceRect, right: SourceRect) => intersection(left, right) / Math.min(area(left), area(right));
const coverageOfTarget = (candidate: SourceRect, target: SourceRect) => intersection(candidate, target) / area(target);
const sourceRectOf = (suggestion: FieldSuggestion, source: { width: number; height: number }) => canonicalRectToSource(suggestion.field.rect, source);

const parseHex = (value: string | undefined) => {
  const match = value?.trim().match(/^#([0-9a-f]{6})$/i);
  if (!match) return undefined;
  return [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16));
};

const relativeLuminance = (rgb: number[]) => rgb
  .map((channel) => channel / 255)
  .map((channel) => channel <= .03928 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
const contrastRatio = (foreground: number[], background: number[]) => {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + .05) / (Math.min(foregroundLuminance, backgroundLuminance) + .05);
};

const median = (values: number[]) => {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] ?? 255;
};

/** Samples the authored raster under a field while avoiding its border rules. */
const sampleBackground = (pixels: RasterPixels, sourceRect: SourceRect) => {
  const left = Math.max(0, Math.floor(sourceRect.x + sourceRect.width * .2));
  const right = Math.min(pixels.width - 1, Math.ceil(sourceRect.x + sourceRect.width * .8));
  const top = Math.max(0, Math.floor(sourceRect.y + sourceRect.height * .2));
  const bottom = Math.min(pixels.height - 1, Math.ceil(sourceRect.y + sourceRect.height * .8));
  const channels = [0, 1, 2].map((channel) => {
    const values: number[] = [];
    for (let y = top; y <= bottom; y += Math.max(1, Math.floor((bottom - top + 1) / 5))) {
      for (let x = left; x <= right; x += Math.max(1, Math.floor((right - left + 1) / 5))) values.push(pixels.data[(y * pixels.width + x) * 4 + channel] ?? 255);
    }
    return median(values);
  });
  return channels;
};

async function loadRaster(name: string): Promise<RasterPixels> {
  const decoded = await sharp(join(fixtureDirectory, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
}

const fitSourcePitch = (suggestion: FieldSuggestion, source: { width: number; height: number }) => suggestion.field.fitLines!.pitch * source.height / CANONICAL_PAGE_HEIGHT;

describe("future template corpus accuracy", () => {
  it("keeps the authored oracle independent of detector output", () => {
    expect(Object.keys(oracles).sort()).toEqual(manifest.map(({ name }) => name).sort());
    expect(Object.values(oracles).every(({ boundaryWriting }) => boundaryWriting.length > 0)).toBe(true);
    const nonFinite = Object.values(oracles).flatMap((oracle) => [...oracle.headers, ...oracle.boundaryWriting, ...(oracle.forbiddenFitZones ?? [])]
      .flatMap((region) => Object.values(region).filter((value) => !Number.isFinite(value))));
    expect(nonFinite).toEqual([]);
  });

  it.each([
    { name: "portrait-journal", lanes: [[70, 770]], top: 1006, bottom: 1098, pitch: 46, lines: 3 },
    { name: "square-habit-tracker", lanes: [[90, 910]], top: 760, bottom: 844, pitch: 42, lines: 4 },
    { name: "dark-meeting-grid", lanes: [[96, 720], [720, 1170], [1170, 1504]], top: 680, bottom: 776, pitch: 48, lines: 4 },
  ].flatMap((entry) => [.65, 1, 1.35].map((scale) => ({ ...entry, scale }))))("$name combines bottom writing lanes at image scale $scale", async ({ name, lanes, top, bottom, pitch, lines, scale }) => {
    const source = manifest.find((entry) => entry.name === name)!;
    const decoded = await sharp(join(fixtureDirectory, `${name}.png`))
      .resize(Math.round(source.width * scale), Math.round(source.height * scale))
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
    const raw = analyzeRasterPixels(pixels);
    const normalized = normalizeAnalysisResult({ ...raw, cacheKey: "bottom-lanes", sourcePage: 1, warnings: [] });
    const selected = formatUnifiedFieldSuggestions(normalized.suggestions).filter((suggestion) => suggestion.selected && (suggestion.field.fitLines?.lineCount ?? 0) >= 3);
    for (const [left, right] of lanes) {
      expect(selected.some((suggestion) => {
        const box = sourceRectOf(suggestion, source);
        return box.x <= left + 5 && box.x + box.width >= right - 5
          && box.y < top && box.y + box.height > bottom
          && box.width < right - left + 60
          && suggestion.field.fitLines?.lineCount === lines
          && Math.abs(fitSourcePitch(suggestion, source) - pitch) < .5;
      }), `${name}: writing lane ${left}–${right}`).toBe(true);
    }
  });

  for (const entry of manifest) {
    it(`${entry.name} retains boundary coverage and non-overlap after image-pipeline resampling`, async () => {
      const decoded = await sharp(join(fixtureDirectory, `${entry.name}.png`))
        .resize({ width: Math.round(entry.width * 1400 / Math.max(entry.width, entry.height)), height: Math.round(entry.height * 1400 / Math.max(entry.width, entry.height)) })
        .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) };
      const analysis = analyzeRasterPixels(pixels);
      const normalized = normalizeAnalysisResult({ ...analysis, cacheKey: entry.name, sourcePage: 1, warnings: [] });
      const fields = formatUnifiedFieldSuggestions(normalized.suggestions);
      const selected = fields.filter((field) => field.selected).map((field) => sourceRectOf(field, entry));
      expect(selected.length).toBeGreaterThan(0);
      const overlaps = selected.flatMap((left, index) => selected.slice(index + 1).filter((right) => overlapOfSmaller(left, right) > .35));
      expect(overlaps).toEqual([]);
      for (const target of oracles[entry.name].boundaryWriting) {
        const coverage = Math.max(0, ...selected.map((field) => coverageOfTarget(field, target)));
        expect(coverage).toBeGreaterThan(.9);
      }
    });

    it(`${entry.name} has non-overlapping accepted geometry and no accepted header cell`, async () => {
      const pixels = await loadRaster(entry.name);
      expect({ width: pixels.width, height: pixels.height }).toEqual({ width: entry.width, height: entry.height });
      const source = { width: pixels.width, height: pixels.height };
      const unified = formatUnifiedFieldSuggestions(analyzeRasterPixels(pixels, source).suggestions);
      const selected = unified.filter((suggestion) => suggestion.selected);
      const selectedRects = selected.map((suggestion) => ({ suggestion, rect: sourceRectOf(suggestion, source) }));

      const overlaps = selectedRects.flatMap((left, leftIndex) => selectedRects.slice(leftIndex + 1).flatMap((right) => overlapOfSmaller(left.rect, right.rect) > .35 ? [{ left: left.suggestion.id, right: right.suggestion.id, overlap: Number(overlapOfSmaller(left.rect, right.rect).toFixed(3)) }] : []));
      expect(overlaps, `${entry.name} has substantial overlap among accepted fields`).toEqual([]);

      const headerLeaks = selectedRects.flatMap(({ suggestion, rect: candidate }) => oracles[entry.name].headers.flatMap((header) => {
        const fieldCoverage = intersection(candidate, header) / area(candidate);
        return fieldCoverage > .95 ? [{ field: suggestion.id, fieldCoverage: Number(fieldCoverage.toFixed(3)), header }] : [];
      }));
      expect(headerLeaks, `${entry.name} accepts a fully printed header cell`).toEqual([]);
    });

    it(`${entry.name} recovers authored boundary writing spaces`, async () => {
      const pixels = await loadRaster(entry.name);
      const source = { width: pixels.width, height: pixels.height };
      const unified = formatUnifiedFieldSuggestions(analyzeRasterPixels(pixels, source).suggestions);
      const candidates = unified.filter((suggestion) => suggestion.selected).map((suggestion) => sourceRectOf(suggestion, source));
      const recoveries = oracles[entry.name].boundaryWriting.map((target) => Math.max(0, ...candidates.map((candidate) => coverageOfTarget(candidate, target))));
      // A boundary target may be represented by one larger writing panel, but
      // its authored area must still be almost entirely reachable.
      expect(recoveries.filter((coverage) => coverage < .92), `${entry.name} boundary coverage`).toEqual([]);
    });

    it(`${entry.name} keeps accepted text readable against its writing background`, async () => {
      const pixels = await loadRaster(entry.name);
      const source = { width: pixels.width, height: pixels.height };
      const unified = formatUnifiedFieldSuggestions(analyzeRasterPixels(pixels, source).suggestions);
      const checks = unified.filter((suggestion) => suggestion.selected).map((suggestion) => {
        const foreground = parseHex(suggestion.field.color);
        if (!foreground) return { id: suggestion.id, ratio: 0, color: suggestion.field.color };
        const ratio = contrastRatio(foreground, sampleBackground(pixels, sourceRectOf(suggestion, source)));
        return { id: suggestion.id, ratio: Number(ratio.toFixed(3)), color: suggestion.field.color };
      });
      expect(checks.length, `${entry.name} has accepted fields to inspect`).toBeGreaterThan(0);
      expect(checks.filter(({ ratio }) => ratio < 4.5), `${entry.name} accepted field contrast`).toEqual([]);
    });

    it(`${entry.name} preserves measured Fit Lines geometry`, async () => {
      const oracle = oracles[entry.name];
      const pixels = await loadRaster(entry.name);
      const source = { width: pixels.width, height: pixels.height };
      const unified = formatUnifiedFieldSuggestions(analyzeRasterPixels(pixels, source).suggestions);
      const fitLines = unified.filter((suggestion) => suggestion.field.lineSpacingMode === "fit-lines" && suggestion.field.fitLines);
      expect(fitLines.length, `${entry.name} Fit Lines block count`).toBeGreaterThanOrEqual(oracle.minimumFitBlocks);
      for (const suggestion of fitLines) {
        const metadata = suggestion.field.fitLines!;
        expect(metadata.lineCount).toBeGreaterThanOrEqual(3);
        const sourcePitch = fitSourcePitch(suggestion, source);
        const nearestExpectedPitch = Math.min(...oracle.fitPitches.map((pitch) => Math.abs(pitch - sourcePitch)));
        expect(nearestExpectedPitch, `${entry.name} measured source pitch ${sourcePitch}`).toBeLessThanOrEqual(3);
        const fieldRect = sourceRectOf(suggestion, source);
        const denseGridLeak = (oracle.forbiddenFitZones ?? []).some((zone) => intersection(fieldRect, zone) / area(fieldRect) > .4);
        expect(denseGridLeak, `${entry.name} grouped a dense grid cell run`).toBe(false);

        const pageScaleY = (CANONICAL_PAGE_WIDTH * source.height / source.width) / CANONICAL_PAGE_HEIGHT;
        const metrics = fitLinesRenderMetrics({
          fitLines: metadata,
          fontFamily: suggestion.field.fontFamily ?? "Inter",
          fontSize: suggestion.field.fontSize ?? 17,
          pageScaleY,
        });
        // Convert the CSS line box back to source pixels. This checks the
        // aspect-ratio transform independently of the stored canonical pitch.
        expect(metrics.lineHeightPx * source.width / CANONICAL_PAGE_WIDTH).toBeCloseTo(sourcePitch, 2);
        const finalBaseline = metadata.firstBaseline + metadata.pitch * ((metadata.lineCount ?? 1) - 1);
        expect(metrics.requiredHeight).toBeGreaterThanOrEqual(finalBaseline + Math.max((suggestion.field.fontSize ?? 17) * .45 / pageScaleY, 4 / pageScaleY) + 4 - .01);
      }
    });
  }
});
