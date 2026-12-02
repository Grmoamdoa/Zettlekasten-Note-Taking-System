import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createTemplateField } from "../app/template-layout-model";
import { formatUnifiedFieldSuggestions } from "../app/template-suggestion-layout";
import { analyzeRasterPixels, canonicalRectToSource, type FieldSuggestion, type RasterPixels } from "../app/template-analysis";

const futureFixtureDirectory = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "template-analysis", "future-random");

async function productionSuggestions(name: string) {
  const decoded = await sharp(join(futureFixtureDirectory, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = { width: decoded.info.width, height: decoded.info.height, data: new Uint8ClampedArray(decoded.data) } satisfies RasterPixels;
  const analysis = analyzeRasterPixels(pixels);
  return { pixels, suggestions: analysis.suggestions.filter((suggestion) => suggestion.selected) };
}

const suggestion = (input: {
  id: string;
  x?: number;
  y: number;
  width?: number;
  height?: number;
  origin?: FieldSuggestion["origin"];
  multiline?: boolean;
}): FieldSuggestion => {
  const field = createTemplateField({
    id: input.id,
    name: input.id,
    rect: { x: input.x ?? 100, y: input.y, width: input.width ?? 240, height: input.height ?? 40 },
    origin: input.origin ?? "raster",
    multiline: input.multiline ?? false,
    overflow: "shrink",
    confidence: .9,
  });
  return { id: input.id, field, confidence: .9, origin: input.origin ?? "raster", selected: true, reasons: ["test suggestion"] };
};

describe("unified template suggestion formatting", () => {
  it.each([.6, 1, 1.4])("distinguishes wide writing lanes from compact grids at scale %s", (scale) => {
    for (const columns of [3, 4, 7]) {
      const makeRows = (width: number) => Array.from({ length: columns }, (_, column) =>
        [100, 120, 140].map((y, index) => ({
          ...suggestion({ id: `${column}-${index}`, x: (20 + column * width) * scale, width: width * scale, y: y * scale, height: 20 * scale }),
          ...(width >= 60 ? { detectedBaseline: (y + 16) * scale } : { detectedRowPosition: y * scale }),
        }))).flat();
      const wide = formatUnifiedFieldSuggestions(makeRows(80));
      expect(wide).toHaveLength(columns);
      expect(wide.every((candidate) => candidate.field.fitLines?.lineCount === 3)).toBe(true);
      if (columns >= 4) {
        const compact = formatUnifiedFieldSuggestions(makeRows(24));
        expect(compact).toHaveLength(columns * 3);
        expect(compact.every((candidate) => !candidate.field.fitLines)).toBe(true);
      }
    }
  });

  it("groups measured writing rules across vertical page transforms without merging tall grid cells", () => {
    for (const scale of [1, 2.5]) {
      const rows = [100, 150, 200].map((y, index) => ({
        ...suggestion({ id: `rule-${index}`, y: y * scale, height: 40 * scale }),
        detectedBaseline: (y + 32) * scale,
        detectedRowPosition: (y + 32) * scale,
      }));
      const grouped = formatUnifiedFieldSuggestions(rows);
      expect(grouped).toHaveLength(1);
      expect(grouped[0].field.fitLines?.lineCount).toBe(3);
      expect(grouped[0].field.fitLines?.pitch).toBeCloseTo(50 * scale);
    }
    const cells = [100, 200, 300].map((y, index) => suggestion({ id: `cell-${index}`, y, height: 100, multiline: true }));
    expect(formatUnifiedFieldSuggestions(cells)).toHaveLength(3);
  });

  it("merges row-like lanes while preserving isolated, form, and multiline suggestions", () => {
    const result = formatUnifiedFieldSuggestions([
      suggestion({ id: "row-1", y: 100 }), suggestion({ id: "row-2", y: 150 }), suggestion({ id: "row-3", y: 200 }),
      suggestion({ id: "isolated", x: 420, y: 100 }),
      suggestion({ id: "form", y: 320, origin: "pdf-form" }),
      suggestion({ id: "panel", y: 400, height: 120, multiline: true }),
    ]);

    expect(result).toHaveLength(4);
    expect(result.filter((candidate) => candidate.reasons[0]?.startsWith("Merged "))).toHaveLength(1);
    expect(result.find((candidate) => candidate.id === "isolated")).toBeDefined();
    expect(result.find((candidate) => candidate.id === "form")).toBeDefined();
    expect(result.find((candidate) => candidate.id === "panel")).toBeDefined();
    expect(new Set(result.map((candidate) => candidate.id)).size).toBe(result.length);
  });

  it("keeps distant equal-height rows separate instead of making one long block", () => {
    const result = formatUnifiedFieldSuggestions(Array.from({ length: 6 }, (_, index) => suggestion({ id: `row-${index}`, y: 100 + index * 100 })));
    expect(result).toHaveLength(6);
    expect(result.every((candidate) => !candidate.reasons[0]?.startsWith("Merged "))).toBe(true);
  });

  it("formats independent columns as independent text blocks", () => {
    const result = formatUnifiedFieldSuggestions([
      ...[100, 150, 200].map((y, index) => suggestion({ id: `left-${index}`, x: 100, y })),
      ...[100, 150, 200].map((y, index) => suggestion({ id: `right-${index}`, x: 420, y })),
    ]);
    const blocks = result.filter((candidate) => candidate.reasons[0]?.startsWith("Merged "));
    expect(blocks).toHaveLength(2);
    expect(blocks.map((candidate) => candidate.field.rect.x)).toEqual([100, 420]);
  });

  it("does not merge rows across an intervening explicit field", () => {
    const result = formatUnifiedFieldSuggestions([
      suggestion({ id: "row-1", y: 100 }),
      suggestion({ id: "row-2", y: 160 }),
      suggestion({ id: "row-3", y: 220 }),
      suggestion({ id: "form", x: 80, width: 500, y: 145, height: 20, origin: "pdf-form" }),
    ]);
    expect(result).toHaveLength(4);
    expect(result.every((candidate) => !candidate.reasons[0]?.startsWith("Merged "))).toBe(true);
  });

  it("groups the selected square notes band while preserving the dense habit grid", async () => {
    const { pixels, suggestions } = await productionSuggestions("square-habit-tracker");
    const grouped = formatUnifiedFieldSuggestions(suggestions);
    const sourceRect = (candidate: FieldSuggestion) => canonicalRectToSource(candidate.field.rect, pixels);
    const fitBlocks = grouped.filter((candidate) => candidate.field.lineSpacingMode === "fit-lines");
    const notes = fitBlocks.filter((candidate) => {
      const rect = sourceRect(candidate);
      return rect.x < 100 && rect.y > 680 && rect.width > 800;
    });

    expect(notes).toHaveLength(1);
    expect(notes[0].field.fitLines?.lineCount).toBe(4);
    expect(notes[0].field.fitLines!.pitch * pixels.height / 1060).toBeCloseTo(42, 0);

    const habitCells = grouped.filter((candidate) => {
      const rect = sourceRect(candidate);
      return rect.x < 650 && rect.y >= 250 && rect.y < 670 && rect.width < 150;
    });
    expect(habitCells).toHaveLength(56);
    expect(habitCells.every((candidate) => candidate.field.lineSpacingMode !== "fit-lines")).toBe(true);
  });

  it("groups selected dark meeting decisions and owners independently by column", async () => {
    const { pixels, suggestions } = await productionSuggestions("dark-meeting-grid");
    const grouped = formatUnifiedFieldSuggestions(suggestions);
    const sourceRect = (candidate: FieldSuggestion) => canonicalRectToSource(candidate.field.rect, pixels);
    const decisionBlocks = grouped.filter((candidate) => {
      const rect = sourceRect(candidate);
      return candidate.field.lineSpacingMode === "fit-lines" && rect.y > 580;
    }).sort((left, right) => sourceRect(left).x - sourceRect(right).x);

    expect(decisionBlocks).toHaveLength(3);
    expect(decisionBlocks.map((candidate) => Math.round(sourceRect(candidate).x))).toEqual([70, 720, 1170]);
    expect(decisionBlocks.every((candidate) => candidate.field.fitLines?.lineCount === 4)).toBe(true);
    expect(decisionBlocks.every((candidate) => Math.abs((candidate.field.fitLines!.pitch * pixels.height / 1060) - 48) <= .5)).toBe(true);
    expect(decisionBlocks.every((candidate) => candidate.selected)).toBe(true);
  });

  it("splits an irregular boundary step before fitting a stable measured tail", () => {
    const rows = [100, 150, 220, 270, 318].map((y, index) => ({
      ...suggestion({ id: `uneven-${index}`, y }),
      detectedBaseline: y + 32,
      detectedRowPosition: y + 32,
    }));
    const grouped = formatUnifiedFieldSuggestions(rows);
    const blocks = grouped.filter((candidate) => candidate.reasons[0]?.startsWith("Merged "));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].field.fitLines?.lineCount).toBe(3);
    expect(blocks[0].field.fitLines?.pitch).toBeCloseTo(49, 0);
    expect(grouped.filter((candidate) => !candidate.reasons[0]?.startsWith("Merged "))).toHaveLength(2);
  });

  it("infers a missing interior baseline using its original row index", () => {
    const rows = [100, 150, 200, 250].map((y, index) => ({
      ...suggestion({ id: `missing-${index}`, y }),
      detectedRowPosition: y + 32,
      ...(index === 1 ? {} : { detectedBaseline: y + 32 }),
    }));
    const grouped = formatUnifiedFieldSuggestions(rows);
    const block = grouped.find((candidate) => candidate.reasons[0]?.startsWith("Merged "));

    expect(block?.field.fitLines?.lineCount).toBe(4);
    expect(block?.field.fitLines?.pitch).toBeCloseTo(50, 0);
  });

  it("preserves a short terminal row with its own differently spaced writing line", () => {
    const rows = [100, 150, 200].map((y, index) => ({
      ...suggestion({ id: `regular-${index}`, y }), detectedBaseline: y + 32,
    }));
    const terminal = { ...suggestion({ id: "separate-final-rule", y: 240, height: 24 }), detectedBaseline: 252 };
    const grouped = formatUnifiedFieldSuggestions([...rows, terminal]);
    expect(grouped.find((candidate) => candidate.id === terminal.id)?.detectedBaseline).toBe(252);
    expect(grouped.find((candidate) => candidate.field.fitLines)?.field.fitLines?.lineCount).toBe(3);
  });

  it("leaves a shaded panel as a boundary for nearby writing rows", () => {
    const panel = suggestion({ id: "shaded-panel", y: 150 });
    panel.reasons = ["Large near-uniform shaded region"];
    const grouped = formatUnifiedFieldSuggestions([
      suggestion({ id: "before-panel", y: 100 }),
      panel,
      suggestion({ id: "after-panel", y: 200 }),
    ]);

    expect(grouped).toHaveLength(3);
    expect(grouped.every((candidate) => !candidate.reasons[0]?.startsWith("Merged "))).toBe(true);
  });
});
