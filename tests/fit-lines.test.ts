import { describe, expect, it } from "vitest";
import { fitLinesRenderMetrics } from "../app/fit-lines";
import { bestFitLinePitch, formatFieldSuggestions, type FieldSuggestion } from "../app/template-analysis";
import { createTemplateField } from "../app/template-layout-model";

const suggestion = (index: number, baseline: number): FieldSuggestion => {
  const field = createTemplateField({
    id: `row-${index}`,
    name: `Row ${index}`,
    rect: { x: 80, y: baseline - 24, width: 500, height: 24 },
    multiline: false,
    origin: "raster",
    fontSize: 17,
    lineHeight: 1.6,
    padding: { top: 4, right: 10, bottom: 4, left: 10 },
  });
  return { id: field.id, field, confidence: .9, origin: "raster", selected: true, reasons: ["Measured row"], detectedBaseline: baseline, detectedRowPosition: baseline };
};

describe("Fit Lines", () => {
  it("fits one pitch across a long rounded run instead of accumulating neighbor noise", () => {
    const positions = Array.from({ length: 26 }, (_, index) => 120 + index * 29.48 + (index % 3 === 0 ? -.42 : index % 3 === 1 ? .18 : .31));
    expect(bestFitLinePitch(positions)).toBeCloseTo(29.48, 1);

    const grouped = formatFieldSuggestions(positions.map((position, index) => suggestion(index, position)), "text-blocks");
    expect(grouped).toHaveLength(1);
    const fittedPitch = grouped[0].field.fitLines!.pitch;
    expect(Math.abs((positions[0] + fittedPitch * 25) - positions.at(-1)!)).toBeLessThan(1);
    expect(grouped[0].field).toMatchObject({
      lineSpacingMode: "fit-lines",
      fitLines: { firstBaseline: expect.any(Number), pitch: expect.closeTo(29.48, 1), lineCount: 26 },
    });
  });

  it("keeps measured pitch in page coordinates while preserving the glyph size across aspect scales", () => {
    const fitLines = { firstBaseline: 26, pitch: 29.48, lineCount: 26 };
    const narrow = fitLinesRenderMetrics({ fitLines, fontFamily: "Inter", fontSize: 10, pageScaleY: .8 });
    const wide = fitLinesRenderMetrics({ fitLines, fontFamily: "Inter", fontSize: 17, pageScaleY: 1.35 });
    expect(narrow.lineHeightPx).toBeCloseTo(23.584, 3);
    expect(wide.lineHeightPx).toBeCloseTo(39.798, 3);
    expect(wide.lineHeightPx / 1.35).toBeCloseTo(fitLines.pitch, 5);
    expect(wide.requiredHeight).toBeGreaterThan(narrow.requiredHeight);
    expect(wide.baselineOffset).toBe(fitLines.firstBaseline);
    const finalBaseline = fitLines.firstBaseline + fitLines.pitch * (fitLines.lineCount! - 1);
    for (const [metrics, scale, fontSize] of [[narrow, .8, 10], [wide, 1.35, 17]] as const) {
      expect(metrics.requiredHeight * scale).toBeGreaterThanOrEqual(finalBaseline * scale + Math.max(fontSize * .45, 4) + 5 * scale - .01);
    }
  });

  it("leaves unruled blank panels on ordinary leading", () => {
    const blankPanelSuggestions = Array.from({ length: 4 }, (_, index) => {
      const candidate = suggestion(index, 120 + index * 42);
      delete candidate.detectedBaseline;
      delete candidate.detectedRowPosition;
      candidate.reasons = ["Large near-uniform shaded region"];
      return candidate;
    });
    const formatted = formatFieldSuggestions(blankPanelSuggestions, "text-blocks");
    expect(formatted).toHaveLength(4);
    expect(formatted.every((candidate) => candidate.field.lineSpacingMode !== "fit-lines")).toBe(true);
  });

  it("uses a physical translation when a larger font would otherwise move the first baseline", () => {
    const metrics = fitLinesRenderMetrics({ fitLines: { firstBaseline: 8, pitch: 24, lineCount: 4 }, fontFamily: "Inter", fontSize: 40, pageScaleY: 1 });
    expect(metrics.paddingTop).toBe(0);
    expect(metrics.translateY).toBeLessThan(0);
    expect(metrics.requiredHeight).toBeGreaterThan(8 + 24 * 3);
  });
});
