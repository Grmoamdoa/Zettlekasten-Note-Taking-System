import { describe, expect, it } from "vitest";
import { TraceStation, TraceTransition } from "../app/navigation-trace-model";
import { compileProductionRail } from "../app/path-rail-production-model";

const folder = { id: "dnd", name: "DnD", parentId: null, order: 0 };
const station = (index: number, kind: TraceStation["kind"] = "note", current = false): TraceStation => ({ occurrenceId: `${kind}:${index}`, canonicalId: `${kind}:${index}`, kind, label: `Station ${index}`, pageLabel: kind === "folder" ? "Folder" : "Page 1", location: [folder], current });
const transition = (index: number, railFrom: TraceTransition["railFrom"], railTo: TraceTransition["railTo"], action: TraceTransition["action"] = "followed-link"): TraceTransition => ({ id: `transition:${index}`, fromOccurrenceId: `note:${index}`, toOccurrenceId: `note:${index + 1}`, mode: action === "opened-from-folder" ? "filesystem" : "saved-link", action, railFrom, railTo });

describe("production path rail compiler", () => {
  it("compiles saved → folder → opened-note as two rounded blue crossovers", () => {
    const stations = [station(0), station(1), station(2), station(3, "folder"), station(4, "note", true)];
    const transitions = [transition(0, "saved", "saved"), transition(1, "saved", "saved"), transition(2, "saved", "location"), transition(3, "location", "saved", "opened-from-folder")];
    const layout = compileProductionRail(stations, transitions, { departurePortXs: { "folder:3": 224 } });
    expect(layout.transfers.map((item) => item.kind)).toEqual(["saved-to-location", "location-to-saved"]);
    expect(layout.transfers.every((item) => item.compactLabel)).toBe(true);
    expect(layout.paths.find((path) => path.id === "departure-transition:2")?.d).toContain("L 224 344");
    expect(layout.paths.find((path) => path.id === "return-transition:3")?.d).toContain("Q 296 407 296 425 L 296 470");
    expect(layout.stations.at(-1)?.showAssociation).toBe(false);
  });

  it("keeps full transfer labels when a short station name leaves enough track room", () => {
    const stations = [station(0), station(1, "folder"), station(2, "note", true)];
    const transitions = [transition(0, "saved", "location"), transition(1, "location", "saved", "opened-from-folder")];
    const layout = compileProductionRail(stations, transitions, { departurePortXs: { "folder:1": 136 } });

    expect(layout.transfers).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "saved-to-location", compactLabel: false, labelX: 216 }),
      expect.objectContaining({ kind: "location-to-saved", compactLabel: false, labelX: 216 }),
    ]));
  });

  it("abbreviates transfer labels only when the station name consumes the track room", () => {
    const stations = [station(0), station(1, "folder"), station(2, "note", true)];
    const transitions = [transition(0, "saved", "location"), transition(1, "location", "saved", "opened-from-folder")];
    const layout = compileProductionRail(stations, transitions, { departurePortXs: { "folder:1": 240 } });

    expect(layout.transfers).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "saved-to-location", compactLabel: true, labelX: 268 }),
      expect.objectContaining({ kind: "location-to-saved", compactLabel: true, labelX: 268 }),
    ]));
  });

  it("retains terminal folder context after a true saved-link return", () => {
    const stations = [station(0), station(1, "file"), station(2, "note", true)];
    const transitions = [transition(0, "saved", "location"), transition(1, "location", "saved")];
    const layout = compileProductionRail(stations, transitions);
    expect(layout.stations.at(-1)?.showAssociation).toBe(true);
    expect(layout.transfers.at(-1)?.label).toBe("Follow saved link");
  });

  it("keeps filesystem-only movement passive gray", () => {
    const stations = [station(0, "folder"), station(1, "file", true)];
    const transitions = [transition(0, "location", "location", "opened-from-folder")];
    const layout = compileProductionRail(stations, transitions);
    expect(layout.paths.some((path) => path.kind === "active-crossover")).toBe(false);
    expect(layout.paths.find((path) => path.id === "filesystem-context")?.kind).toBe("passive-filesystem");
  });

  it("extends a sixth saved-link stop with its containing-folder association", () => {
    const stations = [0, 1, 2, 3, 4, 5].map((index) => station(index, "note", index === 5));
    const transitions = [0, 1, 2, 3, 4].map((index) => transition(index, "saved", "saved"));
    const layout = compileProductionRail(stations, transitions);

    expect(layout.stations).toHaveLength(6);
    expect(layout.stations.at(-1)).toMatchObject({ lane: "saved", current: true, locationLabel: "DnD", showAssociation: true });
    expect(layout.paths.filter((path) => path.kind === "active-saved")).toHaveLength(5);
    expect(layout.height).toBeGreaterThan(layout.stations[4].y);
  });
});
