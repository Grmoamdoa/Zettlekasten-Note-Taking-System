import { describe, expect, it } from "vitest";
import { auditPathWeaveGeometry, GeometryRect, PathWeaveGeometrySnapshot } from "../app/path-weave-geometry";

const rect = (top: number, bottom: number, left = 0, right = 580): GeometryRect => ({ top, bottom, left, right, width: right - left, height: bottom - top });

const validSnapshot = (): PathWeaveGeometrySnapshot => {
  const stationRects = [rect(0, 78), rect(78, 156), rect(156, 234), rect(234, 312), rect(352, 430)];
  return {
    panelOverflow: 0,
    sequence: [
      { kind: "station", id: "one", rect: stationRects[0] },
      { kind: "station", id: "two", rect: stationRects[1] },
      { kind: "station", id: "three", rect: stationRects[2] },
      { kind: "station", id: "folder", rect: stationRects[3] },
      { kind: "transfer", id: "return", rect: rect(312, 352) },
      { kind: "station", id: "final", rect: stationRects[4] },
    ],
    stations: stationRects.map((row, index) => ({
      id: ["one", "two", "three", "folder", "final"][index],
      lane: index === 3 ? "location" : "route",
      row,
      locationSlot: row,
      routeSlot: row,
      locationNode: { x: 174, y: row.top + row.height / 2 },
      savedNode: index === 3 ? undefined : { x: 432, y: row.top + row.height / 2 },
      filesystemSegments: { top: { state: index === 4 ? "suppressed" : "passive", color: index === 4 ? undefined : "passive-gray" }, bottom: { state: index === 3 ? "active" : index === 4 ? "suppressed" : "passive", color: index === 3 ? "strong-blue" : index === 4 ? undefined : "passive-gray" } },
      bridge: index === 3 ? { state: "active", topology: "elbow", elbow: "continue-in-folder", elbowRect: row, elbowEnd: { x: 432, y: row.bottom }, elbowColor: "strong-blue" } : { state: index === 4 ? "none" : "passive" },
    })),
    transfers: [{ id: "return", railTo: "saved", rect: rect(312, 352), weld: { x: 432, y: 332 }, topology: "return-weld", railColor: "strong-blue", weldShape: "bulging-t", trackCenterY: 332, labelCenterY: 332, weldBulge: { x: 426, y: 332 }, weldBulgeRightX: 432, weldBulgeColor: "strong-blue", weldBulgeShape: "left-facing-rounded" }],
  };
};

describe("path-weave geometry contract", () => {
  it("accepts a continuous two-rail journey with one measured return weld", () => {
    const audit = auditPathWeaveGeometry(validSnapshot());
    expect(audit).toMatchObject({ ok: true, locationAxis: 174, savedAxis: 432, violations: [] });
  });

  it("rejects row-local slots that leave rail gaps inside station rows", () => {
    const snapshot = validSnapshot();
    snapshot.stations[1].routeSlot = rect(78, 141);
    snapshot.stations[2].locationSlot = rect(156, 220);
    const audit = auditPathWeaveGeometry(snapshot);
    expect(audit.violations.map((violation) => violation.code)).toEqual(expect.arrayContaining(["route-slot-span", "location-slot-span"]));
  });

  it("rejects node and return-weld drift from their shared axes", () => {
    const snapshot = validSnapshot();
    snapshot.stations[2].savedNode = { x: 435, y: 195 };
    snapshot.transfers[0].weld = { x: 428, y: 332 };
    const audit = auditPathWeaveGeometry(snapshot);
    expect(audit.violations).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "saved-node-axis", id: "three", delta: 3 }),
      expect.objectContaining({ code: "return-weld-axis", id: "return", delta: 4 }),
    ]));
  });

  it("rejects a return bulge that drifts below the horizontal centerline or off the saved axis", () => {
    const snapshot = validSnapshot();
    snapshot.transfers[0].weldBulge = { x: 426, y: 338 };
    snapshot.transfers[0].weldBulgeRightX = 428;
    const audit = auditPathWeaveGeometry(snapshot);
    expect(audit.violations).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "return-weld-centerline", id: "return", delta: 6 }),
      expect.objectContaining({ code: "return-weld-bulge-axis", id: "return", delta: 4 }),
    ]));
  });

  it("rejects sequence gaps, overlap, and horizontal overflow", () => {
    const snapshot = validSnapshot();
    snapshot.sequence[1].rect = rect(80, 156);
    snapshot.sequence[3].rect = rect(230, 312);
    snapshot.panelOverflow = 7;
    const audit = auditPathWeaveGeometry(snapshot);
    expect(audit.violations.map((violation) => violation.code)).toEqual(expect.arrayContaining(["sequence-gap", "sequence-overlap", "horizontal-overflow"]));
  });

  it("rejects passive/active color drift, square handoffs, and generic return welds", () => {
    const snapshot = validSnapshot();
    snapshot.stations[3].filesystemSegments!.bottom = { state: "active", color: "passive-gray" };
    snapshot.stations[3].bridge = { state: "active", topology: "dot" };
    snapshot.transfers[0].topology = "transfer";
    snapshot.transfers[0].railColor = "passive-gray";
    snapshot.transfers[0].weldShape = "dot";
    snapshot.transfers[0].weldBulgeColor = "passive-gray";
    snapshot.transfers[0].weldBulgeShape = "dot";
    const audit = auditPathWeaveGeometry(snapshot);
    expect(audit.violations.map((violation) => violation.code)).toEqual(expect.arrayContaining(["filesystem-topology", "elbow-topology", "weld-topology"]));
  });
});
