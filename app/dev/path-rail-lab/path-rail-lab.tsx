"use client";

import { Bug, CheckCircle2, Folder, Link2, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ACTIVE_BLUE,
  CRAGMAW_FIXTURE,
  DEFAULT_RAIL_LAB_CONTROLS,
  RAIL_LAB_FIXTURES,
  REFERENCE_FIXTURE,
  RailLabControls,
  RailLabFixture,
  compileRailLab,
} from "../../path-rail-lab-model";

const controlMeta: Array<{ key: keyof RailLabControls; label: string; min: number; max: number; step: number; unit: string }> = [
  { key: "rowGap", label: "Row gap", min: 8, max: 48, step: 1, unit: "px" },
  { key: "rowHeight", label: "Row height", min: 62, max: 112, step: 1, unit: "px" },
  { key: "railSeparation", label: "Rail separation", min: 340, max: 520, step: 1, unit: "px" },
  { key: "lineWidth", label: "Line width", min: 2, max: 8, step: 0.5, unit: "px" },
  { key: "cornerRadius", label: "Corner radius", min: 6, max: 32, step: 1, unit: "px" },
  { key: "weldDepth", label: "Weld depth", min: 8, max: 28, step: 1, unit: "px" },
  { key: "weldHeight", label: "Weld height", min: 6, max: 22, step: 1, unit: "px" },
];

function FolderGlyph({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x - 12} ${y - 10})`}><rect x="-1" y="-3" width="26" height="26" rx="5" fill="#fff" /><g fill="none" stroke="#777" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2 9a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" /><path d="M2 10h18" /></g></g>;
}

function LinkGlyph({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x - 10} ${y - 10})`} fill="none" stroke={ACTIVE_BLUE} strokeWidth="2.3" strokeLinecap="round"><path d="M8 13H6a4 4 0 0 1 0-8h3" /><path d="M12 7h2a4 4 0 1 1 0 8h-3" /><path d="m8 10 8 0" /></g>;
}

function RailLabSvg({ layout, debug }: { layout: ReturnType<typeof compileRailLab>; debug: boolean }) {
  const { filesystemX, savedX, stationY, stationPoints } = layout;
  const pillWidth = { "continue-in-folder": 170, "opened-in-folder": 172 } as const;
  return <svg className="rail-lab-svg" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={`${layout.fixture.title} mechanical rail topology`} preserveAspectRatio="xMidYMid meet">
    <text className="rail-lab-kicker" x={filesystemX - 14} y="30">FILESYSTEM</text>
    <text className="rail-lab-kicker rail-lab-kicker-saved" x={savedX - 14} y="30">SAVED LINKS</text>
    {layout.passiveFilesystemPaths.map((path) => <path key={path.d} data-topology={path.topology} data-segment-state="passive" data-rail-color="passive-gray" d={path.d} fill="none" stroke={path.color} strokeWidth={path.width} strokeLinecap="round" />)}
    {layout.associationPaths.map((path) => <path key={path.d} data-topology={path.topology} data-segment-state="passive" data-rail-color="association-gray" d={path.d} fill="none" stroke={path.color} strokeWidth={path.width} strokeDasharray="2 8" strokeLinecap="round" />)}
    {layout.activePaths.map((path, index) => <path key={`${path.d}-${index}`} data-topology={path.topology} data-segment-state="active" data-rail-color="active-blue" d={path.d} fill="none" stroke={path.color} strokeWidth={path.width} strokeLinecap="round" strokeLinejoin="round" />)}
    <path data-topology="weld" data-weld-shape="left-facing-rounded" data-rail-color="active-blue" d={layout.weld.path} fill={ACTIVE_BLUE} stroke={ACTIVE_BLUE} strokeWidth="1" strokeLinejoin="round" />
    {layout.fixture.stations.map((station) => {
      const y = stationY[station.id];
      const x = stationPoints[station.id].x;
      const isSaved = station.rail === "saved";
      return <g key={station.id}>
        <circle className="rail-lab-step" cx="52" cy={y} r="17" />
        <text className="rail-lab-step-number" x="52" y={y + 4}>{station.step}</text>
        {isSaved ? <><circle className="rail-lab-node-ring" cx={x} cy={y} r="27" /><circle className={station.current ? "rail-lab-current-halo" : "rail-lab-node"} cx={x} cy={y} r={station.current ? 35 : 27} /><LinkGlyph x={x} y={y} /></> : <FolderGlyph x={x} y={y} />}
        {station.rail === "filesystem" ? <><text className="rail-lab-station-title" x={x + 34} y={y - 3}>{station.label}</text><text className="rail-lab-station-meta" x={x + 34} y={y + 17}>{station.page}</text></> : <><text className="rail-lab-station-title" x={x + 42} y={y - 5}>{station.label} · {station.page}</text><text className="rail-lab-station-meta" x={x + 42} y={y + 17}>{station.location} · {station.page}</text>{station.current && <text className="rail-lab-current-label" x={x + 42} y={y + 37}>CURRENT</text>}</>}
        {station.rail === "saved" && station.step <= 3 && <><FolderGlyph x={filesystemX} y={y} /><text className="rail-lab-location" x={filesystemX + 28} y={y + 5}>{station.location}</text></>}
      </g>;
    })}
    {layout.crossovers.map((crossover) => {
      const width = pillWidth[crossover.id];
      const center = (filesystemX + savedX) / 2;
      return <g key={crossover.id} data-topology="crossover" data-crossover-id={crossover.id}>
        <rect className="rail-lab-transfer-pill" x={center - width / 2} y={crossover.y - 15} width={width} height="30" rx="15" />
        <LinkGlyph x={center - width / 2 + 18} y={crossover.y} />
        <text className="rail-lab-transfer-label" x={center + 10} y={crossover.y + 4}>{crossover.label}</text>
      </g>;
    })}
    {debug && <g className="rail-lab-debug">
      <line x1={filesystemX} x2={filesystemX} y1="48" y2={layout.height - 24} />
      <line x1={savedX} x2={savedX} y1="48" y2={layout.height - 24} />
      {Object.entries(stationY).map(([id, y]) => <g key={id}><line x1="36" x2={layout.width - 24} y1={y} y2={y} /><circle cx={stationPoints[id].x} cy={y} r="4" /></g>)}
      {layout.activePaths.flatMap((path, index) => [
        <circle key={`start-${index}`} cx={path.start.x} cy={path.start.y} r="5" />,
        <circle key={`end-${index}`} cx={path.end.x} cy={path.end.y} r="5" />,
      ])}
      <circle cx={savedX} cy={layout.transferY} r="7" /><text x={savedX + 12} y={layout.transferY - 10}>return weld center</text>
      {layout.diagnostics.filter((item) => !item.ok).map((item, index) => <text className="rail-lab-debug-violation" key={item.id} x="36" y={layout.height - 16 - index * 14}>Violation: {item.label}</text>)}
    </g>}
  </svg>;
}

export function PathRailLab() {
  const [fixtureId, setFixtureId] = useState<RailLabFixture["id"]>(CRAGMAW_FIXTURE.id);
  const [controls, setControls] = useState<RailLabControls>(DEFAULT_RAIL_LAB_CONTROLS);
  const [debug, setDebug] = useState(false);
  const fixture = RAIL_LAB_FIXTURES.find((candidate) => candidate.id === fixtureId) ?? REFERENCE_FIXTURE;
  const layout = useMemo(() => compileRailLab(fixture, controls), [fixture, controls]);
  const updateControl = (key: keyof RailLabControls, value: number) => setControls((current) => ({ ...current, [key]: value }));

  return <main className="rail-lab-root">
    <header className="rail-lab-header">
      <div><span className="rail-lab-eyebrow">Developer mechanical lab</span><h1>Path rail geometry</h1><p>State-isolated SVG topology for the current-path switch network.</p></div>
      <div className="rail-lab-header-mark"><SlidersHorizontal size={17} /><span>LIVE GEOMETRY</span></div>
    </header>
    <div className="rail-lab-grid">
      <section className="rail-lab-card rail-lab-stage-card" aria-labelledby="rail-lab-stage-title">
        <div className="rail-lab-card-heading"><div><span className="rail-lab-eyebrow">Fixture preview</span><h2 id="rail-lab-stage-title">Journey to {fixture.stations.at(-1)?.label}</h2><p>{fixture.description}</p></div><label className="rail-lab-select-label">Fixture<select value={fixtureId} onChange={(event) => setFixtureId(event.target.value as RailLabFixture["id"])}>{RAIL_LAB_FIXTURES.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}</select></label></div>
        <div className="rail-lab-stage"><RailLabSvg layout={layout} debug={debug} /></div>
        <div className="rail-lab-stage-footer"><span><strong>{fixture.stations.length} stations</strong> · saved spine + filesystem excursion</span><label><input type="checkbox" checked={debug} onChange={(event) => setDebug(event.target.checked)} /><Bug size={14} />Debug overlay</label></div>
      </section>
      <aside className="rail-lab-sidebar" aria-label="Rail lab controls and diagnostics">
        <section className="rail-lab-card rail-lab-controls" aria-labelledby="rail-lab-controls-title"><div className="rail-lab-card-heading compact"><div><span className="rail-lab-eyebrow">Mechanical parameters</span><h2 id="rail-lab-controls-title">Tune the topology</h2></div></div>{controlMeta.map((control) => <label className="rail-lab-control" key={control.key}><span>{control.label}<output>{controls[control.key]}{control.unit}</output></span><input type="range" min={control.min} max={control.max} step={control.step} value={controls[control.key]} onChange={(event) => updateControl(control.key, Number(event.target.value))} /></label>)}</section>
        <section className="rail-lab-card rail-lab-diagnostics" aria-labelledby="rail-lab-diagnostics-title"><div className="rail-lab-card-heading compact"><div><span className="rail-lab-eyebrow">Geometry contract</span><h2 id="rail-lab-diagnostics-title">Diagnostics</h2></div><span className="rail-lab-status">{layout.diagnostics.every((item) => item.ok) ? "PASS" : "FAIL"}</span></div><div className="rail-lab-diagnostic-list">{layout.diagnostics.map((item) => <div className={`rail-lab-diagnostic ${item.ok ? "is-pass" : "is-fail"}`} key={item.id}>{item.ok ? <CheckCircle2 size={15} /> : <TriangleAlert size={15} />}<span><strong>{item.label}</strong><small>{item.detail}</small></span></div>)}</div></section>
      </aside>
    </div>
  </main>;
}
