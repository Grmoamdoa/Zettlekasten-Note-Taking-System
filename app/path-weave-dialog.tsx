import { File, Folder, Link2, X } from "lucide-react";
import { CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActiveProjectTrace, isRepeatedTraceStation, TraceStation } from "./navigation-trace-model";
import { compileProductionRail } from "./path-rail-production-model";

type PathWeaveDialogProps = {
  open: boolean;
  currentLabel: string;
  activeTrace: ActiveProjectTrace;
  openedByKeyboard?: boolean;
  onNavigateStation: (station: TraceStation) => void;
  onNavigateLocation: (station: TraceStation) => void;
  onClose: () => void;
  popoverRef: React.RefObject<HTMLDivElement | null>;
  listRef: React.RefObject<HTMLDivElement | null>;
};

const stationTitle = (station: TraceStation) => station.label;
const stationPageNumber = (station: TraceStation) => station.kind === "note" ? `Page ${station.pageOrdinal ?? 1}` : undefined;

/** The panel intentionally renders one trace only: contextual if one was followed, otherwise durable origin. */
export function PathWeaveDialog({ open, currentLabel, activeTrace, openedByKeyboard = false, onNavigateStation, onNavigateLocation, onClose, popoverRef, listRef }: PathWeaveDialogProps) {
  const [departurePortXs, setDeparturePortXs] = useState<Record<string, number>>({});
  const stageRef = useRef<HTMLOListElement>(null);
  const currentStationRef = useRef<HTMLButtonElement>(null);
  const layout = useMemo(() => compileProductionRail(activeTrace.stations, activeTrace.transitions, { departurePortXs }), [activeTrace.stations, activeTrace.transitions, departurePortXs]);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => currentStationRef.current?.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }, [open, activeTrace.cursor]);

  useEffect(() => {
    if (!open || !openedByKeyboard) return;
    window.requestAnimationFrame(() => currentStationRef.current?.focus());
  }, [open, openedByKeyboard]);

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
      setDeparturePortXs((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(stage);
    return () => observer?.disconnect();
  }, [layout.stations]);

  if (!open) return null;
  const returnTransfers = layout.transfers.filter((transfer) => transfer.kind === "location-to-saved");
  const railStyle = {
    "--production-filesystem-x": `${layout.filesystemX}px`, "--production-saved-x": `${layout.savedX}px`,
    "--production-saved-node-size": `${layout.savedNodeRadius * 2}px`, "--production-filesystem-node-size": `${layout.filesystemNodeRadius * 2}px`,
    "--production-filesystem-glyph-inset": `${layout.filesystemNodeRadius - 12.5}px`,
  } as CSSProperties;
  const stageStyle = { width: layout.width, height: layout.height } as CSSProperties;

  const compactTrail = activeTrace.stations.length === 1;
  return <div ref={popoverRef} id="navigation-trace-popover" className={`path-dialog navigation-trace-popover production-path-rail is-single-trail ${compactTrail ? "is-compact-trail" : ""}`} style={railStyle} role="dialog" aria-modal="false" aria-labelledby="navigation-trace-title" data-active-trace-project={activeTrace.projectId}>
    <header><div className="path-title"><span>Current path</span><strong id="navigation-trace-title">Journey to {currentLabel}</strong></div><button className="close-dialog" type="button" aria-label="Close current path" onClick={onClose}><X size={18} /></button></header>
    <div ref={listRef} className="path-scroll navigation-trace-list production-rail-list" role="list" aria-label="Current origin or contextual trail">
      <div className="lane-headings"><span><Folder size={13} />Location</span><span><Link2 size={13} />Connections</span></div>
      <div className="production-rail-stage-scroll"><ol ref={stageRef} className="weave-list production-rail-stage" style={stageStyle}>
        <svg className="production-rail-tracks" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true">{layout.paths.map((path) => <path key={path.id} className={`production-rail-path ${path.kind}`} d={path.d} />)}</svg>
        {layout.stations.map((compiled) => {
          const station = activeTrace.stations[compiled.index];
          const departure = layout.transfers.find((transfer) => transfer.kind === "saved-to-location" && transfer.targetIndex === compiled.index);
          const isCurrent = compiled.current;
          const repeated = isRepeatedTraceStation(activeTrace.stations, compiled.index);
          const unavailable = Boolean(station.unavailable);
          return <li key={compiled.id} style={{ top: compiled.y - layout.filesystemNodeRadius }} data-station-id={compiled.id} data-lane={compiled.lane} className={`weave-station link-path-step ${isCurrent ? "is-current" : ""} lane-${compiled.lane} ${departure ? "lane-junction" : ""} ${compiled.showAssociation ? "has-filesystem-association" : ""} ${unavailable ? "is-unavailable" : ""}`}>
            <span className="step-number" aria-hidden="true">{compiled.index + 1}</span>
            <div className="location-slot">
              {compiled.lane === "location" && <button ref={isCurrent ? currentStationRef : undefined} className="location-station production-location-station" type="button" disabled={unavailable} aria-current={isCurrent ? "location" : undefined} onClick={() => onNavigateStation(station)}><span className="icon">{station.kind === "folder" ? <Folder size={25} /> : <File size={25} />}</span><span className="station-copy production-location-copy"><strong>{stationTitle(station)}</strong>{stationPageNumber(station) && <small className="station-page-number">{stationPageNumber(station)}</small>}{repeated && <span className="qualifier-pill repeated-pill">Repeated</span>}{isCurrent && <span className="current-pill">Current</span>}{unavailable && <span className="qualifier-pill">Unavailable</span>}</span></button>}
              {compiled.showAssociation && <button className="location-attachment production-location-association" type="button" disabled={unavailable} onClick={() => onNavigateLocation(station)} title={station.location.map((item) => item.name).join(" / ") || "Workspace"}><span className="icon"><Folder size={25} /></span><span className="location-copy"><strong>{compiled.locationLabel}</strong></span><i className="production-association-line" aria-hidden="true" /></button>}
            </div>
            <div className={`attachment-bridge ${departure ? "is-transfer" : compiled.showAssociation ? "is-association" : "is-empty"}`}>{departure && <span className="handoff-label" style={{ left: departure.labelX }}><Link2 size={12} />{departure.label}</span>}</div>
            <div className="route-slot">{compiled.lane === "saved" && <button ref={isCurrent ? currentStationRef : undefined} className="route-station production-saved-station" type="button" disabled={unavailable} aria-current={isCurrent ? "location" : undefined} onClick={() => onNavigateStation(station)}><span className="icon"><Link2 size={18} /></span><span className="station-copy"><strong>{stationTitle(station)}</strong>{stationPageNumber(station) && <small className="station-page-number">{stationPageNumber(station)}</small>}{repeated && <span className="qualifier-pill repeated-pill">Repeated</span>}{isCurrent && <span className="current-pill">Current</span>}{unavailable && <span className="qualifier-pill">Unavailable</span>}</span></button>}</div>
          </li>;
        })}
        {returnTransfers.map((transfer) => <li key={transfer.id} style={{ top: transfer.y - 18 }} className="transfer-row to-saved" aria-label={transfer.label}><div className="transfer-track"><span className="transfer-label" style={{ left: transfer.labelX }}><Folder size={14} />{transfer.label}</span></div></li>)}
      </ol></div>
      {activeTrace.originUnavailable && <p className="unlinked-message"><strong>Origin unavailable.</strong><span>This note keeps its original provenance and will not adopt another connection automatically.</span></p>}
    </div>
  </div>;
}
