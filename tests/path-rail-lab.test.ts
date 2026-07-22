import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTIVE_BLUE,
  CRAGMAW_FIXTURE,
  DEFAULT_RAIL_LAB_CONTROLS,
  compileRailLab,
} from "../app/path-rail-lab-model";

describe("path rail lab topology", () => {
  it("compiles the exact Cragmaw network as a connected saved spine and filesystem loop", () => {
    const layout = compileRailLab(CRAGMAW_FIXTURE, DEFAULT_RAIL_LAB_CONTROLS);
    const [spine, excursion] = layout.activePaths;

    expect(layout.fixture.stations).toHaveLength(5);
    expect(layout.activeNetwork).toHaveLength(4);
    expect(spine.start).toEqual({ x: layout.savedX, y: layout.stationY["lost-mine"] });
    expect(spine.end).toEqual({ x: layout.savedX, y: layout.stationY.cragmaw });
    expect(excursion.start).toEqual({ x: layout.savedX, y: layout.stationY["dnd-folder"] });
    expect(excursion.end).toEqual({ x: layout.savedX, y: layout.transferY });
    expect(spine.d).toBe(`M ${layout.savedX} ${layout.stationY["lost-mine"]} L ${layout.savedX} ${layout.stationY.cragmaw}`);
    expect(excursion.d).toContain(`M ${layout.savedX} ${layout.stationY["dnd-folder"]}`);
    expect(excursion.d).toContain(`L ${layout.savedX} ${layout.transferY}`);
    expect(layout.passiveFilesystemPaths).toHaveLength(3);
    expect(layout.passiveFilesystemPaths[0].start.y - layout.stationY["lost-mine"]).toBe(layout.filesystemNodeGap);
    expect(layout.stationY["part-one"] - layout.passiveFilesystemPaths[0].end.y).toBe(layout.filesystemNodeGap);
    expect(layout.passiveFilesystemPaths[2].end.y).toBe(layout.stationY["dnd-folder"] - layout.filesystemNodeGap);
    expect(layout.associationPaths).toHaveLength(3);
    expect(layout.crossovers.map((crossover) => crossover.id)).toEqual(["continue-in-folder", "opened-in-folder"]);
    expect(layout.diagnostics.every((item) => item.ok)).toBe(true);
  });

  it("keeps the two crossover anchors on the uninterrupted saved spine", () => {
    const layout = compileRailLab();
    const [continueCrossover, openedCrossover] = layout.crossovers;
    const [spine, excursion] = layout.activePaths;

    expect(continueCrossover.from.point).toEqual(excursion.start);
    expect(openedCrossover.to.point).toEqual(excursion.end);
    expect(continueCrossover.from.point.x).toBe(spine.start.x);
    expect(openedCrossover.to.point.x).toBe(spine.end.x);
    expect(excursion.d).not.toContain(`${layout.savedX} ${layout.stationY["dnd-folder"] - DEFAULT_RAIL_LAB_CONTROLS.cornerRadius}`);
    expect(layout.diagnostics.find((item) => item.id === "crossover-continuity")?.ok).toBe(true);
    expect(layout.diagnostics.find((item) => item.id === "active-connected")?.ok).toBe(true);
  });

  it("updates layout mechanics without changing the topology contract", () => {
    const layout = compileRailLab(CRAGMAW_FIXTURE, { ...DEFAULT_RAIL_LAB_CONTROLS, rowGap: 34, weldDepth: 24 });

    expect(layout.stationY["part-one"] - layout.stationY["lost-mine"]).toBe(116);
    expect(layout.weld.depth).toBe(24);
    expect(layout.weld.centerY).toBe(layout.transferY);
    expect(layout.diagnostics.every((item) => item.ok)).toBe(true);
  });

  it("keeps the lab route isolated from the production panel", () => {
    const page = readFileSync(resolve(process.cwd(), "app/dev/path-rail-lab/page.tsx"), "utf8");
    const component = readFileSync(resolve(process.cwd(), "app/dev/path-rail-lab/path-rail-lab.tsx"), "utf8");

    expect(page).toContain("PathRailLab");
    expect(component).toContain("compileRailLab");
    expect(component).toContain("activePaths.map");
    expect(component).toContain("data-topology={path.topology}");
    expect(component).toContain('data-topology="weld"');
    expect(component).not.toContain("PathWeaveDialog");
    expect(ACTIVE_BLUE).toBe("#2463d4");
  });
});
