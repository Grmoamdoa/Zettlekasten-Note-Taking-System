import { describe, expect, it } from "vitest";
import { centeredNavigationCollides, constrainNavigationAroundSheet } from "../app/navigation-chrome-geometry";

describe("centered navigation collision geometry", () => {
  it("keeps the full directory when the expanded workspace controls remain clear", () => {
    expect(centeredNavigationCollides({ viewportWidth: 1200, naturalClusterWidth: 520, obstacleLeft: 900 })).toBe(false);
  });

  it("compacts only when the natural centered directory reaches the expanded workspace controls", () => {
    expect(centeredNavigationCollides({ viewportWidth: 1200, naturalClusterWidth: 620, obstacleLeft: 900 })).toBe(true);
  });
});

describe("workspace sheet navigation constraint", () => {
  it("keeps the directory at its natural centered position when the sheet is clear", () => {
    expect(constrainNavigationAroundSheet({ naturalLeft: 710, naturalWidth: 435, sheetRight: 528, rightBoundary: 1740 })).toEqual({
      left: 710,
      width: 435,
      adjusted: false,
    });
  });

  it("shifts by only the overlap and clearance when the sheet reaches the directory", () => {
    expect(constrainNavigationAroundSheet({ naturalLeft: 282, naturalWidth: 435, sheetRight: 388, rightBoundary: 920 })).toEqual({
      left: 406,
      width: 435,
      adjusted: true,
    });
  });

  it("shrinks only when shifting cannot preserve the natural width", () => {
    expect(constrainNavigationAroundSheet({ naturalLeft: 282, naturalWidth: 435, sheetRight: 488, rightBoundary: 820 })).toEqual({
      left: 506,
      width: 314,
      adjusted: true,
    });
  });
});
