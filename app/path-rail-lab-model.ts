export const ACTIVE_BLUE = "#2463d4";
export const PASSIVE_GRAY = "#8f8f8f";
export const ASSOCIATION_GRAY = "#b8b8b8";

export type RailName = "filesystem" | "saved";

export type RailLabControls = {
  rowGap: number;
  rowHeight: number;
  railSeparation: number;
  lineWidth: number;
  cornerRadius: number;
  weldDepth: number;
  weldHeight: number;
};

export const DEFAULT_RAIL_LAB_CONTROLS: RailLabControls = {
  rowGap: 22,
  rowHeight: 82,
  railSeparation: 438,
  lineWidth: 4,
  cornerRadius: 18,
  weldDepth: 16,
  weldHeight: 12,
};

export type RailLabStation = {
  id: string;
  step: number;
  label: string;
  page: string;
  location: string;
  rail: RailName;
  current?: boolean;
};

export type RailLabFixture = {
  id: "cragmaw" | "reference";
  title: string;
  description: string;
  stations: RailLabStation[];
};

export const CRAGMAW_FIXTURE: RailLabFixture = {
  id: "cragmaw",
  title: "Lost Mine → Cragmaw",
  description: "Exact five-station mixed journey from the current-path review.",
  stations: [
    { id: "lost-mine", step: 1, label: "Lost Mine of Phandelver", page: "Page 1", location: "DnD", rail: "saved" },
    { id: "part-one", step: 2, label: "Part 1 Goblin Arrows", page: "Page 1", location: "New Notes", rail: "saved" },
    { id: "phandalin", step: 3, label: "Phandalin", page: "Page 1", location: "New Notes", rail: "saved" },
    { id: "dnd-folder", step: 4, label: "DnD", page: "Folder", location: "DnD", rail: "filesystem" },
    { id: "cragmaw", step: 5, label: "Cragmaw tribe", page: "Page 1", location: "DnD", rail: "saved", current: true },
  ],
};

export const REFERENCE_FIXTURE: RailLabFixture = {
  id: "reference",
  title: "Rail-switching reference",
  description: "The selected concept's compact Sword Coast → Town Index switch.",
  stations: [
    { id: "lost-mine", step: 1, label: "Lost Mine of Phandelver", page: "Page 1", location: "DnD", rail: "saved" },
    { id: "part-one", step: 2, label: "Part 1 Goblin Arrows", page: "Page 1", location: "New Notes", rail: "saved" },
    { id: "sword-coast", step: 3, label: "Sword Coast", page: "Folder", location: "DnD", rail: "saved" },
    { id: "town-index", step: 4, label: "Town Index", page: "Page", location: "Sword Coast", rail: "filesystem" },
    { id: "phandalin", step: 5, label: "Phandalin", page: "Page 1", location: "New Notes", rail: "saved", current: true },
  ],
};

export const RAIL_LAB_FIXTURES = [CRAGMAW_FIXTURE, REFERENCE_FIXTURE] as const;

export type RailLabPoint = { x: number; y: number };
export type RailLabPath = {
  d: string;
  start: RailLabPoint;
  end: RailLabPoint;
  color: string;
  width: number;
  topology: "saved-spine" | "filesystem-excursion" | "passive-filesystem" | "dotted-association";
};

export type RailLabNetworkEdge = {
  id: "saved-spine-upper" | "saved-spine-switch" | "saved-spine-lower" | "filesystem-excursion";
  kind: "saved-spine" | "filesystem-excursion";
  start: RailLabPoint;
  end: RailLabPoint;
};

export type RailLabCrossover = {
  id: "continue-in-folder" | "opened-in-folder";
  label: string;
  from: { rail: RailName; point: RailLabPoint };
  to: { rail: RailName; point: RailLabPoint };
  y: number;
};

export type RailLabWeld = {
  axisX: number;
  centerY: number;
  rightX: number;
  depth: number;
  height: number;
  path: string;
};

export type RailLabLayout = {
  fixture: RailLabFixture;
  width: number;
  height: number;
  filesystemX: number;
  savedX: number;
  stationY: Record<string, number>;
  stationPoints: Record<string, RailLabPoint>;
  transferY: number;
  activePaths: RailLabPath[];
  activeNetwork: RailLabNetworkEdge[];
  passiveFilesystemPaths: RailLabPath[];
  associationPaths: RailLabPath[];
  crossovers: RailLabCrossover[];
  weld: RailLabWeld;
  filesystemNodeGap: number;
  diagnostics: RailLabDiagnostic[];
};

export type RailLabDiagnostic = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

const point = (x: number, y: number): RailLabPoint => ({ x, y });
const fmt = (value: number) => Number(value.toFixed(2));
const pathLine = (start: RailLabPoint, end: RailLabPoint) => `M ${fmt(start.x)} ${fmt(start.y)} L ${fmt(end.x)} ${fmt(end.y)}`;

function roundedDownAtFilesystem(filesystemX: number, startY: number, endY: number, radius: number) {
  return `L ${fmt(filesystemX + radius)} ${fmt(startY)} Q ${fmt(filesystemX)} ${fmt(startY)} ${fmt(filesystemX)} ${fmt(startY + radius)} L ${fmt(filesystemX)} ${fmt(endY - radius)} Q ${fmt(filesystemX)} ${fmt(endY)} ${fmt(filesystemX + radius)} ${fmt(endY)}`;
}

function weldPath(axisX: number, centerY: number, depth: number, height: number) {
  const left = axisX - depth;
  const top = centerY - height / 2;
  const bottom = centerY + height / 2;
  return `M ${fmt(axisX)} ${fmt(top)} C ${fmt(left + depth * 0.22)} ${fmt(top)} ${fmt(left)} ${fmt(top + height * 0.18)} ${fmt(left)} ${fmt(centerY)} C ${fmt(left)} ${fmt(bottom - height * 0.18)} ${fmt(left + depth * 0.22)} ${fmt(bottom)} ${fmt(axisX)} ${fmt(bottom)} Z`;
}

const diagnostic = (id: string, label: string, ok: boolean, detail: string): RailLabDiagnostic => ({ id, label, ok, detail });

export function compileRailLab(fixture: RailLabFixture = CRAGMAW_FIXTURE, controls: RailLabControls = DEFAULT_RAIL_LAB_CONTROLS): RailLabLayout {
  const filesystemX = 174;
  const savedX = filesystemX + controls.railSeparation;
  const firstY = 92;
  const step = controls.rowHeight + controls.rowGap;
  const stationY = Object.fromEntries(fixture.stations.map((station, index) => [station.id, firstY + index * step]));
  const stationPoints = Object.fromEntries(fixture.stations.map((station) => [station.id, point(station.rail === "saved" ? savedX : filesystemX, stationY[station.id])]));
  const folderStation = fixture.stations[3];
  const finalStation = fixture.stations[4];
  const continueY = stationY[folderStation.id];
  const transferY = (stationY[folderStation.id] + stationY[finalStation.id]) / 2;
  const radius = Math.max(4, Math.min(controls.cornerRadius, controls.rowGap / 2, controls.rowHeight / 3, controls.railSeparation / 3));
  const first = stationPoints[fixture.stations[0].id];
  const last = stationPoints[fixture.stations[fixture.stations.length - 1].id];
  const activeSpine: RailLabPath = { d: `M ${fmt(savedX)} ${fmt(first.y)} L ${fmt(savedX)} ${fmt(last.y)}`, start: first, end: last, color: ACTIVE_BLUE, width: controls.lineWidth, topology: "saved-spine" };
  const activeExcursionStart = point(savedX, continueY);
  const activeExcursionEnd = point(savedX, transferY);
  const activeExcursion: RailLabPath = { d: [`M ${fmt(savedX)} ${fmt(continueY)}`, roundedDownAtFilesystem(filesystemX, continueY, transferY, radius), `L ${fmt(savedX)} ${fmt(transferY)}`].join(" "), start: activeExcursionStart, end: activeExcursionEnd, color: ACTIVE_BLUE, width: controls.lineWidth, topology: "filesystem-excursion" };
  const activePaths = [activeSpine, activeExcursion];
  const activeNetwork: RailLabNetworkEdge[] = [
    { id: "saved-spine-upper", kind: "saved-spine", start: first, end: activeExcursionStart },
    { id: "saved-spine-switch", kind: "saved-spine", start: activeExcursionStart, end: activeExcursionEnd },
    { id: "saved-spine-lower", kind: "saved-spine", start: activeExcursionEnd, end: last },
    { id: "filesystem-excursion", kind: "filesystem-excursion", start: activeExcursionStart, end: activeExcursionEnd },
  ];
  const firstFilesystemIndex = fixture.stations.findIndex((station) => station.rail === "filesystem");
  const filesystemAnchors = fixture.stations.slice(0, firstFilesystemIndex + 1);
  const nodeGap = 22;
  const passiveFilesystemPaths = filesystemAnchors.slice(1).map((station, index) => {
    const previous = filesystemAnchors[index];
    const start = point(filesystemX, stationY[previous.id] + nodeGap);
    const end = point(filesystemX, stationY[station.id] - nodeGap);
    return { d: pathLine(start, end), start, end, color: PASSIVE_GRAY, width: controls.lineWidth * 0.75, topology: "passive-filesystem" as const };
  });
  const associationPaths = fixture.stations.slice(0, 3).map((station) => ({ d: pathLine(point(filesystemX, stationY[station.id]), point(savedX, stationY[station.id])), start: point(filesystemX, stationY[station.id]), end: point(savedX, stationY[station.id]), color: ASSOCIATION_GRAY, width: 2, topology: "dotted-association" as const }));
  const crossovers: RailLabCrossover[] = [
    { id: "continue-in-folder", label: "Continue in folder", from: { rail: "saved", point: point(savedX, continueY) }, to: { rail: "filesystem", point: point(filesystemX, continueY) }, y: continueY },
    { id: "opened-in-folder", label: "Opened in folder", from: { rail: "filesystem", point: point(filesystemX, transferY) }, to: { rail: "saved", point: point(savedX, transferY) }, y: transferY },
  ];
  const weld: RailLabWeld = { axisX: savedX, centerY: transferY, rightX: savedX, depth: controls.weldDepth, height: controls.weldHeight, path: weldPath(savedX, transferY, controls.weldDepth, controls.weldHeight) };
  const gaps = fixture.stations.slice(1).map((station, index) => stationY[station.id] - stationY[fixture.stations[index].id]);
  const sameGaps = gaps.every((gap) => Math.abs(gap - gaps[0]) < 0.01);
  const pointKey = (candidate: RailLabPoint) => `${fmt(candidate.x)}:${fmt(candidate.y)}`;
  const adjacency = new Map<string, Set<string>>();
  for (const edge of activeNetwork) {
    const startKey = pointKey(edge.start);
    const endKey = pointKey(edge.end);
    if (!adjacency.has(startKey)) adjacency.set(startKey, new Set());
    if (!adjacency.has(endKey)) adjacency.set(endKey, new Set());
    adjacency.get(startKey)?.add(endKey);
    adjacency.get(endKey)?.add(startKey);
  }
  const reachable = new Set<string>();
  const pending = [pointKey(first)];
  while (pending.length > 0) {
    const key = pending.pop();
    if (!key || reachable.has(key)) continue;
    reachable.add(key);
    adjacency.get(key)?.forEach((neighbor) => {
      if (!reachable.has(neighbor)) pending.push(neighbor);
    });
  }
  const connected = activeNetwork.every((edge) => reachable.has(pointKey(edge.start)) && reachable.has(pointKey(edge.end))) && reachable.has(pointKey(last));
  const activeEndpointsOnSavedAxis = activePaths.every((path) => path.start.x === savedX && path.end.x === savedX);
  const passiveEndpointsOnFilesystemAxis = passiveFilesystemPaths.every((path) => path.start.x === filesystemX && path.end.x === filesystemX);
  const axes = fixture.stations.every((station) => stationPoints[station.id].x === (station.rail === "saved" ? savedX : filesystemX)) && activeEndpointsOnSavedAxis && passiveEndpointsOnFilesystemAxis;
  const continueCrossover = crossovers.find((crossover) => crossover.id === "continue-in-folder");
  const openedCrossover = crossovers.find((crossover) => crossover.id === "opened-in-folder");
  const savedSpineContains = (candidate: RailLabPoint) => candidate.x === savedX && candidate.y >= first.y && candidate.y <= last.y;
  const crossoversContinuous = Boolean(
    continueCrossover &&
    openedCrossover &&
    samePoint(continueCrossover.from.point, activeExcursionStart) &&
    samePoint(continueCrossover.to.point, point(filesystemX, continueY)) &&
    samePoint(openedCrossover.from.point, point(filesystemX, transferY)) &&
    samePoint(openedCrossover.to.point, activeExcursionEnd) &&
    savedSpineContains(activeExcursionStart) &&
    savedSpineContains(activeExcursionEnd),
  );
  const passiveGaps = passiveFilesystemPaths.flatMap((path, index) => [
    path.start.y - stationY[filesystemAnchors[index].id],
    stationY[filesystemAnchors[index + 1].id] - path.end.y,
  ]);
  const sameNodeGaps = passiveGaps.length > 0 && passiveGaps.every((gap) => Math.abs(gap - passiveGaps[0]) < 0.01);
  const width = savedX + 300;
  const height = stationY[finalStation.id] + controls.rowHeight / 2 + 68;
  const diagnostics = [
    diagnostic("active-connected", "Connected active graph/network", connected, connected ? "Blue saved spine and filesystem excursion share both switch anchors." : "Active network endpoints do not match the fixture."),
    diagnostic("rail-axes", "Endpoints on rail axes", axes && weld.rightX === savedX, axes ? `filesystemX ${filesystemX}px · savedX ${savedX}px` : "A node or weld is off-axis."),
    diagnostic("uniform-gaps", "Uniform node gaps", sameGaps, `${fmt(gaps[0])}px between station centers`),
    diagnostic("crossover-continuity", "Crossover continuity", crossoversContinuous, "Both elbows share exact Y anchors with their branches."),
    diagnostic("weld-center-axis", "Weld center / axis", weld.centerY === transferY && weld.rightX === savedX, `centerY ${fmt(weld.centerY)} · savedX ${fmt(savedX)}`),
    diagnostic("active-color", "Fixed active color", activePaths.every((path) => path.color === ACTIVE_BLUE), ACTIVE_BLUE),
    diagnostic("node-gaps", "Equal filesystem node gaps", sameNodeGaps, passiveGaps.length > 0 ? `${fmt(passiveGaps[0])}px from each folder center` : "No filesystem segments generated."),
  ];
  return { fixture, width, height, filesystemX, savedX, stationY, stationPoints, transferY, activePaths, activeNetwork, passiveFilesystemPaths, associationPaths, crossovers, weld, filesystemNodeGap: passiveGaps[0] ?? 0, diagnostics };
}

function samePoint(left: RailLabPoint, right: RailLabPoint) {
  return left.x === right.x && left.y === right.y;
}
