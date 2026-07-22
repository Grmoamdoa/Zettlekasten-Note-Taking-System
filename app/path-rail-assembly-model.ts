export type AssemblyPoint = { x: number; y: number };
export type AssemblyPieceKind = "saved-note" | "folder" | "filesystem-file" | "continue-switch" | "return-switch";
export type AssemblySocketKind = "saved-station" | "filesystem-station" | "saved-to-filesystem" | "filesystem-to-saved";

export type AssemblySocket = {
  id: string;
  kind: AssemblySocketKind;
  point: AssemblyPoint;
  accepts: AssemblyPieceKind[];
  label: string;
};

export type AssemblyPiece = {
  id: string;
  kind: AssemblyPieceKind;
  label: string;
  meta?: string;
  current?: boolean;
  socketId: string | null;
};

export type AssemblyDiagnostic = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

export type AssemblyConnection = {
  id: string;
  kind: "active-saved" | "active-excursion" | "passive-filesystem" | "association";
  d: string;
};

export type CompiledAssembly = {
  connections: AssemblyConnection[];
  diagnostics: AssemblyDiagnostic[];
  recipe: string[];
  hookedCount: number;
  currentPiece: AssemblyPiece | null;
  visiblePieceIds: string[];
  visibleStationYs: number[];
  visibleStationCount: number;
  visibleSavedLinkCount: number;
  visibleFilesystemCount: number;
};

export type AssemblyTemplateRules = {
  keepSavedRailDuringExcursion: boolean;
  showPassiveFilesystem: boolean;
  showAssociations: boolean;
  showTerminalAssociationAfterReturn: boolean;
  hiddenMetadataPieceIds: string[];
};

export type AssemblyGeometryOverrides = {
  departurePortX?: number;
};

export type AssemblyPreset = {
  id: "cragmaw" | "reference";
  label: string;
  journeyLabel: string;
  pieces: AssemblyPiece[];
  rules: AssemblyTemplateRules;
  passiveLocations: string[];
};

export const ASSEMBLY_STAGE = {
  width: 1000,
  height: 720,
  filesystemX: 238,
  savedX: 642,
  stationY: [108, 218, 328, 448, 594],
  continueY: 448,
  returnY: 520,
  savedNodeRadius: 22,
  filesystemNodeRadius: 25,
  filesystemGlyphSize: 25,
  filesystemRailGap: 28,
} as const;

const { filesystemX, savedX, stationY, continueY, returnY, savedNodeRadius, filesystemNodeRadius, filesystemRailGap } = ASSEMBLY_STAGE;
const switchX = (filesystemX + savedX) / 2;

export const ASSEMBLY_SOCKETS: AssemblySocket[] = [
  { id: "saved-1", kind: "saved-station", point: { x: savedX, y: stationY[0] }, accepts: ["saved-note"], label: "Saved rail · station 1" },
  { id: "saved-2", kind: "saved-station", point: { x: savedX, y: stationY[1] }, accepts: ["saved-note"], label: "Saved rail · station 2" },
  { id: "saved-3", kind: "saved-station", point: { x: savedX, y: stationY[2] }, accepts: ["saved-note"], label: "Saved rail · station 3" },
  { id: "filesystem-4", kind: "filesystem-station", point: { x: filesystemX, y: stationY[3] }, accepts: ["folder", "filesystem-file"], label: "Filesystem rail · station 4" },
  { id: "saved-5", kind: "saved-station", point: { x: savedX, y: stationY[4] }, accepts: ["saved-note"], label: "Saved rail · station 5" },
  { id: "continue-switch-3", kind: "saved-to-filesystem", point: { x: switchX, y: stationY[2] }, accepts: ["continue-switch"], label: "Saved → filesystem switch · station 3" },
  { id: "continue-switch-4", kind: "saved-to-filesystem", point: { x: switchX, y: continueY }, accepts: ["continue-switch"], label: "Saved → filesystem switch · station 4" },
  { id: "return-switch", kind: "filesystem-to-saved", point: { x: switchX, y: returnY }, accepts: ["return-switch"], label: "Filesystem → saved switch" },
];

export const DEFAULT_ASSEMBLY_PIECES: AssemblyPiece[] = [
  { id: "lost-mine", kind: "saved-note", label: "Lost Mine of Phandelver · Page 1", meta: "DnD · Page 1", socketId: "saved-1" },
  { id: "part-one", kind: "saved-note", label: "Part 1 Goblin Arrows · Page 1", meta: "New Notes · Page 1", socketId: "saved-2" },
  { id: "phandalin", kind: "saved-note", label: "Phandalin · Page 1", meta: "New Notes · Page 1", socketId: "saved-3" },
  { id: "dnd-folder", kind: "folder", label: "DnD", meta: "Folder", socketId: "filesystem-4" },
  { id: "cragmaw", kind: "saved-note", label: "Cragmaw tribe · Page 1", meta: "DnD · Page 1", current: true, socketId: "saved-5" },
  { id: "continue", kind: "continue-switch", label: "Continue in folder", socketId: "continue-switch-4" },
  { id: "return", kind: "return-switch", label: "Opened in folder", socketId: "return-switch" },
];

export const REFERENCE_ASSEMBLY_PIECES: AssemblyPiece[] = [
  { id: "lost-mine", kind: "saved-note", label: "Lost Mine of Phandelver", meta: "DnD · Page 1", socketId: "saved-1" },
  { id: "part-one", kind: "saved-note", label: "Part 1 Goblin Arrows", meta: "New Notes · Page 1", socketId: "saved-2" },
  { id: "sword-coast", kind: "saved-note", label: "Sword Coast", meta: "DnD · Folder", socketId: "saved-3" },
  { id: "town-index", kind: "filesystem-file", label: "Town Index", meta: "Sword Coast · Page", socketId: "filesystem-4" },
  { id: "phandalin", kind: "saved-note", label: "Phandalin · Page 1", meta: "New Notes · Page 1", current: true, socketId: "saved-5" },
  { id: "continue", kind: "continue-switch", label: "Continue in folder", socketId: "continue-switch-3" },
  { id: "return", kind: "return-switch", label: "Follow saved link", socketId: "return-switch" },
];

export const CRAGMAW_TEMPLATE_RULES: AssemblyTemplateRules = {
  keepSavedRailDuringExcursion: false,
  showPassiveFilesystem: true,
  showAssociations: true,
  showTerminalAssociationAfterReturn: false,
  hiddenMetadataPieceIds: ["dnd-folder"],
};

export const REFERENCE_TEMPLATE_RULES: AssemblyTemplateRules = {
  keepSavedRailDuringExcursion: false,
  showPassiveFilesystem: true,
  showAssociations: true,
  showTerminalAssociationAfterReturn: true,
  hiddenMetadataPieceIds: ["town-index"],
};

export const ASSEMBLY_PRESETS: AssemblyPreset[] = [
  { id: "cragmaw", label: "Cragmaw test trace", journeyLabel: "Cragmaw tribe", pieces: DEFAULT_ASSEMBLY_PIECES, rules: CRAGMAW_TEMPLATE_RULES, passiveLocations: ["DnD", "New Notes", "New Notes", "", ""] },
  { id: "reference", label: "Town Index reference", journeyLabel: "Phandalin", pieces: REFERENCE_ASSEMBLY_PIECES, rules: REFERENCE_TEMPLATE_RULES, passiveLocations: ["DnD", "New Notes", "Sword Coast", "", "New Notes"] },
];

export const LOOSE_PIECE_POINTS: Record<string, AssemblyPoint> = {
  "lost-mine": { x: 706, y: 100 },
  "part-one": { x: 706, y: 190 },
  phandalin: { x: 706, y: 280 },
  "dnd-folder": { x: 130, y: 390 },
  "town-index": { x: 130, y: 390 },
  "sword-coast": { x: 706, y: 280 },
  cragmaw: { x: 706, y: 370 },
  continue: { x: switchX, y: 620 },
  return: { x: switchX, y: 674 },
};

const pointDistance = (left: AssemblyPoint, right: AssemblyPoint) => Math.hypot(left.x - right.x, left.y - right.y);
const socketFor = (id: string | null) => ASSEMBLY_SOCKETS.find((socket) => socket.id === id);

export function socketAccepts(socket: AssemblySocket, piece: AssemblyPiece) {
  return socket.accepts.includes(piece.kind);
}

export function nearestCompatibleSocket(piece: AssemblyPiece, point: AssemblyPoint, pieces: AssemblyPiece[], radius = 72) {
  return ASSEMBLY_SOCKETS
    .filter((socket) => socketAccepts(socket, piece))
    .map((socket) => ({ socket, distance: pointDistance(socket.point, point), occupant: pieces.find((candidate) => candidate.id !== piece.id && candidate.socketId === socket.id) }))
    .filter((candidate) => candidate.distance <= radius && (!candidate.occupant || candidate.occupant.kind === piece.kind))
    .sort((left, right) => left.distance - right.distance)[0]?.socket ?? null;
}

export function placePiece(pieces: AssemblyPiece[], pieceId: string, socketId: string, originSocketId: string | null) {
  const piece = pieces.find((candidate) => candidate.id === pieceId);
  const socket = ASSEMBLY_SOCKETS.find((candidate) => candidate.id === socketId);
  if (!piece || !socket || !socketAccepts(socket, piece)) return pieces;
  const occupant = pieces.find((candidate) => candidate.id !== pieceId && candidate.socketId === socketId);
  const origin = socketFor(originSocketId);
  const occupantCanSwap = !occupant || Boolean(origin && socketAccepts(origin, occupant));
  if (!occupantCanSwap) return pieces;
  return pieces.map((candidate) => {
    if (candidate.id === pieceId) return { ...candidate, socketId };
    if (candidate.id === occupant?.id) return { ...candidate, socketId: originSocketId };
    return candidate;
  });
}

const line = (x1: number, y1: number, x2: number, y2: number) => `M ${x1} ${y1} L ${x2} ${y2}`;
const filesystemCopyExitX = (label: string) => Math.min(savedX - 64, filesystemX + 50 + label.length * 8);
const verticalLineWithNodeGaps = (x: number, startY: number, endY: number, centers: number[], gap: number) => {
  const commands: string[] = [];
  let cursor = startY;
  for (const center of [...new Set(centers)].filter((value) => value >= startY && value <= endY).sort((left, right) => left - right)) {
    const gapTop = Math.max(startY, center - gap);
    const gapBottom = Math.min(endY, center + gap);
    if (gapTop > cursor) commands.push(line(x, cursor, x, gapTop));
    cursor = Math.max(cursor, gapBottom);
  }
  if (cursor < endY) commands.push(line(x, cursor, x, endY));
  return commands.join(" ");
};

export function compileRailAssembly(pieces: AssemblyPiece[], rules: AssemblyTemplateRules = CRAGMAW_TEMPLATE_RULES, geometry: AssemblyGeometryOverrides = {}): CompiledAssembly {
  const currentPieces = pieces.filter((piece) => piece.current);
  const currentPiece = currentPieces.length === 1 ? currentPieces[0] : null;
  const currentSocket = socketFor(currentPiece?.socketId ?? null);
  const currentY = currentSocket?.point.y;
  const returnRequired = Boolean(currentY !== undefined && currentY > returnY || currentSocket?.kind === "saved-station" && currentY === stationY[4]);
  const visiblePieces = currentY === undefined ? pieces : pieces.filter((piece) => {
    const socket = socketFor(piece.socketId);
    return !socket || socket.point.y <= currentY;
  });
  const visiblePieceIds = visiblePieces.map((piece) => piece.id);
  const visibleStationEntries = visiblePieces
    .map((piece) => ({ piece, socket: socketFor(piece.socketId) }))
    .filter((entry): entry is { piece: AssemblyPiece; socket: AssemblySocket } => Boolean(entry.socket && (entry.socket.kind === "saved-station" || entry.socket.kind === "filesystem-station")));
  const visibleStationYs = [...new Set(visibleStationEntries.map((entry) => entry.socket.point.y))].sort((left, right) => left - right);
  const visibleSavedNotes = visibleStationEntries.filter((entry) => entry.piece.kind === "saved-note").length;
  const visibleFilesystemCount = visibleStationEntries.filter((entry) => entry.piece.kind === "folder" || entry.piece.kind === "filesystem-file").length;
  const hooked = visiblePieces.filter((piece) => piece.socketId);
  const occupied = new Map(hooked.map((piece) => [piece.socketId as string, piece]));
  const savedPieces = hooked
    .map((piece) => ({ piece, socket: socketFor(piece.socketId) }))
    .filter((entry): entry is { piece: AssemblyPiece; socket: AssemblySocket } => entry.piece.kind === "saved-note" && entry.socket?.kind === "saved-station")
    .sort((left, right) => left.socket.point.y - right.socket.point.y);
  const connections: AssemblyConnection[] = [];

  const filesystemEntry = hooked
    .map((piece) => ({ piece, socket: socketFor(piece.socketId) }))
    .find((entry) => (entry.piece.kind === "folder" || entry.piece.kind === "filesystem-file") && entry.socket?.kind === "filesystem-station");
  const continueEntry = hooked
    .map((piece) => ({ piece, socket: socketFor(piece.socketId) }))
    .find((entry) => entry.piece.kind === "continue-switch" && entry.socket?.kind === "saved-to-filesystem");
  const activeContinueY = continueEntry?.socket?.point.y ?? continueY;
  const continueHooked = Boolean(continueEntry?.socket);
  const returnHooked = occupied.has("return-switch");
  const firstSavedY = savedPieces[0]?.socket.point.y;
  const lastSavedY = savedPieces.at(-1)?.socket.point.y;
  const departureSourceY = savedPieces.filter(({ socket }) => socket.point.y <= activeContinueY).at(-1)?.socket.point.y;
  const departureRadius = 18;
  const hasDepartureDrop = departureSourceY !== undefined && activeContinueY - departureSourceY >= departureRadius * 2;
  const departureLocationLabel = filesystemEntry?.socket?.point.y === activeContinueY
    ? filesystemEntry.piece.label
    : filesystemEntry?.piece.meta?.split(" · ")[0] ?? filesystemEntry?.piece.label ?? "Folder";
  const departureDestinationX = geometry.departurePortX ?? (rules.showAssociations || filesystemEntry?.socket?.point.y === activeContinueY
    ? filesystemCopyExitX(departureLocationLabel)
    : filesystemX);
  const departurePath = hasDepartureDrop
    ? `M ${savedX} ${departureSourceY} L ${savedX} ${activeContinueY - departureRadius} Q ${savedX} ${activeContinueY} ${savedX - departureRadius} ${activeContinueY} L ${departureDestinationX} ${activeContinueY}`
    : line(savedX, activeContinueY, departureDestinationX, activeContinueY);
  if (rules.showPassiveFilesystem && filesystemEntry?.socket) {
    const passiveNodeYs = rules.showAssociations
      ? savedPieces.filter(({ socket }) => socket.point.y <= activeContinueY).map(({ socket }) => socket.point.y)
      : [];
    const d = verticalLineWithNodeGaps(filesystemX, stationY[0], filesystemEntry.socket.point.y, [...passiveNodeYs, filesystemEntry.socket.point.y], filesystemRailGap);
    if (d) connections.push({ id: "filesystem-stencil", kind: "passive-filesystem", d });
  }
  if (firstSavedY !== undefined && lastSavedY !== undefined) {
    if (continueHooked && returnHooked) {
      if (departureSourceY !== undefined && firstSavedY < departureSourceY) connections.push({ id: "saved-before-excursion", kind: "active-saved", d: line(savedX, firstSavedY, savedX, departureSourceY) });
      if (rules.keepSavedRailDuringExcursion) connections.push({ id: "saved-during-excursion", kind: "active-saved", d: line(savedX, activeContinueY, savedX, returnY) });
    } else if (savedPieces.length > 1) {
      connections.push({ id: "saved-spine", kind: "active-saved", d: line(savedX, firstSavedY, savedX, lastSavedY) });
    }
  }
  if (continueHooked && returnHooked) {
    const returnRadius = 18;
    const returnDestinationY = lastSavedY ?? returnY;
    const filesystemDepartureY = filesystemEntry?.socket ? filesystemEntry.socket.point.y + filesystemNodeRadius : returnY;
    connections.push({
      id: "link-to-filesystem",
      kind: "active-excursion",
      d: departurePath,
    });
    connections.push({
      id: "filesystem-to-link",
      kind: "active-excursion",
      d: returnDestinationY > returnY
        ? `M ${filesystemX} ${filesystemDepartureY} L ${filesystemX} ${returnY - returnRadius} Q ${filesystemX} ${returnY} ${filesystemX + returnRadius} ${returnY} L ${savedX - returnRadius} ${returnY} Q ${savedX} ${returnY} ${savedX} ${returnY + returnRadius} L ${savedX} ${returnDestinationY}`
        : line(filesystemX, returnY, savedX, returnY),
    });
  } else {
    if (continueHooked) {
      connections.push({ id: "link-to-filesystem", kind: "active-excursion", d: departurePath });
    }
    if (returnHooked) connections.push({ id: "filesystem-to-link", kind: "active-excursion", d: line(filesystemX, returnY, savedX, returnY) });
  }

  if (rules.showAssociations) {
    for (const entry of savedPieces.filter(({ socket }) => socket.point.y < activeContinueY || rules.showTerminalAssociationAfterReturn && socket.point.y > returnY)) {
      const locationLabel = entry.piece.meta?.split(" · ")[0] ?? "Folder";
      const copySafeStartX = filesystemCopyExitX(locationLabel);
      connections.push({ id: `association-${entry.piece.id}`, kind: "association", d: line(copySafeStartX, entry.socket.point.y, savedX - savedNodeRadius, entry.socket.point.y) });
    }
  }

  const socketIds = hooked.map((piece) => piece.socketId as string);
  const uniqueSockets = new Set(socketIds);
  const compatible = hooked.every((piece) => {
    const socket = socketFor(piece.socketId);
    return Boolean(socket && socketAccepts(socket, piece));
  });
  const allHooked = hooked.length === visiblePieces.length;
  const switchesComplete = continueHooked && (!returnRequired || returnHooked);
  const currentIsStation = Boolean(currentPiece && (currentPiece.kind === "saved-note" || currentPiece.kind === "folder" || currentPiece.kind === "filesystem-file"));
  const firstSaved = savedPieces[0];
  const lastSaved = savedPieces.at(-1);
  const networkAnchored = returnRequired
    ? Boolean(switchesComplete && connections.some((connection) => connection.id === "saved-before-excursion") && connections.some((connection) => connection.id === "link-to-filesystem") && connections.some((connection) => connection.id === "filesystem-to-link") && firstSaved && lastSaved && firstSaved.socket.point.y <= activeContinueY && lastSaved.socket.point.y >= returnY)
    : Boolean(continueHooked && connections.some((connection) => connection.id === "link-to-filesystem") && currentSocket?.kind === "filesystem-station");
  const diagnostics: AssemblyDiagnostic[] = [
    { id: "all-hooked", label: "All rendered blocks hooked", ok: allHooked, detail: `${hooked.length} of ${visiblePieces.length} route-prefix blocks occupy stencil sockets.` },
    { id: "typed-ports", label: "Typed sockets valid", ok: compatible, detail: compatible ? "Every block is attached to a compatible socket type." : "A block is attached to an incompatible socket." },
    { id: "unique-sockets", label: "One block per socket", ok: uniqueSockets.size === socketIds.length, detail: uniqueSockets.size === socketIds.length ? "No stencil socket has competing blocks." : "Two blocks claim the same socket." },
    { id: "switch-pair", label: "Switch sequence complete", ok: switchesComplete, detail: switchesComplete ? returnRequired ? "The filesystem excursion has departure and return blocks." : "The route ends in the filesystem, so only the departure switch is rendered." : "The visible route prefix is missing a required switch." },
    { id: "network-anchors", label: "Network shares exact anchors", ok: networkAnchored, detail: networkAnchored ? "Switch endpoints are generated from the same rail-axis sockets." : "The active network is not yet anchored at both switches." },
    { id: "current-station", label: "Current station typed", ok: currentIsStation, detail: currentPiece ? `${currentPiece.label} · ${currentPiece.kind}` : "Exactly one note, folder, or file must be Current." },
  ];

  const recipe = ASSEMBLY_SOCKETS.filter((socket) => socket.point.y <= (currentY ?? Number.POSITIVE_INFINITY) && (socket.kind !== "saved-to-filesystem" || occupied.has(socket.id))).map((socket) => {
    const piece = occupied.get(socket.id);
    return `${socket.label}: ${piece ? piece.label : "empty"}`;
  });

  return {
    connections,
    diagnostics,
    recipe,
    hookedCount: hooked.length,
    currentPiece,
    visiblePieceIds,
    visibleStationYs,
    visibleStationCount: visibleStationEntries.length,
    visibleSavedLinkCount: Math.max(0, visibleSavedNotes - 1),
    visibleFilesystemCount,
  };
}
