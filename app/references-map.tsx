"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { initializeReferencesMapLayout, relaxReferencesMapLayout, type ReferencesMapLayoutState } from "./references-map-layout";

export type ReferencesMapNode = {
  id: string;
  title: string;
  kind?: "note" | "canvas" | "file" | "folder" | "web" | "missing";
  subtitle?: string;
  /** Optional explicit importance; connections are used when it is omitted. */
  weight?: number;
  componentId?: string;
  external?: boolean;
};

export type ReferencesMapConnection = {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
  context?: string;
  broken?: boolean;
  external?: boolean;
  linkCount?: number;
  activeLinkCount?: number;
  brokenLinkCount?: number;
  links?: Array<{ id: string; label: string; context: string; broken: boolean }>;
};

export type ReferencesMapProps = {
  nodes: ReferencesMapNode[];
  connections: ReferencesMapConnection[];
  onOpenNode?: (node: ReferencesMapNode) => void;
  onRepairLink?: (linkId: string) => void;
  onRemoveLink?: (linkId: string) => void;
  onClose?: () => void;
};

type Viewport = { x: number; y: number; zoom: number };
const VIEWBOX = { width: 1600, height: 600 };
const MAX_VISIBLE_NODES = 240;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function nodeRadius(weight: number) { return clamp(24 + Math.log2(weight + 1) * 13, 28, 72); }

function connectionLabel(connection: ReferencesMapConnection) {
  return [connection.label, connection.context].filter(Boolean).join(" · ") || "Connection";
}

function connectionPath(from: { x: number; y: number }, to: { x: number; y: number }, sourceRadius: number, targetRadius: number, curved: boolean) {
  if (from.x === to.x && from.y === to.y) {
    const radius = sourceRadius + 8;
    return `M ${from.x + radius} ${from.y} C ${from.x + radius + 80} ${from.y - 90}, ${from.x - radius - 80} ${from.y - 90}, ${from.x - radius} ${from.y}`;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / distance;
  const uy = dy / distance;
  const start = { x: from.x + ux * (sourceRadius + 3), y: from.y + uy * (sourceRadius + 3) };
  const end = { x: to.x - ux * (targetRadius + 9), y: to.y - uy * (targetRadius + 9) };
  if (!curved) return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
  const bend = 34;
  const middle = { x: (start.x + end.x) / 2 - uy * bend, y: (start.y + end.y) / 2 + ux * bend };
  return `M ${start.x} ${start.y} Q ${middle.x} ${middle.y} ${end.x} ${end.y}`;
}

export function ReferencesMap({ nodes, connections, onOpenNode, onRepairLink, onRemoveLink, onClose }: ReferencesMapProps) {
  const declaredComponents = new Set(nodes.map((node) => node.componentId).filter((id): id is string => Boolean(id)));
  const componentCount = declaredComponents.size || (nodes.length ? 1 : 0);
  const fitZoom = componentCount > 6 ? .55 : componentCount > 2 ? .68 : componentCount > 1 ? .8 : 1;
  const [query, setQuery] = useState("");
  const [showBroken, setShowBroken] = useState(true);
  const [showExternal, setShowExternal] = useState(true);
  const [hopCount, setHopCount] = useState<"all" | "1" | "2">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: fitZoom });
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [positions, setPositions] = useState<ReferencesMapLayoutState["positions"]>({});
  const layoutRef = useRef<ReferencesMapLayoutState | null>(null);
  const drag = useRef<{ x: number; y: number; origin: Viewport } | null>(null);
  const [reducedMotion] = useState(() => typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false));

  const visibleConnections = useMemo(() => connections.filter((connection) =>
    (showBroken || !connection.broken) && (showExternal || !connection.external) &&
    nodes.some((node) => node.id === connection.sourceId) && nodes.some((node) => node.id === connection.targetId),
  ), [connections, nodes, showBroken, showExternal]);

  const degree = useMemo(() => {
    const result = new Map<string, number>();
    visibleConnections.forEach(({ sourceId, targetId }) => {
      result.set(sourceId, (result.get(sourceId) ?? 0) + 1);
      result.set(targetId, (result.get(targetId) ?? 0) + 1);
    });
    return result;
  }, [visibleConnections]);

  const visibleNodes = useMemo(() => nodes.filter((node) => {
    if (!showBroken && node.kind === "missing") return false;
    if (!showExternal && (node.external || node.kind === "web")) return false;
    return !query.trim() || `${node.title} ${node.subtitle ?? ""}`.toLowerCase().includes(query.trim().toLowerCase());
  }), [nodes, query, showBroken, showExternal]);

  const focusedNodeIds = useMemo(() => {
    if (!selectedId || hopCount === "all") return null;
    const ids = new Set([selectedId]);
    let frontier = new Set([selectedId]);
    for (let hop = 0; hop < Number(hopCount); hop += 1) {
      const next = new Set<string>();
      visibleConnections.forEach(({ sourceId, targetId }) => {
        if (frontier.has(sourceId)) next.add(targetId);
        if (frontier.has(targetId)) next.add(sourceId);
      });
      next.forEach((id) => ids.add(id));
      frontier = next;
    }
    return ids;
  }, [hopCount, selectedId, visibleConnections]);

  const eligibleNodes = useMemo(() => visibleNodes.filter((node) => !focusedNodeIds || focusedNodeIds.has(node.id)), [focusedNodeIds, visibleNodes]);
  const graphNodes = useMemo(() => [...eligibleNodes]
    .sort((left, right) => (right.weight ?? degree.get(right.id) ?? 0) - (left.weight ?? degree.get(left.id) ?? 0) || left.title.localeCompare(right.title))
    .slice(0, MAX_VISIBLE_NODES), [degree, eligibleNodes]);
  const graphNodeIds = useMemo(() => new Set(graphNodes.map((node) => node.id)), [graphNodes]);
  const graphConnections = useMemo(() => visibleConnections.filter((connection) => graphNodeIds.has(connection.sourceId) && graphNodeIds.has(connection.targetId)), [graphNodeIds, visibleConnections]);
  const radii = useMemo(() => new Map(graphNodes.map((node) => [node.id, nodeRadius(node.weight ?? degree.get(node.id) ?? 0)])), [degree, graphNodes]);
  const directedPairs = useMemo(() => new Set(graphConnections.map((connection) => `${connection.sourceId}→${connection.targetId}`)), [graphConnections]);
  const selected = nodes.find((node) => node.id === selectedId) ?? null;

  // The layout engine retains old coordinates, so links can grow like branches instead
  // of rebuilding the whole map every time the workspace changes.
  useEffect(() => {
    const input = {
      nodes: graphNodes.map((node) => ({ id: node.id, radius: nodeRadius(node.weight ?? degree.get(node.id) ?? 0), weight: node.weight ?? degree.get(node.id) ?? 1, componentId: node.componentId })),
      edges: graphConnections.map((connection) => ({ sourceId: connection.sourceId, targetId: connection.targetId })),
      priorPositions: layoutRef.current?.positions,
    };
    let state = initializeReferencesMapLayout(input);
    if (reducedMotion) {
      for (let frame = 0; frame < 18; frame += 1) state = relaxReferencesMapLayout(input, state, { iterations: 3 });
      layoutRef.current = state; setPositions(state.positions); return;
    }
    let frame = 0; let animation = 0;
    const tick = () => {
      state = relaxReferencesMapLayout(input, state, { iterations: 3 });
      layoutRef.current = state; setPositions(state.positions);
      frame += 1;
      if (frame < 42) animation = window.requestAnimationFrame(tick);
    };
    animation = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animation);
  }, [degree, graphConnections, graphNodes, layoutRevision, reducedMotion]);

  const reset = () => { layoutRef.current = null; setPositions({}); setLayoutRevision((revision) => revision + 1); setViewport({ x: 0, y: 0, zoom: fitZoom }); setSelectedId(null); setHopCount("all"); };
  const openSelected = () => { if (selected) onOpenNode?.(selected); };
  const incoming = selected ? visibleConnections.filter((connection) => connection.targetId === selected.id) : [];
  const outgoing = selected ? visibleConnections.filter((connection) => connection.sourceId === selected.id) : [];
  const titleForId = (id: string) => nodes.find((node) => node.id === id)?.title ?? "Unknown item";

  return <section className="references-map" aria-labelledby="references-map-title">
    <header className="references-map-header">
      <div><span className="eyebrow">References</span><h1 id="references-map-title">Workspace link map</h1><p>Connections grow from the links already living in your workspace.</p></div>
      <div className="references-map-actions"><button type="button" onClick={reset}>Reset view</button>{onClose && <button type="button" onClick={onClose} aria-label="Close references map">Close</button>}</div>
    </header>
    <div className="references-map-toolbar" aria-label="Map controls">
      <label className="references-search"><span>Search</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a note, file, or source" /></label>
      <label><input type="checkbox" checked={showBroken} onChange={(event) => setShowBroken(event.target.checked)} /> Broken links</label>
      <label><input type="checkbox" checked={showExternal} onChange={(event) => setShowExternal(event.target.checked)} /> External sources</label>
      <label>Focus <select value={hopCount} onChange={(event) => setHopCount(event.target.value as "all" | "1" | "2")}><option value="all">Entire map</option><option value="1">One hop</option><option value="2">Two hops</option></select></label>
      <span className="references-map-count">{eligibleNodes.length > graphNodes.length ? `Showing ${graphNodes.length} of ${eligibleNodes.length} items` : `${graphNodes.length} items`} · {graphConnections.reduce((count, connection) => count + (connection.linkCount ?? 1), 0)} links</span>
    </div>
    {!graphNodes.length ? <div className="references-map-empty"><strong>No connections to map yet.</strong><p>Link notes, files, folders, or web sources in the workspace and they will appear here.</p></div> :
      <div className="references-map-stage">
        <svg className="references-map-svg" role="group" aria-label="Interactive workspace link graph" viewBox={`${-VIEWBOX.width / 2} ${-VIEWBOX.height / 2} ${VIEWBOX.width} ${VIEWBOX.height}`} onWheel={(event) => { event.preventDefault(); setViewport((current) => ({ ...current, zoom: clamp(current.zoom * (event.deltaY > 0 ? .9 : 1.1), .55, 2.8) })); }} onPointerDown={(event) => { drag.current = { x: event.clientX, y: event.clientY, origin: viewport }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => { if (!drag.current) return; setViewport({ ...drag.current.origin, x: drag.current.origin.x + (event.clientX - drag.current.x) / drag.current.origin.zoom, y: drag.current.origin.y + (event.clientY - drag.current.y) / drag.current.origin.zoom }); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
          <defs><pattern id="references-dot-grid" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#d4d0c7" /></pattern><marker id="references-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#687889" /></marker></defs>
          <rect x={-VIEWBOX.width / 2} y={-VIEWBOX.height / 2} width={VIEWBOX.width} height={VIEWBOX.height} fill="url(#references-dot-grid)" />
          <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`} className={reducedMotion ? "reduced-motion" : ""}>
            {graphConnections.map((connection) => { const from = positions[connection.sourceId], to = positions[connection.targetId]; if (!from || !to) return null; const curved = connection.sourceId !== connection.targetId && directedPairs.has(`${connection.targetId}→${connection.sourceId}`); return <path key={connection.id} className={`references-map-edge${connection.broken ? " is-broken" : connection.brokenLinkCount ? " has-broken" : ""}${selectedId && (connection.sourceId === selectedId || connection.targetId === selectedId) ? " is-selected" : ""}`} d={connectionPath(from, to, radii.get(connection.sourceId) ?? 23, radii.get(connection.targetId) ?? 23, curved)} style={{ strokeWidth: 1.1 + Math.min(3, Math.log2((connection.linkCount ?? 1) + 1)) * .48 }} markerEnd="url(#references-arrow)" />; })}
            {graphNodes.map((node) => { const point = positions[node.id]; if (!point) return null; const weight = node.weight ?? degree.get(node.id) ?? 0; const radius = radii.get(node.id) ?? nodeRadius(weight); const selectedNode = selectedId === node.id; return <g key={node.id} className={`references-map-node kind-${node.kind ?? "note"}${selectedNode ? " is-selected" : ""}`} transform={`translate(${point.x} ${point.y})`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); setSelectedId(node.id); }} onDoubleClick={() => onOpenNode?.(node)} role="button" tabIndex={0} aria-label={`${node.title}, ${weight} connections`} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); } if (event.key === "o" && onOpenNode) onOpenNode(node); }}>
              <title>{node.title}</title><circle r={radius} /><circle className="references-map-node-inner" r={Math.max(12, radius - 5)} />
              <text aria-hidden="true" y="4" textAnchor="middle">{node.title.length > 16 ? `${node.title.slice(0, 15)}…` : node.title}</text>
            </g>; })}
          </g>
        </svg>
        <div className="references-map-zoom" aria-label="Zoom controls"><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: clamp(current.zoom * 1.2, .55, 2.8) }))} aria-label="Zoom in">+</button><button type="button" onClick={() => setViewport((current) => ({ ...current, zoom: clamp(current.zoom / 1.2, .55, 2.8) }))} aria-label="Zoom out">−</button></div>
      </div>}
    <div className="references-map-bottom">
      <aside className="references-map-details" aria-live="polite">{selected ? <><div className="references-detail-heading"><span className="references-kind">{selected.kind ?? "note"}</span><h2>{selected.title}</h2>{selected.subtitle && <p>{selected.subtitle}</p>}<button type="button" onClick={openSelected}>Open</button></div><ConnectionList title={`Incoming (${incoming.reduce((count, connection) => count + (connection.linkCount ?? 1), 0)})`} connections={incoming} titleForId={titleForId} other="sourceId" onRepairLink={onRepairLink} onRemoveLink={onRemoveLink} /><ConnectionList title={`Outgoing (${outgoing.reduce((count, connection) => count + (connection.linkCount ?? 1), 0)})`} connections={outgoing} titleForId={titleForId} other="targetId" onRepairLink={onRepairLink} onRemoveLink={onRemoveLink} /></> : <><h2>Select an item</h2><p>Choose a node to inspect its incoming and outgoing connections. Double-click it to open the source item.</p></>}</aside>
      <nav className="references-map-list" aria-label="Map items"><h2>Map items</h2>{graphNodes.map((node) => <button type="button" key={node.id} className={selectedId === node.id ? "active" : ""} onClick={() => setSelectedId(node.id)} onDoubleClick={() => onOpenNode?.(node)}><span>{node.title}</span><small>{node.weight ?? degree.get(node.id) ?? 0} links</small></button>)}</nav>
    </div>
  </section>;
}

function ConnectionList({ title, connections, titleForId, other, onRepairLink, onRemoveLink }: { title: string; connections: ReferencesMapConnection[]; titleForId: (id: string) => string; other: "sourceId" | "targetId"; onRepairLink?: (linkId: string) => void; onRemoveLink?: (linkId: string) => void }) {
  return <section className="references-connection-list" aria-label={title}><h3>{title}</h3>{connections.length ? <ul>{connections.map((connection) => <li key={connection.id} className="references-connection-group"><div><strong>{titleForId(connection[other])}</strong><span>{connectionLabel(connection)}</span>{connection.brokenLinkCount ? <em>{connection.brokenLinkCount} broken</em> : null}</div>{connection.links?.length ? <ul className="references-saved-links">{connection.links.map((link) => <li key={link.id}><span><strong>{link.label}</strong><small>{link.context}</small></span><span className="references-link-actions">{link.broken && onRepairLink && <button type="button" onClick={() => onRepairLink(link.id)}>Repair</button>}{onRemoveLink && <button type="button" aria-label={`Remove link ${link.label}`} onClick={() => onRemoveLink(link.id)}>Remove</button>}</span></li>)}</ul> : null}</li>)}</ul> : <p>None yet.</p>}</section>;
}
