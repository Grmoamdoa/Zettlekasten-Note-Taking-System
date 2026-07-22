"use client";

import { Bug, CheckCircle2, File, Folder, GripVertical, Link2, Magnet, RotateCcw, TriangleAlert, Unplug } from "lucide-react";
import { CSSProperties, PointerEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ASSEMBLY_SOCKETS,
  ASSEMBLY_PRESETS,
  ASSEMBLY_STAGE,
  AssemblyPiece,
  AssemblyPoint,
  AssemblyTemplateRules,
  DEFAULT_ASSEMBLY_PIECES,
  LOOSE_PIECE_POINTS,
  compileRailAssembly,
  nearestCompatibleSocket,
  placePiece,
} from "../../path-rail-assembly-model";

type DragState = {
  pieceId: string;
  originSocketId: string | null;
  point: AssemblyPoint;
  offset: AssemblyPoint;
};

const socketById = (socketId: string | null) => ASSEMBLY_SOCKETS.find((socket) => socket.id === socketId);
const looseLayoutFor = (pieces: AssemblyPiece[]) => {
  let savedIndex = 0;
  let switchIndex = 0;
  return Object.fromEntries(pieces.map((piece) => {
    if (piece.kind === "saved-note") return [piece.id, { x: 706, y: 100 + savedIndex++ * 90 }];
    if (piece.kind === "folder" || piece.kind === "filesystem-file") return [piece.id, { x: 130, y: 390 }];
    return [piece.id, { x: (ASSEMBLY_STAGE.filesystemX + ASSEMBLY_STAGE.savedX) / 2, y: 620 + switchIndex++ * 54 }];
  })) as Record<string, AssemblyPoint>;
};

function PieceSkin({ piece, dragging, showSockets, showMetadata, onPointerDown, onPointerMove, onPointerUp, point }: {
  piece: AssemblyPiece;
  dragging: boolean;
  showSockets: boolean;
  showMetadata: boolean;
  point: AssemblyPoint;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
}) {
  const handlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
  if (piece.kind === "saved-note") {
    return <div {...handlers} className={`rail-assembly-piece saved-note ${piece.current ? "is-current" : ""} ${dragging ? "is-dragging" : ""}`} style={{ left: point.x - ASSEMBLY_STAGE.savedNodeRadius, top: point.y - ASSEMBLY_STAGE.savedNodeRadius }} data-piece-id={piece.id} data-piece-kind={piece.kind}>
      <span className="rail-assembly-grip" aria-hidden="true"><GripVertical size={13} /></span>
      <span className="rail-assembly-note-node"><Link2 size={ASSEMBLY_STAGE.savedNodeRadius - 4} /></span>
      <span className="rail-assembly-copy"><strong>{piece.label}</strong>{piece.current && <em>Current</em>}</span>
      {(showSockets || dragging) && <span className="rail-assembly-piece-port" aria-hidden="true" />}
    </div>;
  }
  if (piece.kind === "folder" || piece.kind === "filesystem-file") {
    const isFile = piece.kind === "filesystem-file";
    return <div {...handlers} className={`rail-assembly-piece filesystem-piece ${isFile ? "file-piece" : "folder-piece"} ${piece.current ? "is-current" : ""} ${dragging ? "is-dragging" : ""}`} style={{ left: point.x - ASSEMBLY_STAGE.filesystemNodeRadius, top: point.y - 29 }} data-piece-id={piece.id} data-piece-kind={piece.kind} data-current={piece.current ? "true" : undefined}>
      <span className="rail-assembly-grip" aria-hidden="true"><GripVertical size={13} /></span>
      <span className="rail-assembly-folder-node">{isFile ? <File size={ASSEMBLY_STAGE.filesystemGlyphSize} /> : <Folder size={ASSEMBLY_STAGE.filesystemGlyphSize} />}</span>
      <span className="rail-assembly-copy"><strong>{piece.label}</strong>{showMetadata && piece.meta && <small>{piece.meta}</small>}{piece.current && <em>Current</em>}</span>
      {(showSockets || dragging) && <span className="rail-assembly-piece-port" aria-hidden="true" />}
    </div>;
  }
  const isReturn = piece.kind === "return-switch";
  return <div {...handlers} className={`rail-assembly-piece switch-piece ${isReturn ? "is-return" : "is-continue"} ${dragging ? "is-dragging" : ""}`} style={{ left: ASSEMBLY_STAGE.filesystemX, top: point.y - 18, width: ASSEMBLY_STAGE.savedX - ASSEMBLY_STAGE.filesystemX }} data-piece-id={piece.id} data-piece-kind={piece.kind}>
    <span className="rail-assembly-switch-pill">{isReturn ? <Folder size={14} /> : <Link2 size={14} />}<strong>{piece.label}</strong><GripVertical size={13} /></span>
    {(showSockets || dragging) && <><span className="rail-assembly-switch-port is-left" aria-hidden="true" /><span className="rail-assembly-switch-port is-right" aria-hidden="true" /></>}
  </div>;
}

export function PathRailAssembly() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [presetId, setPresetId] = useState<(typeof ASSEMBLY_PRESETS)[number]["id"]>("cragmaw");
  const preset = ASSEMBLY_PRESETS.find((candidate) => candidate.id === presetId) ?? ASSEMBLY_PRESETS[0];
  const [pieces, setPieces] = useState<AssemblyPiece[]>(DEFAULT_ASSEMBLY_PIECES.map((piece) => ({ ...piece })));
  const [rules, setRules] = useState<AssemblyTemplateRules>({ ...preset.rules, hiddenMetadataPieceIds: [...preset.rules.hiddenMetadataPieceIds] });
  const [loosePoints, setLoosePoints] = useState<Record<string, AssemblyPoint>>(LOOSE_PIECE_POINTS);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [showSockets, setShowSockets] = useState(false);
  const [departurePortX, setDeparturePortX] = useState<number>();
  const compiled = useMemo(() => compileRailAssembly(pieces, rules, { departurePortX }), [departurePortX, pieces, rules]);
  const revealSockets = showSockets || Boolean(drag);

  const pointForPiece = (piece: AssemblyPiece) => drag?.pieceId === piece.id ? drag.point : socketById(piece.socketId)?.point ?? loosePoints[piece.id] ?? { x: 80, y: 80 };
  const canvasPoint = (event: PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : { x: event.clientX, y: event.clientY };
  };

  const beginDrag = (piece: AssemblyPiece, event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = canvasPoint(event);
    const current = pointForPiece(piece);
    setDrag({ pieceId: piece.id, originSocketId: piece.socketId, point: current, offset: { x: pointer.x - current.x, y: pointer.y - current.y } });
    setPieces((currentPieces) => currentPieces.map((candidate) => candidate.id === piece.id ? { ...candidate, socketId: null } : candidate));
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const pointer = canvasPoint(event);
    setDrag((current) => current ? { ...current, point: { x: pointer.x - current.offset.x, y: pointer.y - current.offset.y } } : null);
  };

  const endDrag = (piece: AssemblyPiece, event: PointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pieceId !== piece.id) return;
    const dropped = nearestCompatibleSocket(piece, drag.point, pieces, piece.kind.includes("switch") ? 90 : 76);
    if (dropped) {
      setPieces((current) => placePiece(current, piece.id, dropped.id, drag.originSocketId));
    } else if (drag.originSocketId) {
      setPieces((current) => placePiece(current, piece.id, drag.originSocketId as string, null));
    } else {
      setLoosePoints((current) => ({ ...current, [piece.id]: drag.point }));
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDrag(null);
  };

  const reset = () => {
    setPieces(preset.pieces.map((piece) => ({ ...piece })));
    setRules({ ...preset.rules, hiddenMetadataPieceIds: [...preset.rules.hiddenMetadataPieceIds] });
    setLoosePoints({ ...LOOSE_PIECE_POINTS });
    setDrag(null);
  };

  const unhook = () => {
    setPieces((current) => current.map((piece) => ({ ...piece, socketId: null })));
    setLoosePoints(looseLayoutFor(pieces));
    setDrag(null);
  };

  const selectPreset = (nextId: (typeof ASSEMBLY_PRESETS)[number]["id"]) => {
    const nextPreset = ASSEMBLY_PRESETS.find((candidate) => candidate.id === nextId) ?? ASSEMBLY_PRESETS[0];
    setPresetId(nextPreset.id);
    setPieces(nextPreset.pieces.map((piece) => ({ ...piece })));
    setRules({ ...nextPreset.rules, hiddenMetadataPieceIds: [...nextPreset.rules.hiddenMetadataPieceIds] });
    setLoosePoints(looseLayoutFor(nextPreset.pieces));
    setDrag(null);
  };

  const setRule = <Key extends keyof Omit<AssemblyTemplateRules, "hiddenMetadataPieceIds">>(key: Key, value: AssemblyTemplateRules[Key]) => setRules((current) => ({ ...current, [key]: value }));
  const setMetadataVisible = (pieceId: string, visible: boolean) => setRules((current) => ({ ...current, hiddenMetadataPieceIds: visible ? current.hiddenMetadataPieceIds.filter((id) => id !== pieceId) : [...new Set([...current.hiddenMetadataPieceIds, pieceId])] }));
  const setCurrentPiece = (pieceId: string) => setPieces((current) => current.map((piece) => ({ ...piece, current: piece.id === pieceId })));
  const stationPieces = pieces.filter((piece) => piece.kind === "saved-note" || piece.kind === "folder" || piece.kind === "filesystem-file");
  const currentJourneyLabel = compiled.currentPiece?.label.replace(/ · Page \d+$/, "") ?? preset.journeyLabel;
  const visiblePieceIds = new Set(compiled.visiblePieceIds);
  const visibleCutoffY = compiled.visibleStationYs.at(-1) ?? ASSEMBLY_STAGE.stationY[0];

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measureDeparturePort = () => {
      const label = canvas.querySelector<HTMLElement>(".filesystem-piece .rail-assembly-copy strong");
      if (!label) {
        setDeparturePortX(undefined);
        return;
      }
      const nextPortX = label.getBoundingClientRect().right - canvas.getBoundingClientRect().left + 12;
      setDeparturePortX((current) => current !== undefined && Math.abs(current - nextPortX) < .25 ? current : nextPortX);
    };
    measureDeparturePort();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measureDeparturePort);
    observer?.observe(canvas);
    return () => observer?.disconnect();
  }, [pieces, presetId]);

  return <main className="rail-assembly-root">
    <header className="rail-assembly-header">
      <div><span>Developer assembly sandbox</span><h1>Hook the path together</h1><p>Move real UI blocks onto typed sockets. The rail network is generated from the assembly.</p></div>
      <div className="rail-assembly-header-mark"><Magnet size={17} />Snap-to-stencil</div>
    </header>
    <div className="rail-assembly-layout">
      <section className="rail-assembly-card rail-assembly-board-card" aria-labelledby="rail-assembly-board-title">
        <div className="rail-assembly-reference-title">
          <div><span>Current path</span><h2 id="rail-assembly-board-title">Journey to {currentJourneyLabel}</h2></div>
          <Magnet size={24} aria-label="Assembly mode" />
        </div>
        <div className="rail-assembly-reference-route">
          <label className="rail-assembly-preset-select"><span className="sr-only">Assembly fixture</span><select aria-label="Assembly fixture" value={presetId} onChange={(event) => selectPreset(event.target.value as (typeof ASSEMBLY_PRESETS)[number]["id"])}>{ASSEMBLY_PRESETS.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}</select></label>
          <strong>Assembly sandbox <span>›</span></strong>
        </div>
        <div className="rail-assembly-dev-toolbar">
          <p>Drag any UI block off its hook, then move it near a compatible glowing socket.</p>
          <div className="rail-assembly-actions"><button type="button" onClick={unhook}><Unplug size={14} />Pull pieces loose</button><button type="button" onClick={reset}><RotateCcw size={14} />Reset journey</button></div>
        </div>
        <div className="rail-assembly-canvas-scroll">
          <div ref={canvasRef} className={`rail-assembly-canvas ${drag ? "is-dragging" : ""}`} style={{ width: ASSEMBLY_STAGE.width, height: ASSEMBLY_STAGE.height, "--rail-assembly-saved-node-size": `${ASSEMBLY_STAGE.savedNodeRadius * 2}px`, "--rail-assembly-filesystem-node-size": `${ASSEMBLY_STAGE.filesystemNodeRadius * 2}px`, "--rail-assembly-filesystem-glyph-inset": `${ASSEMBLY_STAGE.filesystemNodeRadius - ASSEMBLY_STAGE.filesystemGlyphSize / 2}px` } as CSSProperties}>
            <svg className="rail-assembly-tracks" viewBox={`0 0 ${ASSEMBLY_STAGE.width} ${ASSEMBLY_STAGE.height}`} aria-label="Two-rail path assembly stencil">
              <text className="rail-assembly-rail-title" x={ASSEMBLY_STAGE.filesystemX - 26} y="42">FILESYSTEM</text>
              <text className="rail-assembly-rail-title is-saved" x={ASSEMBLY_STAGE.savedX - 30} y="42">SAVED LINKS</text>
              {revealSockets && <><line className="rail-assembly-stencil-line" x1={ASSEMBLY_STAGE.filesystemX} x2={ASSEMBLY_STAGE.filesystemX} y1="72" y2={visibleCutoffY} /><line className="rail-assembly-stencil-line is-saved" x1={ASSEMBLY_STAGE.savedX} x2={ASSEMBLY_STAGE.savedX} y1="72" y2={visibleCutoffY} /></>}
              {ASSEMBLY_STAGE.stationY.filter((y) => compiled.visibleStationYs.includes(y)).map((y) => <g className="rail-assembly-step-marker" key={y}><circle cx="58" cy={y} r="18" /><text x="58" y={y + 5}>{ASSEMBLY_STAGE.stationY.indexOf(y) + 1}</text></g>)}
              {revealSockets && ASSEMBLY_SOCKETS.filter((socket) => socket.point.y <= visibleCutoffY).map((socket) => <g key={socket.id} data-socket-id={socket.id} data-socket-kind={socket.kind}>
                <circle className={`rail-assembly-socket ${socket.accepts.some((kind) => kind.includes("switch")) ? "is-switch" : ""}`} cx={socket.point.x} cy={socket.point.y} r={socket.accepts.some((kind) => kind.includes("switch")) ? 10 : 13} />
                <text className="rail-assembly-socket-label" x={socket.point.x + 17} y={socket.point.y - 15}>{socket.label}</text>
              </g>)}
              {compiled.connections.filter((connection) => connection.kind !== "association").map((connection) => <path key={connection.id} data-connection-id={connection.id} data-connection-kind={connection.kind} className={`rail-assembly-connection ${connection.kind}`} d={connection.d} />)}
            </svg>
            {rules.showAssociations && preset.passiveLocations.map((label, index) => ({ label, y: ASSEMBLY_STAGE.stationY[index] })).filter((entry) => entry.label && entry.y <= visibleCutoffY).map((entry, index) => {
              const associatedPiece = pieces.find((piece) => piece.kind === "saved-note" && socketById(piece.socketId)?.point.y === entry.y);
              const associationId = associatedPiece ? `association-${associatedPiece.id}` : undefined;
              const associationVisible = compiled.connections.some((connection) => connection.id === associationId);
              return <div className="rail-assembly-passive-folder" key={`${entry.label}-${index}`} style={{ left: ASSEMBLY_STAGE.filesystemX - ASSEMBLY_STAGE.filesystemNodeRadius, top: entry.y - ASSEMBLY_STAGE.filesystemNodeRadius, width: ASSEMBLY_STAGE.savedX - ASSEMBLY_STAGE.savedNodeRadius - (ASSEMBLY_STAGE.filesystemX - ASSEMBLY_STAGE.filesystemNodeRadius) }} aria-hidden="true"><span><Folder size={24} /></span><strong>{entry.label}</strong>{associationVisible && <i className="rail-assembly-association-line" data-connection-id={associationId} />}</div>;
            })}
            {pieces.filter((piece) => visiblePieceIds.has(piece.id)).map((piece) => <PieceSkin key={piece.id} piece={piece} point={pointForPiece(piece)} dragging={drag?.pieceId === piece.id} showSockets={revealSockets} showMetadata={!rules.hiddenMetadataPieceIds.includes(piece.id)} onPointerDown={(event) => beginDrag(piece, event)} onPointerMove={moveDrag} onPointerUp={(event) => endDrag(piece, event)} />)}
          </div>
        </div>
        <footer className="rail-assembly-board-footer"><span><strong>{compiled.visibleStationCount} stations</strong> · {compiled.visibleSavedLinkCount} saved links · {compiled.visibleFilesystemCount} folder/file step{compiled.visibleFilesystemCount === 1 ? "" : "s"}</span><label><input type="checkbox" checked={showSockets} onChange={(event) => setShowSockets(event.target.checked)} /><Bug size={14} />Show assembly sockets ({compiled.hookedCount}/{compiled.visiblePieceIds.length})</label></footer>
      </section>
      <aside className="rail-assembly-sidebar" aria-label="Assembly diagnostics and recipe">
        <section className="rail-assembly-card">
          <div className="rail-assembly-card-heading compact"><div><span>Template rules</span><h2>Decide what gets rendered</h2></div></div>
          <div className="rail-assembly-template-rules">
            <label className="rail-assembly-current-rule"><span><strong>Current station</strong><small>Current may be a saved note, folder, or filesystem file.</small></span><select aria-label="Current station" value={compiled.currentPiece?.id ?? ""} onChange={(event) => setCurrentPiece(event.target.value)}>{stationPieces.map((piece) => <option key={piece.id} value={piece.id}>{piece.label}</option>)}</select></label>
            <label><input type="checkbox" checked={rules.keepSavedRailDuringExcursion} onChange={(event) => setRule("keepSavedRailDuringExcursion", event.target.checked)} /><span><strong>Saved rail while off-rail</strong><small>Leave off to make the path weave through the filesystem.</small></span></label>
            <label><input type="checkbox" checked={rules.showPassiveFilesystem} onChange={(event) => setRule("showPassiveFilesystem", event.target.checked)} /><span><strong>Passive filesystem rail</strong><small>Neutral structural context behind the active route.</small></span></label>
            <label><input type="checkbox" checked={rules.showAssociations} onChange={(event) => setRule("showAssociations", event.target.checked)} /><span><strong>Dotted folder associations</strong><small>Show filesystem homes for saved-link notes.</small></span></label>
          </div>
          <div className="rail-assembly-meta-rules"><strong>Secondary text by folder/file block</strong>{pieces.filter((piece) => piece.meta && piece.kind !== "saved-note").map((piece) => <label key={piece.id}><input type="checkbox" checked={!rules.hiddenMetadataPieceIds.includes(piece.id)} onChange={(event) => setMetadataVisible(piece.id, event.target.checked)} /><span>{piece.label}</span></label>)}</div>
        </section>
        <section className="rail-assembly-card">
          <div className="rail-assembly-card-heading compact"><div><span>Mechanical contract</span><h2>Assembly diagnostics</h2></div><b className={compiled.diagnostics.every((item) => item.ok) ? "is-pass" : "is-incomplete"}>{compiled.diagnostics.every((item) => item.ok) ? "PASS" : "INCOMPLETE"}</b></div>
          <div className="rail-assembly-diagnostics">{compiled.diagnostics.map((item) => <div key={item.id} className={item.ok ? "is-pass" : "is-incomplete"}>{item.ok ? <CheckCircle2 size={16} /> : <TriangleAlert size={16} />}<span><strong>{item.label}</strong><small>{item.detail}</small></span></div>)}</div>
        </section>
        <section className="rail-assembly-card">
          <div className="rail-assembly-card-heading compact"><div><span>Serialized result</span><h2>Live assembly recipe</h2></div></div>
          <ol className="rail-assembly-recipe">{compiled.recipe.map((line) => <li key={line}>{line}</li>)}</ol>
        </section>
        <section className="rail-assembly-card rail-assembly-rules"><div className="rail-assembly-card-heading compact"><div><span>Socket grammar</span><h2>What is constrained</h2></div></div><p><i className="saved" />Notes hook only to the saved rail.</p><p><i className="filesystem" />Folders hook only to the filesystem rail.</p><p><i className="switch" />Switch blocks hook only to their directional crossover.</p></section>
      </aside>
    </div>
  </main>;
}
