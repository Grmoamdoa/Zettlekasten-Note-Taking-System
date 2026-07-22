export type GeometryRect = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
};

export type GeometryPoint = { x: number; y: number };

export type StationGeometry = {
  id: string;
  lane: "route" | "location";
  row: GeometryRect;
  locationSlot: GeometryRect;
  routeSlot: GeometryRect;
  locationNode?: GeometryPoint;
  savedNode?: GeometryPoint;
  filesystemSegments?: { top: RailSegmentTopology; bottom: RailSegmentTopology };
  bridge?: BridgeTopology;
};

export type RailSegmentTopology = { state: "passive" | "active" | "suppressed"; color?: "passive-gray" | "strong-blue" };
export type BridgeTopology = { state: "passive" | "active" | "none"; topology?: string; elbow?: string; elbowRect?: GeometryRect; elbowEnd?: GeometryPoint; elbowColor?: string };

export type TransferGeometry = {
  id: string;
  railTo: "saved" | "location";
  rect: GeometryRect;
  weld?: GeometryPoint;
  topology?: string;
  railColor?: string;
  weldShape?: string;
  trackCenterY?: number;
  labelCenterY?: number;
  weldBulge?: GeometryPoint;
  weldBulgeRightX?: number;
  weldBulgeColor?: string;
  weldBulgeShape?: string;
};

export type PathWeaveGeometrySnapshot = {
  panelOverflow: number;
  sequence: Array<{ kind: "station" | "transfer"; id: string; rect: GeometryRect }>;
  stations: StationGeometry[];
  transfers: TransferGeometry[];
};

export type GeometryViolation = {
  code: "location-slot-span" | "route-slot-span" | "location-node-axis" | "saved-node-axis" | "station-node-center" | "sequence-gap" | "sequence-overlap" | "return-weld-axis" | "return-weld-centerline" | "return-weld-bulge-axis" | "horizontal-overflow" | "filesystem-topology" | "bridge-topology" | "elbow-topology" | "elbow-axis" | "weld-topology" | "redundant-association";
  id: string;
  delta: number;
};

export type PathWeaveGeometryAudit = {
  ok: boolean;
  tolerance: number;
  locationAxis?: number;
  savedAxis?: number;
  violations: GeometryViolation[];
};

const midpoint = (start: number, size: number) => start + size / 2;
const delta = (first: number, second: number) => Math.abs(first - second);
const rectFrom = (rect: DOMRect): GeometryRect => ({ top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, width: rect.width, height: rect.height });
const pointFrom = (element: Element | null): GeometryPoint | undefined => {
  if (!element) return undefined;
  const rect = element.getBoundingClientRect();
  return { x: midpoint(rect.left, rect.width), y: midpoint(rect.top, rect.height) };
};

export function auditPathWeaveGeometry(snapshot: PathWeaveGeometrySnapshot, tolerance = 1): PathWeaveGeometryAudit {
  const violations: GeometryViolation[] = [];
  const locationAxis = snapshot.stations.find((station) => station.locationNode)?.locationNode?.x;
  const savedAxis = snapshot.stations.find((station) => station.savedNode)?.savedNode?.x;
  const record = (code: GeometryViolation["code"], id: string, amount: number) => {
    if (amount > tolerance) violations.push({ code, id, delta: amount });
  };

  snapshot.stations.forEach((station) => {
    record("location-slot-span", station.id, Math.max(delta(station.locationSlot.top, station.row.top), delta(station.locationSlot.bottom, station.row.bottom)));
    record("route-slot-span", station.id, Math.max(delta(station.routeSlot.top, station.row.top), delta(station.routeSlot.bottom, station.row.bottom)));
    if (locationAxis !== undefined && station.locationNode) record("location-node-axis", station.id, delta(station.locationNode.x, locationAxis));
    if (savedAxis !== undefined && station.savedNode) record("saved-node-axis", station.id, delta(station.savedNode.x, savedAxis));
    if (station.locationNode && station.savedNode) record("station-node-center", station.id, delta(station.locationNode.y, station.savedNode.y));
    for (const [edge, segment] of Object.entries(station.filesystemSegments ?? {})) {
      if (segment.state === "active" && segment.color !== "strong-blue") violations.push({ code: "filesystem-topology", id: `${station.id}:${edge}`, delta: 1 });
      if (segment.state === "passive" && segment.color !== "passive-gray") violations.push({ code: "filesystem-topology", id: `${station.id}:${edge}`, delta: 1 });
    }
    if (station.bridge?.state === "active") {
      if (station.bridge.topology !== "elbow" || station.bridge.elbow !== "continue-in-folder" || station.bridge.elbowColor !== "strong-blue" || !station.bridge.elbowRect || !station.bridge.elbowEnd) violations.push({ code: "elbow-topology", id: station.id, delta: 1 });
      if (savedAxis !== undefined && station.bridge.elbowEnd) record("elbow-axis", station.id, delta(station.bridge.elbowEnd.x, savedAxis));
    }
    if (station.bridge?.state === "none" && station.bridge.topology) violations.push({ code: "redundant-association", id: station.id, delta: 1 });
  });

  snapshot.sequence.slice(1).forEach((item, index) => {
    const previous = snapshot.sequence[index];
    const boundary = item.rect.top - previous.rect.bottom;
    if (boundary > tolerance) violations.push({ code: "sequence-gap", id: `${previous.id}->${item.id}`, delta: boundary });
    if (boundary < -tolerance) violations.push({ code: "sequence-overlap", id: `${previous.id}->${item.id}`, delta: Math.abs(boundary) });
  });

  if (savedAxis !== undefined) snapshot.transfers.filter((transfer) => transfer.railTo === "saved" && transfer.weld).forEach((transfer) => {
    record("return-weld-axis", transfer.id, delta(transfer.weld!.x, savedAxis));
    const centerline = transfer.trackCenterY ?? midpoint(transfer.rect.top, transfer.rect.height);
    if (transfer.topology !== "return-weld" || transfer.railColor !== "strong-blue" || transfer.weldShape !== "bulging-t" || !transfer.weldBulge || transfer.weldBulgeColor !== "strong-blue" || transfer.weldBulgeShape !== "left-facing-rounded") violations.push({ code: "weld-topology", id: transfer.id, delta: 1 });
    if (transfer.weldBulge) record("return-weld-centerline", transfer.id, delta(transfer.weldBulge.y, centerline));
    if (transfer.labelCenterY !== undefined && transfer.weldBulge) record("return-weld-centerline", `${transfer.id}:label`, delta(transfer.weldBulge.y, transfer.labelCenterY));
    if (transfer.weldBulgeRightX !== undefined) record("return-weld-bulge-axis", transfer.id, delta(transfer.weldBulgeRightX, savedAxis));
  });
  record("horizontal-overflow", "panel", Math.max(0, snapshot.panelOverflow));

  return { ok: violations.length === 0, tolerance, locationAxis, savedAxis, violations };
}

export function collectPathWeaveGeometry(panel: HTMLElement): PathWeaveGeometrySnapshot {
  const stationElements = [...panel.querySelectorAll<HTMLElement>(".weave-station[data-station-id]")];
  const transferElements = [...panel.querySelectorAll<HTMLElement>(".transfer-row[data-rail-to]")];
  const sequenceElements = [...panel.querySelectorAll<HTMLElement>(".weave-list > .weave-station[data-station-id], .weave-list > .transfer-row[data-rail-to]")];
  const stations: StationGeometry[] = stationElements.map((row) => {
    const lane = row.dataset.lane === "location" ? "location" : "route";
    const locationSlot = row.querySelector<HTMLElement>(".location-slot");
    const routeSlot = row.querySelector<HTMLElement>(".route-slot");
    if (!locationSlot || !routeSlot) throw new Error(`Incomplete path-weave station geometry: ${row.dataset.stationId ?? "unknown"}`);
    const segment = (element: Element | null): RailSegmentTopology => ({ state: element?.getAttribute("data-segment-state") as RailSegmentTopology["state"] ?? "suppressed", color: element?.getAttribute("data-rail-color") as RailSegmentTopology["color"] | undefined });
    const bridgeElement = row.querySelector<HTMLElement>(".attachment-bridge");
    const elbowElement = bridgeElement?.querySelector<HTMLElement>(".handoff-elbow");
    return {
      id: row.dataset.stationId ?? "unknown",
      lane,
      row: rectFrom(row.getBoundingClientRect()),
      locationSlot: rectFrom(locationSlot.getBoundingClientRect()),
      routeSlot: rectFrom(routeSlot.getBoundingClientRect()),
      locationNode: pointFrom(row.querySelector(".location-attachment > .icon, .location-station > .icon")),
      savedNode: pointFrom(row.querySelector(".route-station > .icon")),
      filesystemSegments: { top: segment(row.querySelector(".location-slot > .rail-segment-top")), bottom: segment(row.querySelector(".location-slot > .rail-segment-bottom")) },
      bridge: bridgeElement ? { state: bridgeElement.dataset.bridge as BridgeTopology["state"], topology: elbowElement?.dataset.topology ?? bridgeElement.dataset.topology, elbow: elbowElement?.dataset.elbow ?? bridgeElement.dataset.elbow, elbowRect: elbowElement ? rectFrom(elbowElement.getBoundingClientRect()) : undefined, elbowEnd: elbowElement ? (() => { const rect = elbowElement.getBoundingClientRect(); return { x: rect.right, y: rect.bottom }; })() : undefined, elbowColor: elbowElement?.dataset.railColor } : undefined,
    };
  });
  const transfers: TransferGeometry[] = transferElements.map((transfer) => {
    const track = transfer.querySelector<HTMLElement>(".transfer-track");
    const label = transfer.querySelector<HTMLElement>(".transfer-label");
    const weld = transfer.querySelector<HTMLElement>(".transfer-weld");
    const bulge = transfer.querySelector<HTMLElement>(".transfer-weld-bulge");
    const bulgeRect = bulge?.getBoundingClientRect();
    return {
      id: transfer.dataset.transitionId ?? transfer.getAttribute("aria-label") ?? "transfer",
      railTo: transfer.dataset.railTo === "location" ? "location" : "saved",
      rect: rectFrom(transfer.getBoundingClientRect()),
      weld: pointFrom(weld),
      topology: transfer.dataset.topology,
      railColor: transfer.dataset.railColor,
      weldShape: weld?.getAttribute("data-weld-shape") ?? undefined,
      trackCenterY: track ? midpoint(track.getBoundingClientRect().top, track.getBoundingClientRect().height) : undefined,
      labelCenterY: label ? midpoint(label.getBoundingClientRect().top, label.getBoundingClientRect().height) : undefined,
      weldBulge: bulge ? pointFrom(bulge) : undefined,
      weldBulgeRightX: bulgeRect?.right,
      weldBulgeColor: bulge?.getAttribute("data-rail-color") ?? undefined,
      weldBulgeShape: bulge?.getAttribute("data-weld-shape") ?? undefined,
    };
  });
  return {
    panelOverflow: panel.scrollWidth - panel.clientWidth,
    stations,
    transfers,
    sequence: sequenceElements.map((element) => ({
      kind: element.classList.contains("transfer-row") ? "transfer" : "station",
      id: element.dataset.stationId ?? element.dataset.transitionId ?? element.getAttribute("aria-label") ?? "unknown",
      rect: rectFrom(element.getBoundingClientRect()),
    })),
  };
}
