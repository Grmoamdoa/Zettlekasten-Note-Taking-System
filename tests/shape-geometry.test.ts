import { describe, expect, it } from "vitest";
import { primitiveArrowHeadPath, primitiveArrowPath, primitiveArrowVisiblePath, reframeArrowControl } from "../app/shape-geometry";

describe("primitive arrow geometry", () => {
  it("keeps a new two-point arrow straight", () => {
    expect(primitiveArrowPath({ tail: { x: .1, y: .8 }, tip: { x: .9, y: .2 } })).toBe("M 10 80 L 90 20");
  });

  it("keeps the arrowhead triangular in a wide shallow block", () => {
    const head = primitiveArrowHeadPath({ tail: { x: .1, y: .5 }, tip: { x: .9, y: .5 } }, 400, 60);
    const values = head.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    // Tip, left base, right base: the base must have visible vertical spread.
    expect(Math.abs(values[3] - values[5]) * 60 / 100).toBeGreaterThan(4);
  });

  it("keeps the arrowhead triangular in a tall narrow block and follows reversal", () => {
    const vertical = primitiveArrowHeadPath({ tail: { x: .5, y: .9 }, tip: { x: .5, y: .1 } }, 60, 400);
    const values = vertical.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(Math.abs(values[2] - values[4]) * 60 / 100).toBeGreaterThan(4);
    const reversed = primitiveArrowHeadPath({ tail: { x: .9, y: .5 }, tip: { x: .1, y: .5 } }, 400, 60);
    const reversedValues = reversed.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(reversedValues[0]).toBeLessThan(reversedValues[2]);
  });

  it("keeps physical arrowhead size stable across aspect ratios and directions", () => {
    const cases = [
      [{ tail: { x: .1, y: .5 }, tip: { x: .9, y: .5 } }, 400, 60],
      [{ tail: { x: .5, y: .9 }, tip: { x: .5, y: .1 } }, 60, 400],
      [{ tail: { x: .1, y: .8 }, tip: { x: .9, y: .2 } }, 240, 150],
      [{ tail: { x: .9, y: .2 }, tip: { x: .1, y: .8 } }, 240, 150],
    ] as const;
    const areas = cases.map(([arrow, width, height]) => {
      const values = primitiveArrowHeadPath(arrow, width, height).match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      const points = [0, 2, 4].map((index) => ({ x: values[index] * width / 100, y: values[index + 1] * height / 100 }));
      return Math.abs((points[1].x - points[0].x) * (points[2].y - points[0].y) - (points[1].y - points[0].y) * (points[2].x - points[0].x)) / 2;
    });
    areas.forEach((area) => expect(area).toBeCloseTo(areas[0], 6));
  });

  it("uses the final curved tangent for the arrowhead", () => {
    const head = primitiveArrowHeadPath({ tail: { x: .1, y: .8 }, bend: { x: .45, y: .15 }, tip: { x: .9, y: .65 } }, 240, 150);
    expect(head).toMatch(/^M /);
    expect(head).toContain(" Z");
  });

  it("tucks the visible shaft endpoint under the head for straight, reversed, and curved arrows", () => {
    const cases = [
      [{ tail: { x: .1, y: .5 }, tip: { x: .9, y: .5 } }, 400, 60],
      [{ tail: { x: .9, y: .5 }, tip: { x: .1, y: .5 } }, 400, 60],
      [{ tail: { x: .1, y: .8 }, bend: { x: .45, y: .15 }, tip: { x: .9, y: .65 } }, 240, 150],
    ] as const;
    cases.forEach(([arrow, width, height]) => {
      const values = primitiveArrowVisiblePath(arrow, width, height).match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      const endpoint = { x: values.at(-2)! * width / 100, y: values.at(-1)! * height / 100 };
      const tip = { x: arrow.tip.x * width, y: arrow.tip.y * height };
      expect(Math.hypot(endpoint.x - tip.x, endpoint.y - tip.y)).toBeCloseTo(12, 6);
    });
  });

  it("creates a smooth path through the authored bend", () => {
    const path = primitiveArrowPath({ tail: { x: .1, y: .8 }, bend: { x: .45, y: .15 }, tip: { x: .9, y: .65 } });
    expect(path).toMatch(/^M 10 80 C /);
    expect(path).toContain("45 15 C ");
    expect(path.endsWith("90 65")).toBe(true);
    expect(path).not.toContain(" L ");
  });

  it("reframes a large pull without moving the authored endpoints", () => {
    const original = { x: 100, y: 100, width: 220, height: 48, rotation: 0 };
    const arrow = { tail: { x: 10 / 220, y: .5 }, tip: { x: 210 / 220, y: .5 } };
    const framed = reframeArrowControl(original, arrow, "bend", { x: 210, y: 20 });
    const toWorld = (point: { x: number; y: number }) => ({
      x: framed.transform.x + point.x * framed.transform.width,
      y: framed.transform.y + point.y * framed.transform.height,
    });
    expect(toWorld(framed.arrow.tail)).toEqual({ x: 110, y: 124 });
    expect(toWorld(framed.arrow.tip)).toEqual({ x: 310, y: 124 });
    expect(toWorld(framed.arrow.bend!)).toEqual({ x: 210, y: 20 });
    expect(framed.transform.y).toBeLessThan(20);
  });
});
