import { ChevronRight, File, Folder, FolderOpen, Link2, ListTree, X } from "lucide-react";
import { Fragment, useEffect, useRef } from "react";
import { ActiveProjectTrace, TraceStation, TraceTransition } from "./navigation-trace-model";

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

const transitionFor = (transitions: TraceTransition[], index: number) => transitions[index - 1];
const nextTransitionFor = (transitions: TraceTransition[], index: number) => transitions[index];
// The trace model owns the destination rail. A note without an incoming
// transition is the saved-route root; otherwise render the recorded rail and
// keep the filesystem attachment on the same row when the note arrived from a
// folder.
const isSavedStation = (station: TraceStation, transition: TraceTransition | undefined) => transition ? transition.railTo === "saved" : station.kind === "note";
const targetMatchLabel = (route: WeaveRoute) => route.noSavedPath ? "no saved route" : route.targetMatch === "exact-page" ? "exact page" : route.targetMatch === "note-generic" ? "whole item" : "connected item";

const routeOptionLabel = (route: WeaveRoute, index: number) => {
  if (route.noSavedPath) return "Current location · no saved route";
  const prefix = route.source === "current" ? "Followed journey" : route.source === "seeded" ? "Current project path · seeded from saved ancestry" : `Saved route ${index + 1}`;
  return `${prefix} · ${targetMatchLabel(route)}${route.cycleQualified ? " · cycle revisit" : ""}${route.truncated ? " · safety limit" : ""}`;
};

const stationIcon = (station: TraceStation, saved: boolean) => station.kind === "folder" ? <Folder size={22} /> : station.kind === "file" ? <File size={22} /> : saved ? <Link2 size={20} /> : <File size={20} />;

const transitionLabel = (transition: TraceTransition | undefined) => transition?.label || (transition?.mode === "saved-link" ? "Followed saved link" : transition?.action === "opened-from-folder" ? "Opened in folder" : "Opened directly");

export function PathWeaveDialog({ open, currentLabel, activeTrace, routes, selectedRouteId, openedByKeyboard = false, alternativesTruncated, onSelectRoute, onNavigateStation, onNavigateLocation, onClose, popoverRef, listRef }: PathWeaveDialogProps) {
  const selectedRoute = routes.find((route) => route.id === selectedRouteId) ?? routes[0];
  const currentStationIndex = selectedRoute?.stations.findIndex((station) => station.current) ?? activeTrace.cursor;
  const currentStationRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => {
      if (typeof currentStationRef.current?.scrollIntoView !== "function") return;
      currentStationRef.current.scrollIntoView({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  }, [open, selectedRouteId, currentStationIndex]);
  useEffect(() => {
    if (!open || !openedByKeyboard) return;
    window.requestAnimationFrame(() => {
      const selector = popoverRef.current?.querySelector(".route-selector select") as HTMLSelectElement | null;
      if (selector) {
        selector.focus();
        return;
      }
      const currentStation = popoverRef.current?.querySelector("[aria-current='location']") as HTMLElement | null;
      currentStation?.focus();
    });
  }, [open, openedByKeyboard, popoverRef]);
  if (!open || !selectedRoute) return null;

  return <div ref={popoverRef} id="navigation-trace-popover" className="path-dialog navigation-trace-popover" role="dialog" aria-modal="false" aria-labelledby="navigation-trace-title" aria-describedby="navigation-trace-description">
    <header>
      <div className="path-title"><span>Current path</span><strong id="navigation-trace-title">Journey to {currentLabel}</strong><p id="navigation-trace-description" className="sr-only">Filesystem location and authored saved-link movement are shown on separate rails.</p></div>
      <button className="close-dialog" type="button" aria-label="Close current path" onClick={onClose}><X size={18} /></button>
    </header>
    <div className="route-selector">
      <label><span>Explanation route</span><select aria-label="Explanation route" value={selectedRoute.id} onChange={(event) => onSelectRoute(event.target.value)}>{routes.map((route, index) => <option key={route.id} value={route.id}>{routeOptionLabel(route, index)}</option>)}</select></label>
      <small>{Math.max(0, routes.length - 1)} saved-route alternative{routes.length - 1 === 1 ? "" : "s"}{alternativesTruncated ? " or more" : ""}<ChevronRight size={17} /></small>
    </div>
    <div ref={listRef} className="path-scroll navigation-trace-list" role="list" aria-label="Complete link path">
      <div className="lane-headings"><span><Folder size={13} />Filesystem</span><span><Link2 size={13} />Saved links</span></div>
      <ol className="weave-list">
        {selectedRoute.stations.map((station, index) => {
          const incoming = transitionFor(selectedRoute.transitions, index);
          const outgoing = nextTransitionFor(selectedRoute.transitions, index);
          const nextStation = selectedRoute.stations[index + 1];
          const saved = isSavedStation(station, incoming);
          const isCurrent = station.current || index === currentStationIndex;
          const locationLabel = station.location.at(-1)?.name ?? "Workspace";
          const lane = saved ? "route" : "location";
          const nextSaved = outgoing?.railTo === "saved";
          const laneChanges = Boolean(nextStation && outgoing && nextSaved !== saved);
          const hasFilesystemAssociation = lane === "route" && station.location.length > 0;
          const isFolderHandoff = station.kind === "folder" && incoming?.mode === "saved-link";
          const arrivedThroughTransfer = Boolean(incoming && incoming.railFrom !== incoming.railTo);
          // Saved links that land on the location rail are already expressed
          // by the destination's lane-junction bridge. A second transfer row
          // duplicates the handoff and makes the two rails cross twice.
          const needsTransfer = laneChanges && !(nextStation && !nextSaved && outgoing.mode === "saved-link");
          const row = <li ref={isCurrent ? currentStationRef : undefined} key={station.occurrenceId} data-station-id={station.occurrenceId} data-transition-id={incoming?.id} data-via-link-ids={incoming?.viaLinkIds?.join(",")} data-lane={lane} data-location-rail="continuous" data-has-filesystem-association={hasFilesystemAssociation ? "true" : "false"} className={`weave-station link-path-step location-rail-neutral ${isCurrent ? "is-current" : ""} lane-${lane} ${lane === "location" && incoming?.mode === "saved-link" ? "lane-junction" : ""} ${lane === "location" && outgoing?.railTo === "saved" ? "saved-transfer-out" : ""} ${hasFilesystemAssociation ? "has-filesystem-association" : ""} ${station.kind === "file" && incoming?.mode === "filesystem" ? "filesystem-arrival" : ""} ${station.cycleRevisit ? "cycle-revisit" : ""} ${station.unavailable ? "is-unavailable" : ""}`}>
            <span className="step-number" aria-hidden="true">{index + 1}</span><span className="narrow-step-icon" aria-hidden="true">{stationIcon(station, saved)}</span>
            <div className="location-slot">{lane === "location" ? <button className="location-station" type="button" disabled={station.unavailable} aria-current={isCurrent ? "location" : undefined} title={`${station.label}${station.pageLabel ? ` · ${station.pageLabel}` : ""}`} onClick={() => onNavigateStation(station)}><span className="icon">{stationIcon(station, false)}</span><span className="station-copy"><strong>{station.label}{station.pageLabel && <span> · {station.pageLabel}</span>}</strong><small>{station.kind === "note" ? `${locationLabel} · ${station.pageLabel ?? "Page"}` : station.pageLabel ?? station.kind}</small>{incoming && incoming.mode !== "saved-link" && !arrivedThroughTransfer && <span className="edge-label"><FolderOpen size={12} />{transitionLabel(incoming)}{incoming.viaLinkIds && incoming.viaLinkIds.length > 1 ? <em> · {incoming.viaLinkIds.length} parallel links</em> : null}</span>}{station.cycleRevisit && <span className="qualifier-pill">Cycle revisit</span>}{isCurrent && <span className="current-pill">Current</span>}{station.unavailable && <span className="qualifier-pill">Unavailable</span>}</span></button> : <button className="location-attachment" type="button" disabled={station.unavailable} title={station.location.map((item) => item.name).join(" / ") || "Workspace"} onClick={() => onNavigateLocation(station)}><span className="icon"><Folder size={22} /></span><span className="location-copy"><strong>{locationLabel}</strong><small>In {locationLabel}</small>{incoming && incoming.mode !== "saved-link" && !arrivedThroughTransfer && <span className="edge-label"><FolderOpen size={12} />{transitionLabel(incoming)}{incoming.viaLinkIds && incoming.viaLinkIds.length > 1 ? <em> · {incoming.viaLinkIds.length} parallel links</em> : null}</span>}</span></button>}</div>
            <div data-handoff-label={isFolderHandoff ? "Continue in folder" : undefined} className={`attachment-bridge ${isFolderHandoff ? "is-transfer" : hasFilesystemAssociation ? "is-association" : "is-empty"}`}><span>{isFolderHandoff ? <><Link2 size={12} />Continue in folder{incoming?.label && <span className="sr-only">{incoming.label}</span>}</> : ""}</span></div>
            <div className="route-slot">{lane === "route" ? <button className="route-station" type="button" disabled={station.unavailable} aria-current={isCurrent ? "location" : undefined} title={`${station.label}${station.pageLabel ? ` · ${station.pageLabel}` : ""}`} onClick={() => onNavigateStation(station)}><span className="icon"><Link2 size={20} /></span><span className="station-copy"><strong>{station.label}{station.pageLabel && <span> · {station.pageLabel}</span>}</strong><small>{locationLabel} · {station.pageLabel ?? "Page"}{station.cycleRevisit ? " · Cycle revisit" : ""}{station.viaLinkIds && station.viaLinkIds.length > 1 ? ` · ${station.viaLinkIds.length} parallel links` : ""}</small>{isCurrent && <span className="current-pill">Current</span>}{station.unavailable && <span className="qualifier-pill">Unavailable</span>}</span></button> : null}</div>
            {incoming && lane === "route" && !arrivedThroughTransfer && <span className="edge-label weave-edge-label">{incoming.mode === "saved-link" ? <Link2 size={12} /> : <FolderOpen size={12} />}{transitionLabel(incoming)}{incoming.viaLinkIds && incoming.viaLinkIds.length > 1 ? <em> · {incoming.viaLinkIds.length} parallel links</em> : null}</span>}
          </li>;
          return needsTransfer && outgoing ? <Fragment key={`${station.occurrenceId}-${outgoing.id}`}>{row}<li data-rail-to={outgoing.railTo} data-lane-crossover={outgoing.railFrom !== outgoing.railTo ? "true" : "false"} className={`transfer-row ${outgoing.mode === "saved-link" ? "saved" : "filesystem"} ${outgoing.railTo === "saved" ? "to-saved lane-crossover" : "to-location"}`} aria-label={transitionLabel(outgoing)}><div className="transfer-track"><span className="transfer-label">{outgoing.mode === "saved-link" ? <Link2 size={12} /> : <FolderOpen size={12} />}{transitionLabel(outgoing)}</span></div></li></Fragment> : row;
        })}
      </ol>
      {selectedRoute.noSavedPath && <p className="unlinked-message"><strong>No saved connection path leads here yet.</strong><span>The current station still shows its complete filesystem home.</span></p>}
    </div>
    <footer className="path-footer"><span>{selectedRoute.stations.length} stations · {selectedRoute.transitions.filter((transition) => transition.mode === "saved-link").length} saved links · {selectedRoute.transitions.filter((transition) => transition.mode === "filesystem").length} folder steps</span><button className="footer-action" type="button" onClick={onClose}><ListTree size={14} />Path explanation</button></footer>
  </div>;
}
