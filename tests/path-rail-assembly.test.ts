import { describe, expect, it } from "vitest";
import {
  ASSEMBLY_SOCKETS,
  CRAGMAW_TEMPLATE_RULES,
  DEFAULT_ASSEMBLY_PIECES,
  REFERENCE_ASSEMBLY_PIECES,
  REFERENCE_TEMPLATE_RULES,
  compileRailAssembly,
  nearestCompatibleSocket,
  placePiece,
} from "../app/path-rail-assembly-model";

describe("path rail assembly", () => {
  it("compiles the exact fixture from hooked blocks", () => {
    const compiled = compileRailAssembly(DEFAULT_ASSEMBLY_PIECES);
    expect(compiled.diagnostics.every((diagnostic) => diagnostic.ok)).toBe(true);
    expect(compiled.connections.map((connection) => connection.id)).toContain("link-to-filesystem");
    expect(compiled.connections.map((connection) => connection.id)).toContain("filesystem-to-link");
    expect(compiled.connections.map((connection) => connection.id)).not.toContain("saved-during-excursion");
    expect(compiled.connections.find((connection) => connection.id === "saved-before-excursion")?.d).toBe("M 642 108 L 642 328");
    expect(compiled.connections.find((connection) => connection.id === "link-to-filesystem")?.d).toBe("M 642 328 L 642 430 Q 642 448 624 448 L 312 448");
    expect(compiled.connections.find((connection) => connection.id === "filesystem-stencil")?.d).toBe("M 238 136 L 238 190 M 238 246 L 238 300 M 238 356 L 238 420");
    expect(compiled.connections.find((connection) => connection.id === "association-lost-mine")?.d).toMatch(/L 620 108$/);
    expect(compiled.connections.find((connection) => connection.id === "association-cragmaw")).toBeUndefined();
    expect(compiled.hookedCount).toBe(DEFAULT_ASSEMBLY_PIECES.length);
  });

  it("only offers sockets compatible with the dragged block", () => {
    const folder = DEFAULT_ASSEMBLY_PIECES.find((piece) => piece.kind === "folder")!;
    const savedSocket = ASSEMBLY_SOCKETS.find((socket) => socket.id === "saved-1")!;
    expect(nearestCompatibleSocket(folder, savedSocket.point, DEFAULT_ASSEMBLY_PIECES)).toBeNull();
  });

  it("swaps two saved-note blocks without overlapping sockets", () => {
    const moved = placePiece(DEFAULT_ASSEMBLY_PIECES, "lost-mine", "saved-2", "saved-1");
    expect(moved.find((piece) => piece.id === "lost-mine")?.socketId).toBe("saved-2");
    expect(moved.find((piece) => piece.id === "part-one")?.socketId).toBe("saved-1");
    expect(new Set(moved.map((piece) => piece.socketId)).size).toBe(moved.length);
  });

  it("marks the network incomplete when a switch block is loose", () => {
    const pieces = DEFAULT_ASSEMBLY_PIECES.map((piece) => piece.id === "return" ? { ...piece, socketId: null } : piece);
    const compiled = compileRailAssembly(pieces);
    expect(compiled.connections.map((connection) => connection.id)).not.toContain("filesystem-to-link");
    expect(compiled.diagnostics.find((diagnostic) => diagnostic.id === "switch-pair")?.ok).toBe(false);
  });

  it("moves the departure socket to station 3 for the reference recipe", () => {
    const compiled = compileRailAssembly(REFERENCE_ASSEMBLY_PIECES, REFERENCE_TEMPLATE_RULES);
    const departure = compiled.connections.find((connection) => connection.id === "link-to-filesystem");
    const returnLink = compiled.connections.find((connection) => connection.id === "filesystem-to-link");
    expect(departure?.d).toBe("M 642 328 L 376 328");
    expect(returnLink?.d).toContain("M 238 473 L 238 502 Q 238 520 256 520");
    expect(returnLink?.d).toContain("L 624 520 Q 642 520 642 538 L 642 594");
    expect(compiled.connections.find((connection) => connection.id === "filesystem-stencil")?.d).toBe("M 238 136 L 238 190 M 238 246 L 238 300 M 238 356 L 238 420");
    expect(compiled.connections.map((connection) => connection.id)).not.toContain("saved-during-excursion");
    expect(compiled.connections.find((connection) => connection.id === "association-phandalin")?.d).toBe("M 360 594 L 620 594");
    expect(REFERENCE_TEMPLATE_RULES.hiddenMetadataPieceIds).toContain("town-index");
    expect(compiled.diagnostics.every((diagnostic) => diagnostic.ok)).toBe(true);
  });

  it("recognizes a filesystem file as the current station", () => {
    const pieces = REFERENCE_ASSEMBLY_PIECES.map((piece) => ({
      ...piece,
      current: piece.id === "town-index",
    }));
    const compiled = compileRailAssembly(pieces, REFERENCE_TEMPLATE_RULES);
    expect(compiled.currentPiece?.id).toBe("town-index");
    expect(compiled.currentPiece?.kind).toBe("filesystem-file");
    expect(compiled.visiblePieceIds).not.toContain("phandalin");
    expect(compiled.visiblePieceIds).not.toContain("return");
    expect(compiled.visibleStationCount).toBe(4);
    expect(compiled.connections.find((connection) => connection.id === "link-to-filesystem")?.d).toBe("M 642 328 L 376 328");
    expect(compiled.connections.find((connection) => connection.id === "filesystem-stencil")?.d).toBe("M 238 136 L 238 190 M 238 246 L 238 300 M 238 356 L 238 420");
    expect(compiled.connections.map((connection) => connection.id)).not.toContain("filesystem-to-link");
    expect(compiled.diagnostics.find((diagnostic) => diagnostic.id === "current-station")?.ok).toBe(true);
    expect(compiled.diagnostics.every((diagnostic) => diagnostic.ok)).toBe(true);
  });

  it("accepts a measured departure port so CIF spacing follows rendered copy", () => {
    const compiled = compileRailAssembly(DEFAULT_ASSEMBLY_PIECES, CRAGMAW_TEMPLATE_RULES, { departurePortX: 326.5 });
    expect(compiled.connections.find((connection) => connection.id === "link-to-filesystem")?.d).toBe("M 642 328 L 642 430 Q 642 448 624 448 L 326.5 448");
  });
});
