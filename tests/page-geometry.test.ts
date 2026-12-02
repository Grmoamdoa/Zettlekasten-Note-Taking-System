import { describe, expect, it } from "vitest";
import { pageContentScaleY, pageDimensions, pageDimensionMetadata } from "../app/page-geometry";

describe("imported page geometry", () => {
  it("keeps legacy pages on the canonical 820x1060 surface", () => {
    expect(pageDimensions({})).toEqual({ width: 820, height: 1060 });
    expect(pageContentScaleY({})).toBe(1);
  });

  it("derives a proportional page height without changing canonical field coordinates", () => {
    expect(pageDimensions({ backgroundWidth: 1600, backgroundHeight: 900 })).toEqual({ width: 820, height: 461.25 });
    expect(pageContentScaleY({ backgroundWidth: 1600, backgroundHeight: 900 })).toBeCloseTo(461.25 / 1060);
  });

  it("rejects invalid source dimensions", () => {
    expect(pageDimensionMetadata({ width: 0, height: 900 })).toEqual({});
    expect(pageDimensionMetadata({ width: 1200, height: 800 })).toEqual({ backgroundWidth: 1200, backgroundHeight: 800 });
  });
});
