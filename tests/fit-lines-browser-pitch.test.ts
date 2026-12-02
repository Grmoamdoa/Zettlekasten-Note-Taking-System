import { afterEach, describe, expect, it, vi } from "vitest";
import * as baseline from "../app/baseline-metrics";
import { fitLinesRenderMetrics } from "../app/fit-lines";

afterEach(() => vi.restoreAllMocks());

describe("Fit Lines browser advance compensation", () => {
  it.each([.45, .8, 1, 1.35, 2.1])("keeps first and last baselines on the grid at page scale %s", (pageScaleY) => {
    for (const pitch of [23.37, 29.48, 40.066, 52.25]) {
      for (const quantize of [Math.floor, (value: number) => Math.floor(value * 64) / 64, (value: number) => value]) {
        const wantedAdvance = pitch * pageScaleY;
        const usedAdvance = quantize(wantedAdvance);
        const measuredBaseline = 17.25;
        vi.spyOn(baseline, "measuredLineMetrics").mockReturnValue({ advance: usedAdvance, baseline: measuredBaseline });
        const fitLines = { firstBaseline: 26, pitch, lineCount: 100 };
        const metrics = fitLinesRenderMetrics({ fitLines, fontFamily: "Inter", fontSize: 17, pageScaleY });
        const first = 5 * pageScaleY + (metrics.paddingTop + metrics.translateY + measuredBaseline) * metrics.editorScaleY;
        const last = first + 99 * usedAdvance * metrics.editorScaleY;
        expect(first / pageScaleY).toBeCloseTo(fitLines.firstBaseline, 8);
        expect(last / pageScaleY).toBeCloseTo(fitLines.firstBaseline + 99 * pitch, 8);
        expect(metrics.requiredHeight * pageScaleY).toBeGreaterThan(last);
        // The editor clip box must return to the same outer physical height.
        const editorHeight = (metrics.requiredHeight - 10) * pageScaleY / metrics.editorScaleY;
        expect(editorHeight * metrics.editorScaleY / pageScaleY).toBeCloseTo(metrics.requiredHeight - 10, 8);
      }
    }
  });
});
