import { describe, expect, it } from "vitest";
import { centeredNavigationCollides } from "../app/navigation-chrome-geometry";

describe("centered navigation collision geometry", () => {
  it("keeps the full directory when the expanded workspace controls remain clear", () => {
    expect(centeredNavigationCollides({ viewportWidth: 1200, naturalClusterWidth: 520, obstacleLeft: 900 })).toBe(false);
  });

  it("compacts only when the natural centered directory reaches the expanded workspace controls", () => {
    expect(centeredNavigationCollides({ viewportWidth: 1200, naturalClusterWidth: 620, obstacleLeft: 900 })).toBe(true);
  });
});
