/**
 * A small, dependency-free force layout for the References graph.  It has no
 * knowledge of workspace records so it can also be used by previews and tests.
 */
export type ReferencesMapPoint = { x: number; y: number };

export type ReferencesMapNode = {
  id: string;
  /** Rendered radius in the graph's logical coordinate system. */
  radius: number;
  /** Connection importance. Higher values are drawn toward a component's centre. */
  weight?: number;
  /** Optional stable cluster id. Nodes without one use graph connectivity. */
  componentId?: string;
};

export type ReferencesMapEdge = {
  sourceId: string;
  targetId: string;
  weight?: number;
};

export type ReferencesMapLayoutInput = {
  nodes: readonly ReferencesMapNode[];
  edges: readonly ReferencesMapEdge[];
  /** Stable seed makes first placement repeatable. */
  seed?: string | number;
  /** Positions from the preceding graph render, keyed by node id. */
  priorPositions?: Readonly<Record<string, ReferencesMapPoint>>;
};

export type ReferencesMapLayoutOptions = {
  iterations?: number;
  /** Space between the outside edges of two nodes. */
  nodeGap?: number;
  springLength?: number;
  maxSpeed?: number;
};

export type ReferencesMapLayoutState = {
  positions: Record<string, ReferencesMapPoint>;
  velocities: Record<string, ReferencesMapPoint>;
  componentIds: Record<string, string>;
};

const DEFAULTS: Required<ReferencesMapLayoutOptions> = {
  iterations: 1,
  nodeGap: 22,
  springLength: 104,
  maxSpeed: 18,
};

const finite = (value: number, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function unit(seed: string, offset = 0): number {
  return (hash(`${seed}:${offset}`) + 0.5) / 4294967296;
}

function validPoint(point: ReferencesMapPoint | undefined): point is ReferencesMapPoint {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function componentMembership(nodes: readonly ReferencesMapNode[], edges: readonly ReferencesMapEdge[]): Record<string, string> {
  const known = new Set(nodes.map((node) => node.id));
  const parent = new Map(nodes.map((node) => [node.id, node.id]));
  const find = (id: string): string => {
    const current = parent.get(id)!;
    if (current === id) return id;
    const root = find(current);
    parent.set(id, root);
    return root;
  };
  const join = (a: string, b: string) => {
    const left = find(a);
    const right = find(b);
    if (left !== right) parent.set(right, left);
  };
  for (const edge of edges) if (known.has(edge.sourceId) && known.has(edge.targetId) && edge.sourceId !== edge.targetId) join(edge.sourceId, edge.targetId);

  const membership: Record<string, string> = {};
  for (const node of nodes) membership[node.id] = node.componentId ? `named:${node.componentId}` : `graph:${find(node.id)}`;
  return membership;
}

function componentAnchors(componentIds: readonly string[]): Record<string, ReferencesMapPoint> {
  const sorted = [...componentIds].sort();
  const columns = Math.max(1, Math.ceil(Math.sqrt(sorted.length)));
  const result: Record<string, ReferencesMapPoint> = {};
  sorted.forEach((id, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    result[id] = { x: (column - (columns - 1) / 2) * 980, y: (row - (Math.ceil(sorted.length / columns) - 1) / 2) * 780 };
  });
  return result;
}

function neighboringPosition(nodeId: string, edges: readonly ReferencesMapEdge[], positions: Readonly<Record<string, ReferencesMapPoint>>): ReferencesMapPoint | undefined {
  const neighbours = edges
    .flatMap((edge) => edge.sourceId === nodeId ? [edge.targetId] : edge.targetId === nodeId ? [edge.sourceId] : [])
    .sort();
  return neighbours.map((id) => positions[id]).find(validPoint);
}

/** Builds a stable initial state. New linked nodes start beside an existing neighbour. */
export function initializeReferencesMapLayout(input: ReferencesMapLayoutInput): ReferencesMapLayoutState {
  const nodes = [...input.nodes].sort((a, b) => a.id.localeCompare(b.id));
  const componentIds = componentMembership(nodes, input.edges);
  const anchors = componentAnchors([...new Set(Object.values(componentIds))]);
  const positions: Record<string, ReferencesMapPoint> = {};
  const velocities: Record<string, ReferencesMapPoint> = {};
  const seed = String(input.seed ?? "references-map");

  for (const node of nodes) {
    const previous = input.priorPositions?.[node.id];
    if (validPoint(previous)) {
      positions[node.id] = { x: previous.x, y: previous.y };
    } else {
      const neighbour = neighboringPosition(node.id, input.edges, positions) ?? neighboringPosition(node.id, input.edges, input.priorPositions ?? {});
      const angle = unit(`${seed}:${node.id}`, 1) * Math.PI * 2;
      const distance = Math.max(84, finite(node.radius, 24) * 2 + 44) + unit(`${seed}:${node.id}`, 2) * 32;
      const origin = neighbour ?? anchors[componentIds[node.id]];
      positions[node.id] = { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
    }
    velocities[node.id] = { x: 0, y: 0 };
  }
  return { positions, velocities, componentIds };
}

/** Advances the simulation a deliberately bounded number of ticks; appropriate for rAF. */
export function relaxReferencesMapLayout(
  input: ReferencesMapLayoutInput,
  previous: ReferencesMapLayoutState,
  options: ReferencesMapLayoutOptions = {},
): ReferencesMapLayoutState {
  const settings = { ...DEFAULTS, ...options };
  const nodes = [...input.nodes].filter((node) => node.id).sort((a, b) => a.id.localeCompare(b.id));
  const byId = new Map(nodes.map((node) => [node.id, { ...node, radius: Math.max(1, finite(node.radius, 24)), weight: Math.max(0.1, finite(node.weight ?? 1, 1)) }]));
  const componentIds = componentMembership(nodes, input.edges);
  const positions: Record<string, ReferencesMapPoint> = {};
  const velocities: Record<string, ReferencesMapPoint> = {};
  const fallback = initializeReferencesMapLayout({ ...input, nodes, priorPositions: previous.positions });
  for (const node of nodes) {
    positions[node.id] = validPoint(previous.positions[node.id]) ? { ...previous.positions[node.id] } : fallback.positions[node.id];
    velocities[node.id] = validPoint(previous.velocities[node.id]) ? { ...previous.velocities[node.id] } : { x: 0, y: 0 };
  }
  const edges = input.edges.filter((edge) => edge.sourceId !== edge.targetId && byId.has(edge.sourceId) && byId.has(edge.targetId));

  for (let tick = 0; tick < clamp(Math.floor(settings.iterations), 1, 12); tick += 1) {
    const force: Record<string, ReferencesMapPoint> = Object.fromEntries(nodes.map((node) => [node.id, { x: 0, y: 0 }]));
    // Pair work is capped so one pathological graph cannot monopolize a frame.
    const pairLimit = Math.min(nodes.length, 240);
    for (let left = 0; left < pairLimit; left += 1) for (let right = left + 1; right < pairLimit; right += 1) {
      const a = nodes[left]; const b = nodes[right];
      if (componentIds[a.id] !== componentIds[b.id]) continue;
      const dx = positions[b.id].x - positions[a.id].x;
      const dy = positions[b.id].y - positions[a.id].y;
      const distance = Math.max(0.01, Math.hypot(dx, dy));
      const minDistance = byId.get(a.id)!.radius + byId.get(b.id)!.radius + settings.nodeGap;
      const directionX = dx / distance; const directionY = dy / distance;
      const strength = distance < minDistance ? (minDistance - distance) * 0.48 : 650 / (distance * distance);
      force[a.id].x -= directionX * strength; force[a.id].y -= directionY * strength;
      force[b.id].x += directionX * strength; force[b.id].y += directionY * strength;
    }
    for (const edge of edges) {
      const source = byId.get(edge.sourceId)!; const target = byId.get(edge.targetId)!;
      const dx = positions[target.id].x - positions[source.id].x;
      const dy = positions[target.id].y - positions[source.id].y;
      const distance = Math.max(0.01, Math.hypot(dx, dy));
      const desired = settings.springLength + source.radius + target.radius;
      const strength = (distance - desired) * 0.014 * Math.max(0.25, finite(edge.weight ?? 1, 1));
      const x = (dx / distance) * strength; const y = (dy / distance) * strength;
      force[source.id].x += x; force[source.id].y += y;
      force[target.id].x -= x; force[target.id].y -= y;
    }
    const groups = new Map<string, ReferencesMapNode[]>();
    for (const node of nodes) groups.set(componentIds[node.id], [...(groups.get(componentIds[node.id]) ?? []), node]);
    for (const group of groups.values()) {
      const totalWeight = group.reduce((total, node) => total + byId.get(node.id)!.weight, 0);
      const centre = group.reduce((point, node) => ({ x: point.x + positions[node.id].x * byId.get(node.id)!.weight / totalWeight, y: point.y + positions[node.id].y * byId.get(node.id)!.weight / totalWeight }), { x: 0, y: 0 });
      for (const node of group) {
        const weight = byId.get(node.id)!.weight;
        // Important nodes are pulled in more tightly, making hubs settle centrally.
        force[node.id].x += (centre.x - positions[node.id].x) * 0.0025 * weight;
        force[node.id].y += (centre.y - positions[node.id].y) * 0.0025 * weight;
      }
    }
    for (const node of nodes) {
      const velocity = velocities[node.id];
      const nextX = clamp((velocity.x + force[node.id].x) * 0.72, -settings.maxSpeed, settings.maxSpeed);
      const nextY = clamp((velocity.y + force[node.id].y) * 0.72, -settings.maxSpeed, settings.maxSpeed);
      velocities[node.id] = { x: finite(nextX), y: finite(nextY) };
      positions[node.id] = { x: finite(positions[node.id].x + nextX), y: finite(positions[node.id].y + nextY) };
    }
  }
  return { positions, velocities, componentIds };
}

/** Convenience deterministic settle pass for initial rendering and unit tests. */
export function settleReferencesMapLayout(input: ReferencesMapLayoutInput, options: ReferencesMapLayoutOptions = {}): ReferencesMapLayoutState {
  let state = initializeReferencesMapLayout(input);
  const iterations = clamp(Math.floor(options.iterations ?? 90), 1, 600);
  for (let index = 0; index < iterations; index += 1) state = relaxReferencesMapLayout(input, state, { ...options, iterations: 1 });
  return state;
}
