import { describe, expect, it } from "vitest";
import { initializeReferencesMapLayout, relaxReferencesMapLayout, settleReferencesMapLayout, type ReferencesMapLayoutInput } from "../app/references-map-layout";

const pointDistance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("references map layout", () => {
  const connected: ReferencesMapLayoutInput = {
    seed: "fixture",
    nodes: [{ id: "hub", radius: 36, weight: 8 }, { id: "a", radius: 18 }, { id: "b", radius: 18 }, { id: "c", radius: 18 }],
    edges: [{ sourceId: "hub", targetId: "a" }, { sourceId: "hub", targetId: "b" }, { sourceId: "hub", targetId: "c" }],
  };

  it("is deterministic and remains finite", () => {
    const first = settleReferencesMapLayout(connected);
    const second = settleReferencesMapLayout(connected);
    expect(first.positions).toEqual(second.positions);
    for (const point of Object.values(first.positions)) expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
  });

  it("keeps node bodies apart after settling", () => {
    const result = settleReferencesMapLayout(connected, { iterations: 180, nodeGap: 14 });
    for (let a = 0; a < connected.nodes.length; a += 1) for (let b = a + 1; b < connected.nodes.length; b += 1) {
      const left = connected.nodes[a]; const right = connected.nodes[b];
      expect(pointDistance(result.positions[left.id], result.positions[right.id])).toBeGreaterThanOrEqual(left.radius + right.radius + 10);
    }
  });

  it("places a newly linked node beside its prior neighbour without moving known nodes initially", () => {
    const initial = settleReferencesMapLayout(connected);
    const grown: ReferencesMapLayoutInput = { ...connected, nodes: [...connected.nodes, { id: "new", radius: 18 }], edges: [...connected.edges, { sourceId: "new", targetId: "a" }], priorPositions: initial.positions };
    const state = initializeReferencesMapLayout(grown);
    expect(state.positions.hub).toEqual(initial.positions.hub);
    expect(pointDistance(state.positions.new, initial.positions.a)).toBeLessThan(160);
    const next = relaxReferencesMapLayout(grown, state);
    expect(pointDistance(next.positions.hub, initial.positions.hub)).toBeLessThan(20);
  });

  it("separates disconnected components and safely ignores cycles and self-links", () => {
    const input: ReferencesMapLayoutInput = {
      seed: "components",
      nodes: [{ id: "a", radius: 20 }, { id: "b", radius: 20 }, { id: "x", radius: 20 }, { id: "y", radius: 20 }],
      edges: [{ sourceId: "a", targetId: "b" }, { sourceId: "a", targetId: "a" }, { sourceId: "a", targetId: "b" }, { sourceId: "b", targetId: "a" }, { sourceId: "x", targetId: "y" }],
    };
    const state = settleReferencesMapLayout(input);
    expect(state.componentIds.a).toBe(state.componentIds.b);
    expect(state.componentIds.a).not.toBe(state.componentIds.x);
    const firstCentre = { x: (state.positions.a.x + state.positions.b.x) / 2, y: (state.positions.a.y + state.positions.b.y) / 2 };
    const secondCentre = { x: (state.positions.x.x + state.positions.y.x) / 2, y: (state.positions.x.y + state.positions.y.y) / 2 };
    expect(pointDistance(firstCentre, secondCentre)).toBeGreaterThan(500);
  });
});
