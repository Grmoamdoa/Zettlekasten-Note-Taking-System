import { TraceStation, TraceTransition } from "./navigation-trace-model";

export type ProductionRailLane = "saved" | "location";

export type ProductionRailStation = {
  id: string;
  index: number;
  lane: ProductionRailLane;
  y: number;
  current: boolean;
  locationLabel: string;
  showAssociation: boolean;
  incoming?: TraceTransition;
  outgoing?: TraceTransition;
};

export type ProductionRailTransfer = {
  id: string;
  kind: "saved-to-location" | "location-to-saved";
  sourceIndex: number;
  targetIndex: number;
  y: number;
  label: string;
  labelX: number;
  compactLabel: boolean;
};

export type ProductionRailPath = {
  id: string;
  kind: "active-saved" | "active-crossover" | "passive-filesystem";
  d: string;
};

export type ProductionRailLayout = {
  width: number;
  height: number;
  filesystemX: number;
  savedX: number;
  stepX: number;
  savedNodeRadius: number;
  filesystemNodeRadius: number;
  stations: ProductionRailStation[];
  transfers: ProductionRailTransfer[];
  paths: ProductionRailPath[];
};

export type ProductionRailGeometry = {
  departurePortXs?: Record<string, number>;
};

export const PRODUCTION_RAIL = {
  width: 491,
  filesystemX: 85,
  savedX: 296,
  stepX: 24,
  firstY: 42,
  // A wrapped title plus Page N and Current fits before the next station center.
  normalGap: 96,
  departureGap: 110,
  returnGap: 126,
  savedNodeRadius: 22,
  filesystemNodeRadius: 25,
  filesystemRailGap: 28,
  cornerRadius: 18,
  bottomPadding: 40,
} as const;

const line = (x1: number, y1: number, x2: number, y2: number) => `M ${x1} ${y1} L ${x2} ${y2}`;
const laneFor = (station: TraceStation, incoming?: TraceTransition): ProductionRailLane => incoming
  ? incoming.railTo === "saved" ? "saved" : "location"
  : station.kind === "note" ? "saved" : "location";
const isOpenedInFolder = (transition?: TraceTransition) => Boolean(transition && transition.railFrom === "location" && transition.railTo === "saved" && transition.action === "opened-from-folder");
const transferLabel = (transition: TraceTransition, destination: TraceStation) => {
  if (transition.railFrom === "saved" && transition.railTo === "location" && transition.mode === "saved-link" && destination.kind === "folder") return "Continue in folder";
  return transition.label || (transition.mode === "saved-link" ? "Follow saved link" : transition.action === "opened-from-folder" ? "Opened in folder" : "Opened directly");
};
const fallbackDeparturePort = (label: string) => Math.min(PRODUCTION_RAIL.savedX - 82, PRODUCTION_RAIL.filesystemX + 36 + label.length * 7.5);
const transferLabelGeometry = (portX: number) => {
  const clampedPortX = Math.min(PRODUCTION_RAIL.savedX - 12, portX);
  const availableWidth = PRODUCTION_RAIL.savedX - clampedPortX;
  return {
    labelX: clampedPortX + availableWidth / 2,
    compactLabel: availableWidth < 144,
  };
};

const verticalLineWithGaps = (x: number, centers: number[]) => {
  const sorted = [...new Set(centers)].sort((left, right) => left - right);
  if (sorted.length < 2) return "";
  return sorted.slice(0, -1).map((center, index) => line(x, center + PRODUCTION_RAIL.filesystemRailGap, x, sorted[index + 1] - PRODUCTION_RAIL.filesystemRailGap)).join(" ");
};

export function compileProductionRail(stations: TraceStation[], transitions: TraceTransition[], geometry: ProductionRailGeometry = {}): ProductionRailLayout {
  const stationYs: number[] = [];
  stations.forEach((station, index) => {
    if (index === 0) {
      stationYs.push(PRODUCTION_RAIL.firstY);
      return;
    }
    const transition = transitions[index - 1];
    const gap = transition?.railFrom !== transition?.railTo
      ? transition?.railTo === "saved" ? PRODUCTION_RAIL.returnGap : PRODUCTION_RAIL.departureGap
      : PRODUCTION_RAIL.normalGap;
    stationYs.push(stationYs[index - 1] + gap);
  });

  const compiledStations: ProductionRailStation[] = stations.map((station, index) => {
    const incoming = transitions[index - 1];
    const lane = laneFor(station, incoming);
    return {
      id: station.occurrenceId,
      index,
      lane,
      y: stationYs[index],
      current: Boolean(station.current || index === stations.length - 1),
      locationLabel: station.location.at(-1)?.name ?? "Workspace",
      showAssociation: lane === "saved" && station.location.length > 0 && !isOpenedInFolder(incoming),
      incoming,
      outgoing: transitions[index],
    };
  });

  const paths: ProductionRailPath[] = [];
  const transfers: ProductionRailTransfer[] = [];
  transitions.forEach((transition, index) => {
    const sourceY = stationYs[index];
    const targetY = stationYs[index + 1];
    if (sourceY === undefined || targetY === undefined) return;
    if (transition.railFrom === "saved" && transition.railTo === "saved") {
      paths.push({ id: `saved-${transition.id}`, kind: "active-saved", d: line(PRODUCTION_RAIL.savedX, sourceY, PRODUCTION_RAIL.savedX, targetY) });
      return;
    }
    if (transition.railFrom === "saved" && transition.railTo === "location") {
      const destination = stations[index + 1];
      const targetId = destination.occurrenceId;
      const portX = Math.min(PRODUCTION_RAIL.savedX - 12, geometry.departurePortXs?.[targetId] ?? fallbackDeparturePort(destination.label));
      const labelGeometry = transferLabelGeometry(portX);
      paths.push({
        id: `departure-${transition.id}`,
        kind: "active-crossover",
        d: `M ${PRODUCTION_RAIL.savedX} ${sourceY} L ${PRODUCTION_RAIL.savedX} ${targetY - PRODUCTION_RAIL.cornerRadius} Q ${PRODUCTION_RAIL.savedX} ${targetY} ${PRODUCTION_RAIL.savedX - PRODUCTION_RAIL.cornerRadius} ${targetY} L ${portX} ${targetY}`,
      });
      transfers.push({ id: transition.id, kind: "saved-to-location", sourceIndex: index, targetIndex: index + 1, y: targetY, label: transferLabel(transition, destination), ...labelGeometry });
      return;
    }
    if (transition.railFrom === "location" && transition.railTo === "saved") {
      const transferY = sourceY + (targetY - sourceY) / 2;
      const source = stations[index];
      const portX = geometry.departurePortXs?.[source.occurrenceId] ?? fallbackDeparturePort(source.label);
      const labelGeometry = transferLabelGeometry(portX);
      paths.push({
        id: `return-${transition.id}`,
        kind: "active-crossover",
        d: `M ${PRODUCTION_RAIL.filesystemX} ${sourceY + PRODUCTION_RAIL.filesystemNodeRadius} L ${PRODUCTION_RAIL.filesystemX} ${transferY - PRODUCTION_RAIL.cornerRadius} Q ${PRODUCTION_RAIL.filesystemX} ${transferY} ${PRODUCTION_RAIL.filesystemX + PRODUCTION_RAIL.cornerRadius} ${transferY} L ${PRODUCTION_RAIL.savedX - PRODUCTION_RAIL.cornerRadius} ${transferY} Q ${PRODUCTION_RAIL.savedX} ${transferY} ${PRODUCTION_RAIL.savedX} ${transferY + PRODUCTION_RAIL.cornerRadius} L ${PRODUCTION_RAIL.savedX} ${targetY}`,
      });
      transfers.push({ id: transition.id, kind: "location-to-saved", sourceIndex: index, targetIndex: index + 1, y: transferY, label: transferLabel(transition, stations[index + 1]), ...labelGeometry });
    }
  });

  const lastLocationIndex = compiledStations.reduce((last, station) => station.lane === "location" ? station.index : last, -1);
  if (lastLocationIndex >= 0) {
    const contextCenters = compiledStations.filter((station) => station.index <= lastLocationIndex && (station.lane === "location" || station.showAssociation)).map((station) => station.y);
    const d = verticalLineWithGaps(PRODUCTION_RAIL.filesystemX, contextCenters);
    if (d) paths.unshift({ id: "filesystem-context", kind: "passive-filesystem", d });
  }

  return {
    width: PRODUCTION_RAIL.width,
    height: (stationYs.at(-1) ?? PRODUCTION_RAIL.firstY) + PRODUCTION_RAIL.bottomPadding,
    filesystemX: PRODUCTION_RAIL.filesystemX,
    savedX: PRODUCTION_RAIL.savedX,
    stepX: PRODUCTION_RAIL.stepX,
    savedNodeRadius: PRODUCTION_RAIL.savedNodeRadius,
    filesystemNodeRadius: PRODUCTION_RAIL.filesystemNodeRadius,
    stations: compiledStations,
    transfers,
    paths,
  };
}
