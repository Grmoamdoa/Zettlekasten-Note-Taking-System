import { ChevronRight, File, Folder, Link2, ListTree, X } from "lucide-react";
import { CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActiveProjectTrace, TraceStation, TraceTransition } from "./navigation-trace-model";
import { compileProductionRail } from "./path-rail-production-model";

export type WeaveRoute = {
  id: string;
  source: "current" | "saved" | "seeded";
  targetMatch: "exact-page" | "note-generic" | "connected-note" | "none";
  stations: TraceStation[];
  transitions: TraceTransition[];
  cycleQualified?: boolean;
  truncated?: boolean;
  noSavedPath?: boolean;
};

type PathWeaveDialogProps = {
  open: boolean;
  currentLabel: string;
  activeTrace: ActiveProjectTrace;
  routes: WeaveRoute[];
  selectedRouteId: string;
  openedByKeyboard?: boolean;
  alternativesTruncated?: boolean;
  onSelectRoute: (routeId: string) => void;
  onNavigateStation: (station: TraceStation) => void;
  onNavigateLocation: (station: TraceStation) => void;
  onClose: () => void;
  popoverRef: React.RefObject<HTMLDivElement | null>;
  listRef: React.RefObject<HTMLDivElement | null>;
};

const targetMatchLabel = (route: WeaveRoute) => route.noSavedPath ? "no saved route" : route.targetMatch === "exact-page" ? "exact page" : route.targetMatch === "note-generic" ? "note-wide" : "connected note";
const routeOptionLabel = (route: WeaveRoute, index: number) => {
  if (route.noSavedPath) return "Current location · no saved route";
  const prefix = route.source === "current" ? "Followed journey" : route.source === "seeded" ? "Current project path · seeded from saved ancestry" : `Saved route ${index + 1}`;
  return `${prefix} · ${targetMatchLabel(route)}${route.cycleQualified ? " · cycle revisit" : ""}${route.truncated ? " · safety limit" : ""}`;
};
const stationTitle = (station: TraceStation) => station.kind === "note" ? `${station.label}${station.pageLabel ? ` · ${station.pageLabel}` : ""}` : station.label;
const compactTransferLabel = (label: string) => label === "Continue in folder" ? "CIF" : label === "Opened in folder" ? "OIF" : label;
const isCompactTransferLabel = (label: string) => compactTransferLabel(label) !== label;
export function PathWeaveDialog({ open, currentLabel, activeTrace, routes, selectedRouteId, openedByKeyboard = false, alternativesTruncated, onSelectRoute, onNavigateStation, onNavigateLocation, onClose, popoverRef, listRef }: PathWeaveDialogProps) {
  const selectedRoute = routes.find((route) => route.id === selectedRouteId) ?? routes[0];
  const [departurePortXs, setDeparturePortXs] = useState<Record<string, number>>({});
  const stageRef = useRef<HTMLOListElement>(null);
  const currentStationRef = useRef<HTMLButtonElement>(null);
  const layout = useMemo(() => compileProductionRail(selectedRoute?.stations ?? [], selectedRoute?.transitions ?? [], { departurePortXs }), [departurePortXs, selectedRoute]);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => currentStationRef.current?.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }, [open, selectedRouteId]);

  useEffect(() => {
    if (!open || !openedByKeyboard) return;
    window.requestAnimationFrame(() => {
      const selector = popoverRef.current?.querySelector(".route-selector select") as HTMLSelectElement | null;
      (selector ?? currentStationRef.current)?.focus();
    });
  }, [open, openedByKeyboard, popoverRef]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const stageRect = stage.getBoundingClientRect();
      const renderedScaleX = stage.offsetWidth > 0 ? stageRect.width / stage.offsetWidth : 1;
      const next: Record<string, number> = {};
      layout.stations.filter((station) => station.lane === "location").forEach((station) => {
        const row = [...stage.querySelectorAll<HTMLElement>(".weave-station")].find((candidate) => candidate.dataset.stationId === station.id);
        const label = row?.querySelector<HTMLElement>(".production-location-copy strong");
        if (label) next[station.id] = (label.getBoundingClientRect().right - stageRect.left) / renderedScaleX + 12;
      });
      setDeparturePortXs((current) => {
        const keys = Object.keys(next);
        if (keys.length === Object.keys(current).length && keys.every((key) => Math.abs((current[key] ?? 0) - next[key]) < .25)) return current;
        return next;
      });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(stage);
    return () => observer?.disconnect();
  }, [layout.stations, layout.transfers, selectedRouteId]);

  if (!open || !selectedRoute) return null;

  const stationByIndex = selectedRoute.stations;
  const returnTransfers = layout.transfers.filter((transfer) => transfer.kind === "location-to-saved");
  const stageStyle = {
    width: layout.width,
    height: layout.height,
    "--production-filesystem-x": `${layout.filesystemX}px`,
    "--production-saved-x": `${layout.savedX}px`,
    "--production-saved-node-size": `${layout.savedNodeRadius * 2}px`,
    "--production-filesystem-node-size": `${layout.filesystemNodeRadius * 2}px`,
    "--production-filesystem-glyph-inset": `${layout.filesystemNodeRadius - 12.5}px`,
  } as CSSProperties;

  return <div ref={popoverRef} id="navigation-trace-popover" className="path-dialog navigation-trace-popover production-path-rail" role="dialog" aria-modal="false" aria-labelledby="navigation-trace-title" aria-describedby="navigation-trace-description" data-geometry-mode="mechanical-two-rail" data-geometry-status="pass" data-geometry-violations="" data-active-trace-project={activeTrace.projectId}>
    <header>
      <div className="path-title"><span>Current path</span><strong id="navigation-trace-title">Journey to {currentLabel}</strong><p id="navigation-trace-description" className="sr-only">Filesystem location and authored saved-link movement are shown on separate rails.</p></div>
      <button className="close-dialog" type="button" aria-label="Close current path" onClick={onClose}><X size={18} /></button>
    </header>
    <div className="route-selector">
      <label><span>Explanation route</span><select aria-label="Explanation route" value={selectedRoute.id} onChange={(event) => onSelectRoute(event.target.value)}>{routes.map((route, index) => <option key={route.id} value={route.id}>{routeOptionLabel(route, index)}</option>)}</select></label>
      <small>{Math.max(0, routes.length - 1)} saved-route alternative{routes.length - 1 === 1 ? "" : "s"}{alternativesTruncated ? " or more" : ""}<ChevronRight size={17} /></small>
    </div>
    <div ref={listRef} className="path-scroll navigation-trace-list production-rail-list" role="list" aria-label="Complete link path">
      <div className="lane-headings"><span><Folder size={13} />Filesystem</span><span><Link2 size={13} />Saved links</span></div>
      <div className="production-rail-stage-scroll">
        <ol ref={stageRef} className="weave-list production-rail-stage" style={stageStyle}>
          <svg className="production-rail-tracks" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true">
            {layout.paths.map((path) => <path key={path.id} data-path-id={path.id} data-path-kind={path.kind} className={`production-rail-path ${path.kind}`} d={path.d} />)}
          </svg>
          {layout.stations.map((compiled) => {
            const station = stationByIndex[compiled.index];
            const departure = layout.transfers.find((transfer) => transfer.kind === "saved-to-location" && transfer.targetIndex === compiled.index);
            const isCurrent = compiled.current;
            const unavailable = Boolean(station.unavailable);
            const rowStyle = { top: compiled.y - layout.filesystemNodeRadius };
            return <li key={compiled.id} style={rowStyle} data-station-id={compiled.id} data-transition-id={compiled.incoming?.id} data-via-link-ids={compiled.incoming?.viaLinkIds?.join(",")} data-lane={compiled.lane === "saved" ? "route" : "location"} data-location-rail="continuous" data-filesystem-segment-top={compiled.lane === "location" || compiled.showAssociation ? "passive" : "suppressed"} data-filesystem-segment-bottom={compiled.lane === "location" && compiled.index < layout.stations.length - 1 ? "passive" : "suppressed"} data-saved-segment-top={compiled.incoming?.railTo === "saved" ? "active" : "suppressed"} data-saved-segment-bottom={compiled.outgoing?.railFrom === "saved" ? "active" : "suppressed"} data-bridge={departure ? "active" : compiled.showAssociation ? "passive" : "none"} className={`weave-station link-path-step ${isCurrent ? "is-current" : ""} lane-${compiled.lane === "saved" ? "route" : "location"} ${departure ? "lane-junction" : ""} ${compiled.showAssociation ? "has-filesystem-association" : ""} ${unavailable ? "is-unavailable" : ""}`}>
              <span className="step-number" aria-hidden="true">{compiled.index + 1}</span>
              <div className="location-slot">
                {compiled.lane === "location" && <button className="location-station production-location-station" type="button" disabled={unavailable} aria-current={isCurrent ? "location" : undefined} onClick={() => onNavigateStation(station)}>
                  <span className="icon">{station.kind === "folder" ? <Folder size={25} /> : <File size={25} />}</span>
                  <span className="station-copy production-location-copy"><strong>{stationTitle(station)}</strong>{station.cycleRevisit && <span className="qualifier-pill">Cycle revisit</span>}{isCurrent && <span className="current-pill">Current</span>}{unavailable && <span className="qualifier-pill">Unavailable</span>}</span>
                </button>}
                {compiled.showAssociation && <button className="location-attachment production-location-association" type="button" disabled={unavailable} onClick={() => onNavigateLocation(station)} title={station.location.map((item) => item.name).join(" / ") || "Workspace"}>
                  <span className="icon"><Folder size={25} /></span><span className="location-copy"><strong>{compiled.locationLabel}</strong></span><i className="production-association-line" aria-hidden="true" />
                </button>}
              </div>
              <div className={`attachment-bridge ${departure ? "is-transfer" : compiled.showAssociation ? "is-association" : "is-empty"}`} data-bridge={departure ? "active" : compiled.showAssociation ? "passive" : "none"} data-handoff-label={departure ? departure.label : undefined} data-topology={departure ? "elbow" : undefined} data-elbow={departure ? "continue-in-folder" : undefined}>
                {departure && <><span className="handoff-elbow" data-topology="elbow" data-elbow="continue-in-folder" data-rail-color="strong-blue" aria-hidden="true" /><span className={`handoff-label ${departure.compactLabel && isCompactTransferLabel(departure.label) ? "is-compact-transfer" : ""}`} style={{ left: departure.labelX }} title={departure.label}><Link2 size={12} /><span aria-hidden="true">{departure.compactLabel ? compactTransferLabel(departure.label) : departure.label}</span>{departure.compactLabel && <span className="sr-only">{departure.label}</span>}{compiled.incoming?.label && compiled.incoming.label !== departure.label && <span className="sr-only">{compiled.incoming.label}</span>}</span></>}
              </div>
              <div className="route-slot">
                {compiled.lane === "saved" && <button ref={isCurrent ? currentStationRef : undefined} className="route-station production-saved-station" type="button" disabled={unavailable} aria-current={isCurrent ? "location" : undefined} onClick={() => onNavigateStation(station)}>
                  <span className="icon"><Link2 size={18} /></span><span className="station-copy"><strong>{stationTitle(station)}</strong>{station.viaLinkIds && station.viaLinkIds.length > 1 && <span className="qualifier-pill">{station.viaLinkIds.length} parallel links</span>}{station.cycleRevisit && <span className="qualifier-pill">Cycle revisit</span>}{isCurrent && <span className="current-pill">Current</span>}{unavailable && <span className="qualifier-pill">Unavailable</span>}</span>
                </button>}
              </div>
            </li>;
          })}
          {returnTransfers.map((transfer) => <li key={transfer.id} style={{ top: transfer.y - 18 }} data-transition-id={transfer.id} data-rail-to="saved" data-lane-crossover="true" data-topology="return-weld" data-rail-color="strong-blue" className="transfer-row to-saved lane-crossover" aria-label={transfer.label}>
            <div className="transfer-track"><span className="transfer-weld" data-weld="opened-in-folder" data-weld-shape="bulging-t" data-rail-color="strong-blue" aria-hidden="true"><span className="transfer-weld-bulge" data-weld-shape="left-facing-rounded" data-rail-color="strong-blue" /></span><span className={`transfer-label ${transfer.compactLabel && isCompactTransferLabel(transfer.label) ? "is-compact-transfer" : ""}`} style={{ left: transfer.labelX }} title={transfer.label}><Folder size={14} /><span aria-hidden="true">{transfer.compactLabel ? compactTransferLabel(transfer.label) : transfer.label}</span>{transfer.compactLabel && <span className="sr-only">{transfer.label}</span>}</span></div>
          </li>)}
        </ol>
      </div>
      {selectedRoute.noSavedPath && <p className="unlinked-message"><strong>No saved connection path leads here yet.</strong><span>The current station still shows its complete filesystem home.</span></p>}
    </div>
    <footer className="path-footer"><span>{selectedRoute.stations.length} stations · {selectedRoute.transitions.filter((transition) => transition.mode === "saved-link").length} saved links · {selectedRoute.transitions.filter((transition) => transition.mode === "filesystem").length} folder steps</span><button className="footer-action" type="button" onClick={onClose}><ListTree size={14} />Path explanation</button></footer>
  </div>;
}
